import type { SupabaseClient } from '@supabase/supabase-js';

const pendingImdbRatings = new Map<string, Promise<string | null>>();

const IMDB_CACHE_MAX_AGE_MS = 48 * 60 * 60 * 1000;
// Heeft OMDb (nog) geen cijfer voor een film? Dan vragen we het pas na deze tijd opnieuw.
const IMDB_MISS_RETRY_MS = 12 * 60 * 60 * 1000;

// OMDb geeft stemmen als tekst, bijvoorbeeld "28,754".
export function parseImdbVotes(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const number = Number(String(value).replace(/[^0-9]/g, ''));
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function validImdbRating(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && number <= 10
    ? number.toFixed(1)
    : null;
}

async function recentlyMissed(supabase: SupabaseClient | null, imdbId: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase
      .from('imdb_rating_misses')
      .select('checked_at')
      .eq('imdb_id', imdbId)
      .maybeSingle();
    if (error || !data) return false;
    const age = Date.now() - Date.parse(data.checked_at || '');
    return Number.isFinite(age) && age >= 0 && age < IMDB_MISS_RETRY_MS;
  } catch {
    return false;
  }
}

async function rememberMiss(supabase: SupabaseClient | null, imdbId: string): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase
      .from('imdb_rating_misses')
      .upsert({ imdb_id: imdbId, checked_at: new Date().toISOString() }, { onConflict: 'imdb_id' });
    if (error) console.warn('IMDb-miss kon niet worden opgeslagen:', error.message);
  } catch {
    // Niet erg: dan proberen we het de volgende keer gewoon opnieuw.
  }
}

export async function getImdbRating(
  supabase: SupabaseClient | null,
  imdbId: string,
  apiKey: string,
  fallbackRating: unknown = null
): Promise<string | null> {
  const pending = pendingImdbRatings.get(imdbId);
  if (pending) return pending;

  const request = (async () => {
    let previousRating = validImdbRating(fallbackRating);
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('movie_imdb_cache')
          .select('imdb_rating, imdb_fetched_at')
          .eq('imdb_id', imdbId)
          .maybeSingle();

        if (!error && data) {
          const cachedRating = validImdbRating(data.imdb_rating);
          previousRating = cachedRating || previousRating;
          const fetchedAt = Date.parse(data.imdb_fetched_at || '');
          const age = Date.now() - fetchedAt;
          if (cachedRating && Number.isFinite(age) && age >= 0 && age < IMDB_CACHE_MAX_AGE_MS) {
            return cachedRating;
          }
        } else if (error) {
          console.warn('IMDb-cache kon niet worden gelezen:', error.message);
        }
      } catch {
        // Keep the last known rating available during database outages.
      }
    }

    // Nog geen cijfer bekend en OMDb had er onlangs ook geen? Dan niet opnieuw vragen.
    if (!previousRating && await recentlyMissed(supabase, imdbId)) return null;

    try {
      const response = await fetch(
        `https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&apikey=${encodeURIComponent(apiKey)}`,
        { cache: 'no-store', signal: AbortSignal.timeout(2500) }
      );
      if (!response.ok) {
        // Bijvoorbeeld als het dagquotum op is: even wachten in plaats van blijven vragen.
        if (!previousRating) await rememberMiss(supabase, imdbId);
        return previousRating;
      }
      const data = await response.json();
      const rating = data.Response === 'False' ? null : validImdbRating(data.imdbRating);
      if (!rating) {
        if (!previousRating) await rememberMiss(supabase, imdbId);
        return previousRating;
      }

      if (supabase) {
        try {
          const row = {
            imdb_id: imdbId,
            imdb_rating: Number(rating),
            imdb_fetched_at: new Date().toISOString(),
          };
          let { error } = await supabase
            .from('movie_imdb_cache')
            .upsert({ ...row, imdb_votes: parseImdbVotes(data.imdbVotes) }, { onConflict: 'imdb_id' });
          // Bestaat de kolom imdb_votes nog niet? Sla dan in elk geval het cijfer op.
          if (error && error.message.includes('imdb_votes')) {
            ({ error } = await supabase.from('movie_imdb_cache').upsert(row, { onConflict: 'imdb_id' }));
          }
          if (error) console.warn('IMDb-cache kon niet worden bijgewerkt:', error.message);
        } catch {
          console.warn('IMDb-cache kon niet worden bijgewerkt.');
        }
      }
      return rating;
    } catch {
      // A failed refresh never deletes the last known IMDb rating.
      return previousRating;
    }
  })();

  pendingImdbRatings.set(imdbId, request);
  try {
    return await request;
  } finally {
    pendingImdbRatings.delete(imdbId);
  }
}
 
// ---------------------------------------------------------------------------
// Cijfers voor een hele pagina films in één keer (in plaats van per film).
// Bij drukte scheelt dit tientallen databasevragen per bezoek.

export interface ResolvedImdbRating {
  rating: string | null;
  votes: number | null;
}

// Zoveel films zonder bekend cijfer vragen we per pagina hoogstens bij OMDb op;
// de rest vult de nachtelijke IMDb-import aan.
const OMDB_LOOKUPS_PER_REQUEST = 5;
// OMDb is soms traag. Wacht de bezoeker mee, dan kappen we het snel af; op de achtergrond mag het langer duren.
const OMDB_TIMEOUT_MS = 2500;
const OMDB_BACKGROUND_TIMEOUT_MS = 8000;
const DATABASE_BATCH_SIZE = 200;

async function readImdbCache(supabase: SupabaseClient, ids: string[]): Promise<Map<string, ResolvedImdbRating>> {
  const cache = new Map<string, ResolvedImdbRating>();
  for (let offset = 0; offset < ids.length; offset += DATABASE_BATCH_SIZE) {
    const { data, error } = await supabase
      .from('movie_imdb_cache')
      .select('imdb_id, imdb_rating, imdb_votes')
      .in('imdb_id', ids.slice(offset, offset + DATABASE_BATCH_SIZE));
    if (error) {
      console.warn('IMDb-cache kon niet worden gelezen:', error.message);
      break;
    }
    (data || []).forEach((row: { imdb_id: string; imdb_rating: unknown; imdb_votes: number | null }) => {
      cache.set(row.imdb_id, {
        rating: validImdbRating(row.imdb_rating),
        votes: typeof row.imdb_votes === 'number' ? row.imdb_votes : null,
      });
    });
  }
  return cache;
}

async function readRecentMisses(supabase: SupabaseClient, ids: string[]): Promise<Set<string>> {
  const missed = new Set<string>();
  if (!ids.length) return missed;
  const { data, error } = await supabase
    .from('imdb_rating_misses')
    .select('imdb_id, checked_at')
    .in('imdb_id', ids.slice(0, DATABASE_BATCH_SIZE));
  if (error) return missed;
  (data || []).forEach((row: { imdb_id: string; checked_at: string | null }) => {
    const age = Date.now() - Date.parse(row.checked_at || '');
    if (Number.isFinite(age) && age >= 0 && age < IMDB_MISS_RETRY_MS) missed.add(row.imdb_id);
  });
  return missed;
}

async function fetchOmdb(imdbId: string, apiKey: string, timeoutMs: number): Promise<ResolvedImdbRating | 'miss' | 'error'> {
  try {
    const response = await fetch(
      `https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&apikey=${encodeURIComponent(apiKey)}`,
      { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) }
    );
    // Bijvoorbeeld als het dagquotum op is.
    if (!response.ok) return 'miss';
    const data = await response.json();
    const rating = data.Response === 'False' ? null : validImdbRating(data.imdbRating);
    return rating ? { rating, votes: parseImdbVotes(data.imdbVotes) } : 'miss';
  } catch {
    return 'error';
  }
}

/**
 * Zoek de IMDb-cijfers op voor alle gegeven films samen:
 * 1. één databasevraag naar de IMDb-cache (gevuld door de nachtelijke import);
 * 2. anders het cijfer dat de film al had (`knownRatings`);
 * 3. anders, voor maximaal een paar films, OMDb. Die resultaten worden in één keer opgeslagen.
 * Werkt ook zonder database (dan alleen stap 2 en 3).
 *
 * Met `runLater` wacht de pagina niet op stap 3: het resultaat bevat dan alleen de cijfers die we al kennen, en de
 * ontbrekende worden na het antwoord opgezocht en opgeslagen voor de volgende keer.
 *
 * `keepAlive` krijgt het lopende opslaan van stap 3, zodat de server niet stopt voordat dat klaar is.
 */
export async function resolveImdbRatings(
  supabase: SupabaseClient | null,
  imdbIds: readonly string[],
  knownRatings: ReadonlyMap<string, string>,
  omdbKey?: string,
  runLater?: (task: () => Promise<void>) => void,
  keepAlive?: (saving: Promise<void>) => void
): Promise<Map<string, ResolvedImdbRating>> {
  const ids = [...new Set(imdbIds.filter(Boolean))];
  const result = new Map<string, ResolvedImdbRating>();
  if (!ids.length) return result;

  let cache = new Map<string, ResolvedImdbRating>();
  if (supabase) {
    try {
      cache = await readImdbCache(supabase, ids);
    } catch {
      // Database niet bereikbaar: verder met wat we al weten.
    }
  }

  const unknown: string[] = [];
  ids.forEach((id) => {
    const cached = cache.get(id);
    const rating = cached?.rating ?? knownRatings.get(id) ?? null;
    result.set(id, { rating, votes: cached?.votes ?? null });
    if (!rating) unknown.push(id);
  });

  if (!omdbKey || !unknown.length) return result;

  if (runLater) {
    // Zonder database kunnen we het antwoord nergens bewaren, dus dan heeft opzoeken geen zin.
    if (supabase) runLater(async () => { await (await lookUpUnknown(supabase, unknown, omdbKey, OMDB_BACKGROUND_TIMEOUT_MS)).saved; });
    return result;
  }

  // Opslaan mag mislukken; de pagina wacht er niet op.
  const { ratings, saved } = await lookUpUnknown(supabase, unknown, omdbKey, OMDB_TIMEOUT_MS);
  keepAlive?.(saved);
  ratings.forEach((rating, id) => result.set(id, rating));
  return result;
}

// Vraag een paar onbekende cijfers bij OMDb op. `saved` is klaar als ze in de database staan.
async function lookUpUnknown(
  supabase: SupabaseClient | null, unknown: readonly string[], omdbKey: string, timeoutMs: number
): Promise<{ ratings: Map<string, ResolvedImdbRating>; saved: Promise<void> }> {
  const ratings = new Map<string, ResolvedImdbRating>();
  let recentlyMissed = new Set<string>();
  if (supabase) {
    try {
      recentlyMissed = await readRecentMisses(supabase, [...unknown]);
    } catch {
      // Niet erg: dan vragen we OMDb gewoon.
    }
  }
  const toLookUp = unknown.filter((id) => !recentlyMissed.has(id)).slice(0, OMDB_LOOKUPS_PER_REQUEST);
  const lookups = await Promise.all(toLookUp.map(async (id) => ({ id, outcome: await fetchOmdb(id, omdbKey, timeoutMs) })));

  const found: Array<{ imdb_id: string; imdb_rating: number; imdb_votes: number | null; imdb_fetched_at: string }> = [];
  const misses: Array<{ imdb_id: string; checked_at: string }> = [];
  const now = new Date().toISOString();
  lookups.forEach(({ id, outcome }) => {
    if (outcome === 'error') return;
    if (outcome === 'miss') {
      misses.push({ imdb_id: id, checked_at: now });
      return;
    }
    ratings.set(id, outcome);
    found.push({ imdb_id: id, imdb_rating: Number(outcome.rating), imdb_votes: outcome.votes, imdb_fetched_at: now });
  });

  const save = async () => {
    if (!supabase) return;
    try {
      const [cacheResult] = await Promise.all([
        found.length ? supabase.from('movie_imdb_cache').upsert(found, { onConflict: 'imdb_id' }) : null,
        misses.length ? supabase.from('imdb_rating_misses').upsert(misses, { onConflict: 'imdb_id' }) : null,
      ]);
      if (cacheResult?.error) console.warn('IMDb-cache kon niet worden bijgewerkt:', cacheResult.error.message);
    } catch {
      // Niet erg: dan proberen we het de volgende keer gewoon opnieuw.
    }
  };
  return { ratings, saved: save() };
}
