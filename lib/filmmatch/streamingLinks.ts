// Directe links naar films uit de Streaming Availability API (Movie of the Night), als aanvulling op de
// nummers van serviceIds.ts en videolandLinks.ts. Bronvermelding verplicht: zie SiteFooter.tsx.

// Zo staan deze links in movie_service_links: "link:Netflix". Daardoor overschrijven ze de andere bronnen nooit.
export const LINK_PREFIX = 'link:';

// Naam van de dienst bij de API -> naam in FilmMatch, en de websites waar een link naartoe mag gaan.
const SERVICES: Record<string, { name: string; hosts: readonly string[] }> = {
  netflix: { name: 'Netflix', hosts: ['netflix.com'] },
  prime: { name: 'Prime Video', hosts: ['primevideo.com', 'amazon.com', 'amazon.nl', 'amazon.de'] },
  disney: { name: 'Disney+', hosts: ['disneyplus.com'] },
  hbo: { name: 'HBO Max', hosts: ['hbomax.com', 'max.com'] },
  videoland: { name: 'Videoland', hosts: ['videoland.com'] },
};
// Alleen films die bij het gewone abonnement horen (geen huur of los kanaal).
export const CATALOGS = Object.keys(SERVICES).map((id) => `${id}.subscription`).join(',');

// De link als hij veilig is en echt naar deze dienst gaat, anders null.
export function safeServiceUrl(service: string, link: string | undefined): string | null {
  const hosts = Object.values(SERVICES).find(({ name }) => name === service)?.hosts;
  if (!hosts || !link || link.length > 500) return null;
  let url: URL;
  try { url = new URL(link); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  if (!hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) return null;
  // Een link naar de voorpagina helpt niet: dan liever zoeken op de titel.
  if (url.pathname === '/' && !url.search) return null;
  // De Videoland-app luistert alleen naar v2.videoland.com.
  const videolandPage = service === 'Videoland' ? url.pathname.match(/\/([a-z0-9-]+-p_\d+)\/?$/)?.[1] : undefined;
  return videolandPage ? `https://v2.videoland.com/${videolandPage}` : url.href;
}

export interface StreamingPage {
  shows?: Array<{
    tmdbId?: string;
    streamingOptions?: Record<string, Array<{ type?: string; link?: string; service?: { id?: string } }> | undefined>;
  }>;
  hasMore?: boolean;
  nextCursor?: string;
}

export function readStreamingLinks(page: StreamingPage): Array<{ movieId: number; service: string; url: string }> {
  return (page.shows ?? []).flatMap((show) => {
    const movieId = Number(show.tmdbId?.match(/^movie\/(\d+)$/)?.[1]);
    if (!Number.isSafeInteger(movieId) || movieId <= 0) return [];
    const links = new Map<string, string>();
    for (const option of show.streamingOptions?.nl ?? []) {
      const service = SERVICES[option.service?.id ?? '']?.name;
      if (!service || option.type !== 'subscription' || links.has(service)) continue;
      const url = safeServiceUrl(service, option.link);
      if (url) links.set(service, url);
    }
    return [...links].map(([service, url]) => ({ movieId, service, url }));
  });
}

// Waar we gebleven zijn, en hoeveel aanvragen er deze maand al zijn gebruikt.
export interface SyncState { cursor: string | null; month: string; used: number; rounds: number }

// Gratis zijn 1000 aanvragen per maand; we houden wat over.
const MONTHLY_LIMIT = 950;
// De eerste keer flink doorwerken; daarna is rustig bijhouden genoeg.
const FIRST_ROUND_PER_RUN = 100;
const LATER_PER_RUN = 25;

export function readSyncState(stored: string | null | undefined, month: string): SyncState {
  let saved: Partial<SyncState> = {};
  try { saved = JSON.parse(stored || '{}') ?? {}; } catch { /* Onleesbaar: opnieuw beginnen. */ }
  return {
    cursor: typeof saved.cursor === 'string' ? saved.cursor : null,
    month,
    used: saved.month === month ? Number(saved.used) || 0 : 0,
    rounds: Number(saved.rounds) || 0,
  };
}

export function requestsAllowed(state: SyncState): number {
  return Math.max(0, Math.min(state.rounds > 0 ? LATER_PER_RUN : FIRST_ROUND_PER_RUN, MONTHLY_LIMIT - state.used));
}
