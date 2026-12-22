import { AsyncLocalStorage } from 'node:async_hooks';

// Elke databasevraag krijgt een tijdslimiet. Is Supabase druk of traag, dan gaat de API verder
// zonder cache (zoals bij een storing) in plaats van de hele site te laten wachten.
const TIMEOUT_MS = 2500;
// Noodrem: na een trage of mislukte leesvraag slaan we de database even helemaal over,
// zodat bezoekers niet bij elke film opnieuw moeten wachten en de database kan herstellen.
const PAUSE_MS = 30_000;

// Onvolledig antwoord (de database deed even niet mee): maar heel kort bewaren, zodat de
// IMDb-cijfers snel terug zijn. Wel iets, zodat bij drukte niet elk bezoek de server raakt.
export const INCOMPLETE_CACHE_CONTROL = 'public, max-age=0, s-maxage=10';

// Per bezoek apart bijgehouden: één server behandelt meerdere bezoeken tegelijk.
const currentRequest = new AsyncLocalStorage<{ incomplete: boolean }>();

/** Voert `task` uit en vertelt of daarbij gegevens uit de database ontbraken. */
export async function trackDatabase<T>(task: () => Promise<T>): Promise<{ result: T; incomplete: boolean }> {
  const state = { incomplete: false };
  const result = await currentRequest.run(state, task);
  return { result, incomplete: state.incomplete };
}

/** Een `fetch` voor Supabase met tijdslimiet en noodrem. */
export function createGuardedFetch({ timeoutMs = TIMEOUT_MS, pauseMs = PAUSE_MS } = {}): typeof fetch {
  let pausedUntil = 0;
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    // Alleen lezen telt, ook voor de noodrem: mislukt het opslaan, dan mist het antwoord zelf niets
    // en hoeven andere bezoekers niet zonder database verder.
    const reading = method === 'GET';
    const pause = () => { if (reading) pausedUntil = Date.now() + pauseMs; };
    const markIncomplete = () => {
      const state = currentRequest.getStore();
      if (reading && state) state.incomplete = true;
    };

    if (Date.now() < pausedUntil) {
      markIncomplete();
      throw new Error('Database tijdelijk overgeslagen (te druk)');
    }
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
      const response = await fetch(input, { ...init, signal });
      if (response.status >= 500 || response.status === 429) pause();
      // 416 = een pagina voorbij het einde van de lijst; dat is geen storing.
      if (!response.ok && response.status !== 416) markIncomplete();
      return response;
    } catch (error) {
      pause();
      markIncomplete();
      throw error;
    }
  };
}
