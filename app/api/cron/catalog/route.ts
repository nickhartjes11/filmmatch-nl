import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { fetchEnglishTitle, needsLatinTitle } from '../../../../lib/readableTitles';

// Elke nacht: zet de films klaar die nu op de Nederlandse streamingdiensten staan, met alle gegevens
// die de site nodig heeft. Overdag kan de site dan uit de eigen database lezen in plaats van per film
// bij TMDB te vragen. Werkt in porties: wat in één ronde niet past, volgt bij de volgende ronde.
// Vereist supabase/catalog.sql.

export const runtime = 'nodejs';
export const maxDuration = 60;

const PROVIDERS: ReadonlyArray<{ name: string; ids: readonly number[] }> = [
  { name: 'Netflix', ids: [8] },
  { name: 'Prime Video', ids: [119, 9] },
  { name: 'Disney+', ids: [337] },
  { name: 'HBO Max', ids: [1899, 384] },
  { name: 'Videoland', ids: [72] },
];
// TMDB geeft 20 films per pagina; zoveel pagina's per dienst (de populairste eerst).
const PAGES_PER_PROVIDER = 50;
// Details (regisseur, cast, speelduur, IMDb-nummer) zo vaak verversen.
const DETAILS_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
// Stop met nieuwe details ophalen na deze tijd, zodat er genoeg tijd overblijft om op te slaan.
const DETAILS_TIME_BUDGET_MS = 40_000;
// Daarna nog hoogstens tot hier: Engelse titels zoeken voor films met een titel in een ander schrift.
const TITLES_TIME_BUDGET_MS = 47_000;
const TMDB_CONCURRENCY = 12;
const DATABASE_BATCH = 500;

const TMDB_GENRES: Record<number, string> = {
  28: 'Actie', 12: 'Avontuur', 16: 'Animatie', 35: 'Komedie', 80: 'Misdaad', 99: 'Documentaire',
  18: 'Drama', 10751: 'Familie', 14: 'Fantasy', 36: 'Historisch', 27: 'Horror', 10402: 'Muziek',
  9648: 'Mysterie', 10749: 'Romantiek', 878: 'Sciencefiction', 10770: 'Televisiefilm', 53: 'Thriller',
  10752: 'Oorlog', 37: 'Western',
};

interface Provider { provider_id: number; provider_name: string; logo_path: string | null }
// Alleen de velden van TMDB die we gebruiken.
interface TmdbMovie {
  id: number;
  title?: string;
  original_title?: string;
  original_language?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  popularity?: number;
  vote_count?: number;
  genre_ids?: number[];
}
interface TmdbDetails extends TmdbMovie {
  imdb_id?: string | null;
  runtime?: number | null;
  genres?: Array<{ id?: number; name: string }>;
  external_ids?: { imdb_id?: string | null };
  credits?: { crew?: Array<{ job?: string; name?: string }>; cast?: Array<{ name?: string }> };
}
interface TmdbPage { results?: TmdbMovie[]; total_pages?: number }
interface TmdbProviderList { results?: Array<{ provider_id: number; logo_path?: string | null }> }
interface Seen {
  basic: TmdbMovie;
  providers: Map<string, Provider>;
  popularity: number;
  voteCount: number;
}

function displayTitle(movie: { title?: string; original_title?: string; original_language?: string }) {
  if (movie.original_language === 'nl' && movie.original_title) return movie.original_title;
  return movie.title || movie.original_title || 'Onbekende titel';
}

async function tmdb<T>(path: string, apiKey: string): Promise<T | null> {
  const url = `https://api.themoviedb.org/3${path}${path.includes('?') ? '&' : '?'}api_key=${apiKey}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (response.status === 429) {
        // Te veel vragen tegelijk: even wachten en nog één keer proberen.
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      return response.ok ? (await response.json() as T) : null;
    } catch {
      return null;
    }
  }
  return null;
}

// Voer taken uit met hoogstens `limit` tegelijk; stopt met nieuwe taken als `stop()` waar wordt.
async function runPool<T>(items: readonly T[], limit: number, task: (item: T) => Promise<void>, stop: () => boolean = () => false) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length && !stop()) {
      const item = items[next++];
      await task(item);
    }
  }));
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const apiKey = process.env.TMDB_API_KEY;
  if (!url || !serviceKey || !apiKey) {
    return NextResponse.json({ error: 'Catalog sync is not configured' }, { status: 503 });
  }
  const startedAt = Date.now();
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  // 1. Logo's van de diensten (één vraag).
  const logos = new Map<number, string | null>();
  const providerList = await tmdb<TmdbProviderList>('/watch/providers/movie?watch_region=NL&language=nl-NL', apiKey);
  (providerList?.results || []).forEach((provider) => logos.set(Number(provider.provider_id), provider.logo_path ?? null));

  // 2. Welke films staan nu op welke dienst?
  const seen = new Map<number, Seen>();
  const discoverPage = async (provider: (typeof PROVIDERS)[number], page: number) => {
    const data = await tmdb<TmdbPage>(
      `/discover/movie?language=nl-NL&watch_region=NL&with_watch_providers=${provider.ids.join('|')}` +
      `&with_watch_monetization_types=flatrate&sort_by=popularity.desc&include_adult=false&page=${page}`,
      apiKey
    );
    (data?.results || []).forEach((movie) => {
      if (!movie?.id) return;
      const entry = seen.get(movie.id) ?? { basic: movie, providers: new Map(), popularity: Number(movie.popularity) || 0, voteCount: Number(movie.vote_count) || 0 };
      const providerId = provider.ids[0];
      entry.providers.set(provider.name, { provider_id: providerId, provider_name: provider.name, logo_path: logos.get(providerId) ?? null });
      seen.set(movie.id, entry);
    });
    return Number(data?.total_pages) || 0;
  };
  const totalPages = new Map<string, number>();
  await runPool(PROVIDERS, PROVIDERS.length, async (provider) => {
    totalPages.set(provider.name, await discoverPage(provider, 1));
  });
  const pageTasks = PROVIDERS.flatMap((provider) => {
    const last = Math.min(PAGES_PER_PROVIDER, totalPages.get(provider.name) || 0, 500);
    return Array.from({ length: Math.max(0, last - 1) }, (_, index) => ({ provider, page: index + 2 }));
  });
  await runPool(pageTasks, TMDB_CONCURRENCY, async ({ provider, page }) => { await discoverPage(provider, page); });
  if (!seen.size) return NextResponse.json({ error: 'TMDB gaf geen films terug' }, { status: 502 });

  // 3. Welke films kennen we al, en hoe oud zijn hun details?
  const ids = [...seen.keys()];
  const detailsFetchedAt = new Map<number, number>();
  const storedTitles = new Map<number, string>();
  for (let offset = 0; offset < ids.length; offset += DATABASE_BATCH) {
    const { data, error } = await supabase
      .from('cached_movies')
      .select('id, details_fetched_at, title')
      .in('id', ids.slice(offset, offset + DATABASE_BATCH));
    if (error) {
      console.error('Catalogus: bestaande films lezen mislukt:', error.message);
      return NextResponse.json({ error: 'Database niet bereikbaar (is supabase/catalog.sql uitgevoerd?)' }, { status: 503 });
    }
    (data || []).forEach((row: { id: number; details_fetched_at: string | null; title: string | null }) => {
      detailsFetchedAt.set(row.id, row.details_fetched_at ? Date.parse(row.details_fetched_at) : 0);
      if (row.title) storedTitles.set(row.id, row.title);
    });
  }

  // 4. Details ophalen voor nieuwe films en films met oude details, de populairste eerst.
  const needsDetails = ids
    .filter((id) => {
      const fetched = detailsFetchedAt.get(id);
      return fetched === undefined || !Number.isFinite(fetched) || Date.now() - fetched > DETAILS_MAX_AGE_MS;
    })
    .sort((a, b) => (seen.get(b)!.popularity - seen.get(a)!.popularity));
  const details = new Map<number, TmdbDetails>();
  await runPool(needsDetails, TMDB_CONCURRENCY, async (id) => {
    const data = await tmdb<TmdbDetails>(`/movie/${id}?language=nl-NL&append_to_response=credits,external_ids`, apiKey);
    if (data?.id) details.set(id, data);
  }, () => Date.now() - startedAt > DETAILS_TIME_BUDGET_MS);

  // 5. Opslaan. Twee soorten rijen, elk met dezelfde kolommen (anders worden ontbrekende kolommen leeggemaakt).
  const now = new Date().toISOString();
  const catalogColumns = (id: number) => {
    const entry = seen.get(id)!;
    const basic = entry.basic;
    return {
      id,
      title: displayTitle(basic),
      overview: basic.overview || '',
      poster_path: basic.poster_path || '',
      backdrop_path: basic.backdrop_path || '',
      release_date: basic.release_date || '',
      providers: [...entry.providers.values()],
      catalog_providers: [...entry.providers.keys()],
      catalog_seen_at: now,
      tmdb_popularity: entry.popularity,
      tmdb_vote_count: entry.voteCount,
      updated_at: now,
    };
  };
  // a. Films waarvan we nu volledige details hebben.
  const fullRows = [...details.entries()].map(([id, data]) => ({
    ...catalogColumns(id),
    title: displayTitle(data),
    overview: data.overview || seen.get(id)!.basic.overview || '',
    poster_path: data.poster_path || seen.get(id)!.basic.poster_path || '',
    backdrop_path: data.backdrop_path || seen.get(id)!.basic.backdrop_path || '',
    release_date: data.release_date || seen.get(id)!.basic.release_date || '',
    imdb_id: data.external_ids?.imdb_id || data.imdb_id || null,
    runtime_minutes: data.runtime || null,
    genres: data.genres?.length
      // Via het vaste genrenummer, zodat de namen gelijk zijn aan die van de site (Fantasy, Sciencefiction).
      ? data.genres.map((genre) => (genre.id !== undefined ? TMDB_GENRES[genre.id] : undefined) ?? genre.name)
      : (seen.get(id)!.basic.genre_ids || []).map((genreId: number) => TMDB_GENRES[genreId]).filter(Boolean),
    director: data.credits?.crew?.find((person) => person.job === 'Director')?.name || null,
    cast_members: (data.credits?.cast || []).slice(0, 8).map((person) => person.name).filter(Boolean),
    details_fetched_at: now,
  }));
  // b. Films die we al kenden: alleen diensten, populariteit en basisgegevens bijwerken
  //    (genres, regisseur en cast blijven zoals ze bij de laatste details-ronde waren).
  const knownRows = ids
    .filter((id) => detailsFetchedAt.has(id) && !details.has(id))
    .map((id) => {
      const stored = storedTitles.get(id);
      // Een eerder opgeslagen leesbare titel (bijv. de Engelse) niet overschrijven.
      return stored && !needsLatinTitle(stored) ? { ...catalogColumns(id), title: stored } : catalogColumns(id);
    });

  // c. Titels in een ander schrift (bijv. Telugu) vervangen door de Engelse titel.
  const unreadable = [...fullRows, ...knownRows].filter((row) => needsLatinTitle(row.title));
  await runPool(unreadable, TMDB_CONCURRENCY, async (row) => {
    const english = await fetchEnglishTitle(row.id, apiKey);
    if (english) row.title = english;
  }, () => Date.now() - startedAt > TITLES_TIME_BUDGET_MS);

  let written = 0;
  let writeFailures = 0;
  const write = async (rows: object[]) => {
    for (let offset = 0; offset < rows.length; offset += DATABASE_BATCH) {
      const batch = rows.slice(offset, offset + DATABASE_BATCH);
      const { error } = await supabase.from('cached_movies').upsert(batch, { onConflict: 'id' });
      if (error) {
        writeFailures += 1;
        console.error('Catalogus opslaan mislukt:', error.message);
      } else {
        written += batch.length;
      }
    }
  };
  await write(fullRows);
  await write(knownRows);

  const waitingForDetails = needsDetails.length - details.size;
  return NextResponse.json({
    filmsOnServices: seen.size,
    perService: Object.fromEntries(PROVIDERS.map((provider) => [provider.name, [...seen.values()].filter((entry) => entry.providers.has(provider.name)).length])),
    newDetails: details.size,
    waitingForDetails,
    written,
    writeFailures,
    seconds: Math.round((Date.now() - startedAt) / 1000),
  }, { status: writeFailures ? 502 : 200 });
}

