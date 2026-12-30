import { after, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { resolveImdbRatings, validImdbRating, type ResolvedImdbRating } from '../../../lib/imdbRatings';
import { createGuardedFetch, INCOMPLETE_CACHE_CONTROL, trackDatabase } from '../../../lib/databaseGuard';
import { withReadableTitles } from '../../../lib/readableTitles';
import { englishTitleFor, withEnglishTitles } from '../../../lib/englishTitles';
import { isFeatureFilm } from '../../../lib/featureFilms';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  '';
const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, {
      // Tijdslimiet en noodrem: zie lib/databaseGuard.ts.
      global: { fetch: createGuardedFetch() },
      // Niet zelf opnieuw proberen: het pakket wacht anders 1, 2 en 4 seconden per vraag,
      // waardoor een trage database de site ruim 20 seconden ophoudt.
      db: { retry: false },
    })
  : null;

// "Topfilms die je nog niet zag": een zwaardere databasevraag, die na een stille periode soms langer dan
// de gewone tijdslimiet duurt. Daarom een eigen, ruimere limiet, los van de noodrem hierboven.
const TOP_MOVIES_TIMEOUT_MS = 8000;
const topMoviesDb = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, {
      global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(TOP_MOVIES_TIMEOUT_MS) }) },
      db: { retry: false },
    })
  : null;
interface TopMovie { id: number; title?: string; imdb_id?: string | null; genres?: string[] }
// De cijfers veranderen één keer per nacht: bewaar elke lijst 6 uur. Mislukt het verversen, dan blijft de
// vorige lijst staan; een fout wordt nooit bewaard. ('use cache' vraagt Cache Components voor de hele site.)
const readTopMovies = unstable_cache(
  async (providers: string[], page: number): Promise<{ movies: TopMovie[]; totalPages: number }> => {
    if (!topMoviesDb) throw new Error('database niet ingesteld');
    const { data, error } = await topMoviesDb.rpc('filmmatch_imdb_catalog', { p_providers: providers, p_page: page });
    if (error) throw new Error(error.message);
    if (!Array.isArray(data?.movies)) throw new Error('onverwacht antwoord');
    return data;
  },
  ['top-movies'],
  { revalidate: 6 * 60 * 60 }
);

// Opslaan gebeurt na het antwoord, maar wel via after(): anders kan Vercel de server stilzetten terwijl het
// opslaan nog loopt. Vermoedelijk mislukte dat daardoor, waarna de noodrem 30 seconden lang ook het lezen oversloeg.
function saveAfterResponse(label: string, save: () => PromiseLike<{ error: { message: string } | null }>) {
  after(async () => {
    try {
      const { error } = await save();
      if (error) console.warn(label, error.message);
    } catch (error) {
      console.warn(label, error);
    }
  });
}

interface Provider {
  provider_id: number;
  provider_name: string;
  logo_path: string;
}

const TARGET_PROVIDERS: Record<number, string> = {
  8: 'Netflix',
  72: 'Videoland',
  119: 'Prime Video',
  9: 'Prime Video',
  337: 'Disney+',
  1899: 'HBO Max',
  384: 'HBO Max',
};

const PROVIDER_IDS_QUERY = '8|72|119|9|337|1899|384';

function displayMovieTitle(movie: { title?: string; original_title?: string; original_language?: string }, fallback?: string) {
  if (movie.original_language === 'nl' && movie.original_title) return movie.original_title;
  return movie.title || fallback || movie.original_title || 'Onbekende titel';
}

const TMDB_GENRES: Record<number, string> = {
  28: 'Actie',
  12: 'Avontuur',
  16: 'Animatie',
  35: 'Komedie',
  80: 'Misdaad',
  99: 'Documentaire',
  18: 'Drama',
  10751: 'Familie',
  14: 'Fantasy',
  36: 'Historisch',
  27: 'Horror',
  10402: 'Muziek',
  9648: 'Mysterie',
  10749: 'Romantiek',
  878: 'Sciencefiction',
  10770: 'Televisiefilm',
  53: 'Thriller',
  10752: 'Oorlog',
  37: 'Western',
};

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 3500
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

// Voeg het aantal IMDb-stemmen toe (uit de nachtelijke IMDb-import), zodat de matchscore
// en de rij "Beste IMDb" weten hoe betrouwbaar een cijfer is.
// Zoeken: films buiten jouw diensten tonen we alleen met minstens zoveel stemmen op TMDB.
const MIN_SEARCH_VOTES_ELSEWHERE = 250;

// Zoeken: voor films die niet op jouw diensten staan, vertellen waar je ze wel kunt zien.
async function withWatchNotes<T extends { id: number; providers?: Array<{ provider_name: string }> }>(
  movies: T[], selected: Set<string> | null, apiKey: string, knownWatchData: ReadonlyMap<number, any> = new Map()
): Promise<Array<T & { watch_note?: string | null }>> {
  return Promise.all(movies.map(async (movie) => {
    const available = (movie.providers || []).some((provider) => !selected || selected.size === 0 || selected.has(provider.provider_name));
    if (available) return movie;
    try {
      let nl = knownWatchData.get(movie.id);
      if (!knownWatchData.has(movie.id)) {
        const response = await fetchWithTimeout(
          `https://api.themoviedb.org/3/movie/${movie.id}/watch/providers?api_key=${apiKey}`,
          { next: { revalidate: 86400 } },
          2500
        );
        if (!response.ok) return { ...movie, watch_note: null };
        nl = (await response.json())?.results?.NL;
      }
      const names = (list: any[] | undefined) => [...new Set((list || []).map((provider: any) => TARGET_PROVIDERS[provider.provider_id] || provider.provider_name).filter(Boolean))] as string[];
      const streaming = names(nl?.flatrate);
      const rent = names(nl?.rent);
      const buy = names(nl?.buy);
      const note = streaming.length ? `Op ${streaming.slice(0, 2).join(' en ')}`
        : rent.length ? `Te huur bij ${rent[0]}`
        : buy.length ? `Te koop bij ${buy[0]}`
        : 'Nu nergens te zien in Nederland';
      return { ...movie, watch_note: note };
    } catch {
      return { ...movie, watch_note: null };
    }
  }));
}

// Bioscoop: TMDB-genres die we overslaan (99 documentaire, 10402 muziek, 10770 tv-film).
const CINEMA_EXCLUDED_GENRES = new Set([99, 10402, 10770]);
const CINEMA_EXCLUDED_GENRE_NAMES = new Set(['Documentaire', 'Muziek', 'TV Film', 'Documentary', 'Music', 'TV Movie']);
// Bioscoop: films korter dan dit (in minuten) tonen we niet.
const CINEMA_MIN_RUNTIME = 70;

// --- Slim zoeken ---------------------------------------------------------------
const SEARCH_STOPWORDS = new Set(['the', 'de', 'het', 'een', 'of', 'and', 'en', 'a', 'an', 'van', 'der', 'la', 'le']);
const normalizeSearch = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
function bigrams(value: string): string[] {
  const text = ` ${value} `;
  const pairs: string[] = [];
  for (let index = 0; index < text.length - 1; index++) pairs.push(text.slice(index, index + 2));
  return pairs;
}
// Hoe erg lijken twee teksten op elkaar (0 = niet, 1 = gelijk), ook met een typfout of omgedraaide letters.
function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const left = bigrams(a);
  const right = bigrams(b);
  const counts = new Map<string, number>();
  right.forEach((pair) => counts.set(pair, (counts.get(pair) || 0) + 1));
  let overlap = 0;
  left.forEach((pair) => {
    const count = counts.get(pair) || 0;
    if (count > 0) { overlap++; counts.set(pair, count - 1); }
  });
  return (2 * overlap) / (left.length + right.length);
}
function titleScore(query: string, title: string): number {
  const q = normalizeSearch(query);
  const t = normalizeSearch(title);
  const qWords = q.split(' ').filter((word) => word && !SEARCH_STOPWORDS.has(word));
  const tWords = t.split(' ').filter((word) => word && !SEARCH_STOPWORDS.has(word));
  const whole = Math.max(similarity(q, t), similarity(qWords.join(' '), tWords.join(' ')));
  if (!qWords.length || !tWords.length) return whole;
  // Elk woord uit je zoekopdracht vergelijken met het best passende woord uit de titel.
  const perWord = qWords.reduce((sum, word) => sum + Math.max(...tWords.map((titleWord) => similarity(word, titleWord))), 0) / qWords.length;
  return Math.max(whole, perWord * 0.95);
}
async function fuzzySearchMovies(query: string, apiKey: string): Promise<{ movies: any[]; suggestion: string | null }> {
  const allWords = normalizeSearch(query).split(' ').filter(Boolean);
  const words = allWords.filter((word) => word.length >= 3 && !SEARCH_STOPWORDS.has(word));
  const queries = new Set<string>();
  // 1. Twee letters omgedraaid ("loin" -> "lion"), steeds in één woord van de hele zoekopdracht.
  allWords.forEach((word, wordIndex) => {
    if (word.length < 4) return;
    for (let index = 0; index < word.length - 1; index++) {
      const swapped = word.slice(0, index) + word[index + 1] + word[index] + word.slice(index + 2);
      if (swapped !== word) queries.add(allWords.map((item, i) => i === wordIndex ? swapped : item).join(' '));
    }
  });
  // 2. Losse woorden, en het begin van lange woorden.
  words.forEach((word) => {
    queries.add(word);
    if (word.length >= 6) queries.add(word.slice(0, 4));
  });
  const list = [...queries].slice(0, 16);
  if (!list.length) return { movies: [], suggestion: null };
  const pages = await Promise.all(list.map(async (term) => {
    try {
      const response = await fetchWithTimeout(
        `https://api.themoviedb.org/3/search/movie?api_key=${apiKey}&language=nl-NL&query=${encodeURIComponent(term)}&page=1&include_adult=false`,
        { next: { revalidate: 3600 } },
        2500
      );
      return response.ok ? ((await response.json()).results || []) : [];
    } catch {
      return [];
    }
  }));
  const byId = new Map<number, any>();
  pages.flat().forEach((movie: any) => { if (movie?.id && !byId.has(movie.id)) byId.set(movie.id, movie); });
  const scored = [...byId.values()]
    .map((movie: any) => ({
      movie,
      score: Math.max(titleScore(query, movie.title || ''), titleScore(query, movie.original_title || '')),
    }))
    .filter((item) => item.score >= 0.5)
    .sort((a, b) => (b.score - a.score) || ((b.movie.popularity || 0) - (a.movie.popularity || 0)));
  const best = scored[0];
  return {
    movies: scored.slice(0, 20).map((item) => item.movie),
    suggestion: best ? (englishTitleFor(best.movie) || best.movie.title || best.movie.original_title || null) : null,
  };
}

async function withImdbVotes<T extends { imdb_id?: string | null }>(
  movies: T[], known?: ReadonlyMap<string, ResolvedImdbRating>
): Promise<Array<T & { imdb_votes: number | null }>> {
  const votes = new Map<string, number>();
  known?.forEach((entry, id) => { if (typeof entry.votes === 'number') votes.set(id, entry.votes); });
  // Alleen de films die we nog niet in deze aanvraag hebben opgezocht.
  const ids = [...new Set(movies.map((movie) => movie?.imdb_id).filter((id): id is string => Boolean(id) && !known?.has(id as string)))];
  if (supabase && ids.length) {
    try {
      for (let offset = 0; offset < ids.length; offset += 200) {
        const { data, error } = await supabase
          .from('movie_imdb_cache')
          .select('imdb_id, imdb_votes')
          .in('imdb_id', ids.slice(offset, offset + 200));
        if (error) break;
        (data || []).forEach((row: { imdb_id: string; imdb_votes: number | null }) => {
          if (typeof row.imdb_votes === 'number') votes.set(row.imdb_id, row.imdb_votes);
        });
      }
    } catch {
      // Zonder stemmen werkt alles gewoon; dan telt alleen het cijfer.
    }
  }
  return movies.map((movie) => ({ ...movie, imdb_votes: movie?.imdb_id ? votes.get(movie.imdb_id) ?? null : null }));
}

// Extra informatie voor de bioscooppagina, in één aanvraag per film:
// - de Nederlandse bioscooppremière (TMDB geeft standaard de wereldwijde, vaak Amerikaanse datum),
//   zodat "Nieuw deze week" en "Binnenkort" kloppen;
// - de andere films uit dezelfde reeks (bijvoorbeeld alle Dune-films), voor de matchscore.
async function withCinemaDetails<T extends { id: number }>(movies: T[], apiKey: string): Promise<Array<T & { nl_release_date: string | null; collection_movie_ids: number[] }>> {
  const details = await Promise.all(movies.map(async (movie) => {
    try {
      const response = await fetchWithTimeout(
        `https://api.themoviedb.org/3/movie/${movie.id}?api_key=${apiKey}&append_to_response=release_dates`,
        { next: { revalidate: 86400 } },
        2500
      );
      if (!response.ok) return { nlReleaseDate: null, collectionId: null };
      const data = await response.json();
      const dutch = (data.release_dates?.results || []).find((entry: any) => entry.iso_3166_1 === 'NL');
      // Type 2 = beperkte bioscooprelease, type 3 = bioscooprelease.
      const theatrical = (dutch?.release_dates || [])
        .filter((release: any) => release.type === 2 || release.type === 3)
        .map((release: any) => String(release.release_date || '').slice(0, 10))
        .filter((date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date))
        .sort();
      const collectionId = Number(data.belongs_to_collection?.id);
      return { nlReleaseDate: theatrical[0] ?? null, collectionId: Number.isSafeInteger(collectionId) && collectionId > 0 ? collectionId : null };
    } catch {
      return { nlReleaseDate: null, collectionId: null };
    }
  }));

  const collectionIds = [...new Set(details.map((item) => item.collectionId).filter((id): id is number => id !== null))];
  const collectionParts = new Map<number, number[]>();
  await Promise.all(collectionIds.map(async (collectionId) => {
    try {
      const response = await fetchWithTimeout(
        `https://api.themoviedb.org/3/collection/${collectionId}?api_key=${apiKey}`,
        { next: { revalidate: 86400 } },
        2500
      );
      if (!response.ok) return;
      const data = await response.json();
      collectionParts.set(collectionId, (data.parts || []).map((part: any) => Number(part.id)).filter((id: number) => Number.isSafeInteger(id)));
    } catch {
      // Zonder reeks-info werkt de matchscore gewoon zoals voorheen.
    }
  }));

  return movies.map((movie, index) => {
    const { nlReleaseDate, collectionId } = details[index];
    const parts = collectionId !== null ? collectionParts.get(collectionId) ?? [] : [];
    return { ...movie, nl_release_date: nlReleaseDate, collection_movie_ids: parts.filter((id) => id !== movie.id) };
  });
}

function todayInAmsterdam(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' });
}

// IMDb-cijfers voor alle films van één pagina tegelijk: één databasevraag in plaats van een paar per film.
async function applyImdbRatings<T extends { imdb_id?: string | null; rating?: unknown; rating_source?: string | null }>(
  movies: T[], omdbKey?: string, runLater?: (task: () => Promise<void>) => void
): Promise<{ movies: T[]; ratings: Map<string, ResolvedImdbRating> }> {
  const known = new Map<string, string>();
  movies.forEach((movie) => {
    const rating = movie.rating_source === 'IMDb' ? validImdbRating(movie.rating) : null;
    if (movie.imdb_id && rating) known.set(movie.imdb_id, rating);
  });
  const imdbIds = movies.map((movie) => movie.imdb_id).filter((id): id is string => Boolean(id));
  const ratings = await resolveImdbRatings(supabase, imdbIds, known, omdbKey, runLater, (saving) => after(saving));
  return {
    ratings,
    movies: movies.map((movie) => {
      if (!movie.imdb_id) return movie;
      const rating = ratings.get(movie.imdb_id)?.rating ?? null;
      return { ...movie, rating, rating_source: rating ? 'IMDb' : null };
    }),
  };
}

// Speelduur en taal horen bij elke poster. Ontbreekt een van beide (lijsten uit de catalogus kennen
// de taal niet, en soms mislukte het ophalen van de speelduur), dan halen we de film los bij TMDB op.
// Dat antwoord bewaart Next een week; een gevonden speelduur zetten we ook in de filmcache.
// Daarna weten we ook de oorspronkelijke titel, en krijgen Engelstalige films hun Engelse titel en poster.
const MOVIE_FACTS_REVALIDATE_SECONDS = 7 * 24 * 60 * 60;
async function withRuntimeAndLanguage<T extends { id: number; title?: string; original_title?: string | null; poster_path?: string | null; runtime_minutes?: number | null; original_language?: string | null }>(
  movies: T[], apiKey: string, knownLanguages: Map<number, string> = new Map(), alreadyFetched: ReadonlyMap<number, unknown> = new Map()
): Promise<T[]> {
  const runtimeFixes: Array<{ id: number; runtime_minutes: number }> = [];
  const result = await Promise.all(movies.map(async (movie) => {
    let language = movie.original_language || knownLanguages.get(movie.id) || null;
    let runtime = movie.runtime_minutes || null;
    let originalTitle = movie.original_title || null;
    if ((!runtime || !language || (language === 'en' && !originalTitle)) && !alreadyFetched.has(movie.id)) {
      try {
        const response = await fetchWithTimeout(
          `https://api.themoviedb.org/3/movie/${movie.id}?api_key=${apiKey}&language=nl-NL`,
          { next: { revalidate: MOVIE_FACTS_REVALIDATE_SECONDS } },
          2500
        );
        const details = response.ok ? await response.json() : null;
        if (!language && typeof details?.original_language === 'string') language = details.original_language;
        if (!originalTitle && typeof details?.original_title === 'string') originalTitle = details.original_title;
        if (!runtime && Number(details?.runtime) > 0) {
          runtime = Number(details.runtime);
          runtimeFixes.push({ id: movie.id, runtime_minutes: runtime });
        }
      } catch { /* Dan zonder speelduur of taal. */ }
    }
    return { ...movie, runtime_minutes: runtime, original_language: language, original_title: originalTitle };
  }));
  if (supabase) {
    const db = supabase;
    runtimeFixes.forEach(({ id, runtime_minutes }) => saveAfterResponse('Speelduur kon niet in de filmcache:', () =>
      db.from('cached_movies').update({ runtime_minutes }).eq('id', id).is('runtime_minutes', null)));
  }
  return withEnglishTitles(result, apiKey);
}

// Nieuwe films in één keer in de filmcache zetten (de pagina wacht daar niet op).
function saveCachedMovies(movies: any[]) {
  if (!supabase || !movies.length) return;
  const db = supabase;
  const updatedAt = new Date().toISOString();
  saveAfterResponse('Filmcache kon niet worden bijgewerkt:', () => db
    .from('cached_movies')
    .upsert(movies.map((movie) => ({
      id: movie.id,
      imdb_id: movie.imdb_id,
      title: movie.title,
      overview: movie.overview,
      poster_path: movie.poster_path,
      backdrop_path: movie.backdrop_path,
      release_date: movie.release_date,
      runtime_minutes: movie.runtime_minutes,
      genres: movie.genres,
      director: movie.director,
      cast_members: movie.cast,
      rating: movie.rating,
      rating_source: movie.rating_source,
      providers: movie.providers,
      updated_at: updatedAt,
    }))));
}

// --- Nachtelijke filmcatalogus -------------------------------------------------
// Films die de nachtelijke taak (/api/cron/catalog) heeft klaargezet. Lijsten en genre-rijen komen
// hieruit: één databasevraag per pagina, zonder TMDB-vragen per film.
const CATALOG_PAGE_SIZE = 20;
// Zo recent moet de nachtelijke ronde een film op een dienst hebben gezien.
const CATALOG_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const CATALOG_COLUMNS = 'id, imdb_id, title, overview, poster_path, backdrop_path, release_date, runtime_minutes, genres, director, cast_members, rating, rating_source, providers';

// Oudere filmgegevens gebruiken soms de TMDB-spelling van een genre.
const CATALOG_GENRE_ALIASES: Record<string, string[]> = {
  Fantasy: ['Fantasie'],
  Historisch: ['Geschiedenis'],
  Sciencefiction: ['Science Fiction'],
  Televisiefilm: ['TV Film', 'Tv-film'],
};

// Bioscooplijsten die de nachtelijke taak (/api/cron/cinema) klaarzet. Na zoveel tijd zijn ze te oud
// (bijvoorbeeld als de taak een nacht mislukte) en halen we de lijst weer live op.
const CINEMA_LIST_MAX_AGE_MS = 36 * 60 * 60 * 1000;

// Eén bioscooppagina uit de database, of null als die er (nog) niet is: dan live ophalen bij TMDB.
async function readCinemaList(mode: 'now' | 'upcoming', page: number): Promise<{ movies: unknown[]; totalPages: number } | null> {
  if (!supabase || !Number.isSafeInteger(page) || page < 1) return null;
  try {
    const { data, error } = await supabase
      .from('cinema_lists')
      .select('movies, total_pages, updated_at')
      .eq('mode', mode)
      .eq('page', page)
      .maybeSingle();
    if (error || !data || !Array.isArray(data.movies)) return null;
    if (Date.now() - Date.parse(data.updated_at) > CINEMA_LIST_MAX_AGE_MS) return null;
    return { movies: data.movies, totalPages: Number(data.total_pages) || 1 };
  } catch {
    return null;
  }
}

// De nachtelijke catalogus haalt regisseur en cast in porties op; nieuwe films hebben die soms nog niet.
// Vul ze dan hier aan (één TMDB-vraag per film, een week bewaard) en sla ze op, zodat het maar één keer hoeft.
type CreditsFields = { id: number; director?: string | null; cast?: string[] };
interface TmdbCredits { crew?: Array<{ job?: string; name?: string }>; cast?: Array<{ name?: string }> }
async function withMissingCredits<T extends CreditsFields>(movies: T[], apiKey: string, alreadyFetched: ReadonlyMap<number, unknown> = new Map()): Promise<T[]> {
  const missing = movies.filter((movie) => !movie.director && !(movie.cast || []).length && !alreadyFetched.has(movie.id));
  if (!missing.length) return movies;
  const found = new Map<number, { director: string | null; cast: string[] }>();
  await Promise.all(missing.map(async (movie) => {
    try {
      const response = await fetchWithTimeout(
        `https://api.themoviedb.org/3/movie/${movie.id}/credits?api_key=${apiKey}`,
        { next: { revalidate: 604800 } },
        2500
      );
      if (!response.ok) return;
      const data: TmdbCredits = await response.json();
      const director = (data.crew || []).find((person) => person.job === 'Director')?.name || null;
      const cast = (data.cast || []).slice(0, 8).map((person) => person.name).filter((name): name is string => Boolean(name));
      if (director || cast.length) found.set(movie.id, { director, cast });
    } catch {
      // Zonder regisseur en cast werkt de lijst gewoon; de nachtelijke ronde vult ze later aan.
    }
  }));
  if (supabase && found.size) {
    // Alleen deze twee kolommen bijwerken; de rest van de catalogusrij blijft zoals hij is.
    const db = supabase;
    found.forEach((credits, id) => saveAfterResponse('Regisseur en cast opslaan mislukt:', () => db
      .from('cached_movies')
      .update({ director: credits.director, cast_members: credits.cast })
      .eq('id', id)));
  }
  return movies.map((movie) => {
    const credits = found.get(movie.id);
    return credits ? { ...movie, director: credits.director, cast: credits.cast } : movie;
  });
}

interface CatalogRequest {
  providers: string[];
  genres: string[];
  shortMax: number | null;
  page: number;
}

// Eén pagina uit de catalogus, of null als de catalogus (nog) niet bruikbaar is: dan gebruikt de API TMDB.
async function readCatalogPage({ providers, genres, shortMax, page }: CatalogRequest): Promise<{ movies: any[]; totalPages: number } | null> {
  if (!supabase || !providers.length) return null;
  try {
    const from = (page - 1) * CATALOG_PAGE_SIZE;
    let request = supabase
      .from('cached_movies')
      .select(CATALOG_COLUMNS, { count: 'exact' })
      .gte('catalog_seen_at', new Date(Date.now() - CATALOG_MAX_AGE_MS).toISOString())
      .overlaps('catalog_providers', providers);
    if (genres.length) request = request.overlaps('genres', genres.flatMap((genre) => [genre, ...(CATALOG_GENRE_ALIASES[genre] ?? [])]));
    if (shortMax) request = request.gte('runtime_minutes', 60).lte('runtime_minutes', shortMax).gte('tmdb_vote_count', 300);
    const { data, count, error } = await request
      .order('tmdb_popularity', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + CATALOG_PAGE_SIZE - 1);
    if (error) {
      console.warn('Catalogus lezen mislukt, terug naar TMDB:', error.message);
      return null;
    }
    // Lege eerste pagina: catalogus nog niet gevuld (of niets voor dit filter) → TMDB.
    if (page === 1 && !data?.length) return null;
    const movies = (data || []).map((row: any) => ({
      id: row.id,
      imdb_id: row.imdb_id,
      title: row.title,
      overview: row.overview || '',
      poster_path: row.poster_path || '',
      backdrop_path: row.backdrop_path || '',
      release_date: row.release_date || '',
      runtime_minutes: row.runtime_minutes,
      genres: row.genres || [],
      director: row.director,
      cast: row.cast_members || [],
      rating: row.rating,
      rating_source: row.rating_source,
      providers: Array.isArray(row.providers) ? row.providers : [],
    }));
    return { movies, totalPages: Math.max(1, Math.ceil((count ?? movies.length) / CATALOG_PAGE_SIZE)) };
  } catch {
    return null;
  }
}

// Filmgegevens zijn voor iedereen gelijk: laat Vercel elk geslaagd antwoord een uur bewaren
// (en daarna nog een dag terwijl het op de achtergrond ververst). Browsers bewaren het zelf niet.
const CDN_CACHE_CONTROL = 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400';
// Films van een acteur of regisseur veranderen zelden: een dag bewaren, en daarna nog een week
// meteen tonen terwijl Vercel op de achtergrond de nieuwe versie ophaalt.
const PERSON_CDN_CACHE_CONTROL = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800';
// Zo lang gebruiken we bewaarde filmgegevens op een acteurpagina, ook als de film niet op een dienst staat.
// Oude films die nergens te streamen zijn veranderen zelden; komt er een op een dienst, dan ziet de
// nachtelijke catalogus dat en staat hij meteen goed in je tips.
const PERSON_MOVIE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export async function GET(request: Request) {
  const { result: response, incomplete } = await trackDatabase(() => handleGet(request));
  if (response.status === 200) {
    const isPerson = new URL(request.url).searchParams.has('personId');
    const complete = isPerson ? PERSON_CDN_CACHE_CONTROL : CDN_CACHE_CONTROL;
    // Deed de database even niet mee, dan missen er waarschijnlijk IMDb-cijfers: niet lang bewaren.
    response.headers.set('Cache-Control', incomplete ? INCOMPLETE_CACHE_CONTROL : complete);
  }
  return response;
}

async function handleGet(request: Request) {
  const apiKey = process.env.TMDB_API_KEY;
  const omdbKey = process.env.OMDB_API_KEY;

  if (!apiKey) {
    return NextResponse.json({ error: 'TMDB_API_KEY ontbreekt' }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const trailerMovieId = searchParams.get('trailerMovieId');

  if (trailerMovieId) {
    try {
      const videosUrl = `https://api.themoviedb.org/3/movie/${encodeURIComponent(
        trailerMovieId
      )}/videos?api_key=${apiKey}`;
      const videosResponse = await fetchWithTimeout(videosUrl, {
        next: { revalidate: 3600 },
      });
      const videosData = videosResponse.ok ? await videosResponse.json() : null;

      const videos = (videosData?.results || []) as Array<{
        site?: string;
        type?: string;
        key?: string;
        official?: boolean;
        iso_639_1?: string;
      }>;

      const youtubeVideos = videos.filter(
        (video) => video.site?.toLowerCase() === 'youtube' && Boolean(video.key)
      );

      const trailer =
        youtubeVideos.find(
          (video) =>
            video.type === 'Trailer' &&
            video.official &&
            video.iso_639_1 === 'nl'
        ) ||
        youtubeVideos.find((video) => video.type === 'Trailer' && video.official) ||
        youtubeVideos.find((video) => video.type === 'Trailer') ||
        youtubeVideos.find((video) => video.type === 'Teaser') ||
        youtubeVideos[0];

      return NextResponse.json({ youtubeKey: trailer?.key ?? null });
    } catch {
      return NextResponse.json(
        { error: 'Fout bij het ophalen van de trailer' },
        { status: 500 }
      );
    }
  }

  const page = searchParams.get('page') || '1';
  const query = searchParams.get('query');
  const onboardingSearch = searchParams.get('onboarding') === 'true' && Boolean(query?.trim());
  const peopleQuery = searchParams.get('people')?.trim();
  const personId = searchParams.get('personId');
  const similarToParam = searchParams.get('similarTo');
  const similarToId = similarToParam ? Number.parseInt(similarToParam, 10) : null;
  const nowPlaying = searchParams.get('nowPlaying') === 'true';
  const upcoming = searchParams.get('upcoming') === 'true';
  const cinemaList = nowPlaying || upcoming;
  // Bioscoop: eerst de lijst van vannacht. fresh=1 (gebruikt door de nachtelijke taak zelf) haalt live op.
  if (cinemaList && searchParams.get('fresh') !== '1') {
    const stored = await readCinemaList(upcoming ? 'upcoming' : 'now', Number.parseInt(page, 10));
    if (stored) return NextResponse.json({ page: Number(page), totalPages: stored.totalPages, movies: stored.movies });
  }
  const sortBy = searchParams.get('sortBy');
  // "Korte films": alleen films tot zoveel minuten (60-180), met genoeg stemmen.
  const shortParam = Number.parseInt(searchParams.get('short') || '', 10);
  const shortMax = Number.isFinite(shortParam) && shortParam >= 60 && shortParam <= 180 ? shortParam : null;
  const discoverySortQuery =
    sortBy === 'imdbCandidates'
      ? 'vote_average.desc&vote_count.gte=200'
      : 'popularity.desc';

  const providersParam = searchParams.get('providers');
  const selectedProviderNames = providersParam
    ? new Set(providersParam.split(',').filter(Boolean))
    : null;

  const selectedProviderIds = selectedProviderNames
    ? Object.entries(TARGET_PROVIDERS)
        .filter(([, providerName]) => selectedProviderNames.has(providerName))
        .map(([providerId]) => providerId)
    : [];

  const providerIdsQuery =
    selectedProviderIds.length > 0 ? selectedProviderIds.join('|') : PROVIDER_IDS_QUERY;

  const isSearch = Boolean(query && query.trim() !== '');
  const genreNames = (searchParams.get('genre') || '')
    .split('|')
    .map((name) => name.trim())
    .filter(Boolean);

  // Ook de TMDB-spelling herkennen ("Fantasie" naast "Fantasy"): die komt mee met sommige films.
  const genreNameToId = new Map(
    Object.entries(TMDB_GENRES).flatMap(([id, name]) => [name, ...(CATALOG_GENRE_ALIASES[name] ?? [])].map((spelling) => [spelling.toLocaleLowerCase(), id] as const))
  );

  const genreIds = Array.from(
    new Set(
      genreNames
        .map((name) => genreNameToId.get(name.toLocaleLowerCase()))
        .filter((id): id is string => Boolean(id))
    )
  );

  if (genreNames.some((name) => !genreNameToId.has(name.toLocaleLowerCase()))) {
    return NextResponse.json({ error: 'Onbekend filmgenre' }, { status: 400 });
  }

  if (similarToParam && (!Number.isSafeInteger(similarToId) || (similarToId || 0) <= 0)) {
    return NextResponse.json({ error: 'Ongeldig filmnummer' }, { status: 400 });
  }

  try {
    if (sortBy === 'imdbCatalog') {
      const supported = new Set(Object.values(TARGET_PROVIDERS));
      const providers = [...(selectedProviderNames ?? [])].filter((name) => supported.has(name));
      if (!providers.length) return NextResponse.json({ movies: [], totalPages: 0 });
      const requestedPage = Math.max(1, Math.min(500, Math.trunc(Number(searchParams.get('page')) || 1)));
      try {
        // Vaste volgorde, zodat dezelfde diensten altijd dezelfde bewaarde lijst gebruiken.
        const data = await readTopMovies(providers.sort(), requestedPage);
        return NextResponse.json({ ...data, movies: await withImdbVotes(await withRuntimeAndLanguage(await withReadableTitles(data.movies.filter(isFeatureFilm), apiKey), apiKey)) });
      } catch (error) {
        console.warn('IMDb-catalogus ophalen mislukt:', error instanceof Error ? error.message : error);
        return NextResponse.json({ error: 'IMDb-catalogus kon niet worden geladen' }, { status: 503 });
      }
    }

    if (peopleQuery) {
      const peopleUrl =
        `https://api.themoviedb.org/3/search/person?api_key=${apiKey}` +
        `&language=nl-NL&query=${encodeURIComponent(peopleQuery)}&include_adult=false`;
      const peopleResponse = await fetchWithTimeout(peopleUrl, {
        next: { revalidate: 3600 },
      });

      if (!peopleResponse.ok) {
        return NextResponse.json(
          { error: 'Personen konden niet worden opgehaald' },
          { status: peopleResponse.status }
        );
      }

      const peopleData = await peopleResponse.json();
      const people = (peopleData.results || [])
        .filter((person: any) =>
          ['Acting', 'Directing'].includes(person.known_for_department)
        )
        .slice(0, 8)
        .map((person: any) => ({
          id: person.id,
          name: person.name,
          known_for_department: person.known_for_department,
          profile_path: person.profile_path,
        }));

      return NextResponse.json({ people });
    }

    const metadataIds = searchParams.get('metadataIds');

    if (metadataIds) {
      const ids = Array.from(
        new Set(
          metadataIds
            .split(',')
            .map((id) => Number.parseInt(id, 10))
            .filter((id) => Number.isSafeInteger(id) && id > 0)
        )
      ).slice(0, 25);

      const cachedMap = new Map<number, any>();
      const previousImdbRatings = new Map<string, string>();

      if (supabase && ids.length > 0) {
        try {
          const { data } = await supabase
            .from('cached_movies')
            .select('*')
            .in('id', ids);

          (data || []).forEach((row: any) => {
            if (!row.imdb_id) return;
            const previousRating = row.rating_source === 'IMDb' ? validImdbRating(row.rating) : null;
            if (previousRating) previousImdbRatings.set(row.imdb_id, previousRating);

            const providers = Array.isArray(row.providers) ? row.providers : [];
            const updatedAt = Date.parse(row.updated_at || '');
            const cacheIsFresh =
              Number.isFinite(updatedAt) &&
              Date.now() - updatedAt < 24 * 60 * 60 * 1000;

            if (providers.length > 0 && cacheIsFresh) {
              cachedMap.set(row.id, {
                ...row,
                cast: row.cast_members || [],
                providers,
              });
            }
          });
        } catch {
          // Continue with TMDb if the database cache is unavailable.
        }
      }

      const missingIds = ids.filter((id) => !cachedMap.has(id));
      const fetchedMovies = await Promise.all(
        missingIds.map(async (id) => {
          try {
            const [detailsResponse, providerResponse] = await Promise.all([
              fetchWithTimeout(
                `https://api.themoviedb.org/3/movie/${id}?api_key=${apiKey}&language=nl-NL&append_to_response=credits,external_ids`,
                { next: { revalidate: 3600 } }
              ),
              fetchWithTimeout(
                `https://api.themoviedb.org/3/movie/${id}/watch/providers?api_key=${apiKey}`,
                { next: { revalidate: 86400 } },
                2500
              ).catch(() => null),
            ]);

            if (!detailsResponse.ok) return null;

            const details = await detailsResponse.json();
            const providerData = providerResponse?.ok
              ? await providerResponse.json()
              : null;
            const dutchFlatrateProviders: any[] =
              providerData?.results?.NL?.flatrate || [];
            const providerMap = new Map<string, Provider>();

            dutchFlatrateProviders.forEach((provider) => {
              const canonicalName = TARGET_PROVIDERS[provider.provider_id];

              if (canonicalName && !providerMap.has(canonicalName)) {
                providerMap.set(canonicalName, {
                  provider_id: provider.provider_id,
                  provider_name: canonicalName,
                  logo_path: provider.logo_path,
                });
              }
            });

            const director = details.credits?.crew?.find(
              (person: any) => person.job === 'Director'
            )?.name;
            const imdbId = details.external_ids?.imdb_id || details.imdb_id || null;
            const previousRating = imdbId ? previousImdbRatings.get(imdbId) ?? null : null;
            // Het IMDb-cijfer volgt hieronder voor alle films tegelijk.
            const rating = previousRating;
            const cast = (details.credits?.cast || [])
              .slice(0, 8)
              .map((person: any) => person.name);
            const genres = (details.genres || []).map((genre: any) => genre.name);
            const providers = Array.from(providerMap.values());

            const movie = {
              id: details.id,
              imdb_id: imdbId,
              title: displayMovieTitle(details),
              original_title: details.original_title || null,
              overview: details.overview || '',
              poster_path: details.poster_path || '',
              backdrop_path: details.backdrop_path || '',
              genres,
              director,
              cast,
              runtime_minutes: details.runtime || null,
              original_language: details.original_language || null,
              release_date: details.release_date || '',
              rating,
              rating_source: rating ? 'IMDb' : null,
              providers,
              // Mislukte vraag: een lege lijst betekent dan niet dat de film nergens staat.
              providers_checked: Boolean(providerResponse?.ok),
            };


            return movie;
          } catch {
            return null;
          }
        })
      );

      fetchedMovies
        .filter((movie): movie is NonNullable<typeof movie> => movie !== null)
        .forEach((movie) => cachedMap.set(movie.id, movie));

      const resultList = ids
        .map((id) => cachedMap.get(id))
        .filter((movie) => movie !== undefined && movie !== null);

      const { movies: ratedMovieList, ratings } = await applyImdbRatings(await withMissingCredits(resultList, apiKey), omdbKey);
      const ratedMovies = await withReadableTitles(ratedMovieList, apiKey);
      saveCachedMovies(ratedMovies.filter((movie) => missingIds.includes(movie.id)));
      return NextResponse.json({ movies: await withImdbVotes(await withRuntimeAndLanguage(ratedMovies, apiKey), ratings) });
    }

    let rawMovies: any[] = [];
    let didYouMean: string | null = null;
    let totalPages = 1;

    // Gewone lijsten en genre-rijen (gesorteerd op populariteit) uit de nachtelijke catalogus.
    const catalogPage = !cinemaList && !personId && !isSearch && !similarToId && sortBy !== 'imdbCandidates'
      ? await readCatalogPage({
          providers: selectedProviderNames?.size
            ? [...selectedProviderNames].filter((name) => Object.values(TARGET_PROVIDERS).includes(name))
            : [...new Set(Object.values(TARGET_PROVIDERS))],
          genres: genreIds.map((id) => TMDB_GENRES[Number(id)]),
          shortMax,
          page: Math.max(1, Math.min(500, Math.trunc(Number(page)) || 1)),
        })
      : null;
    const cachedMoviesMap = new Map<number, any>();

    if (catalogPage) {
      catalogPage.movies = await withMissingCredits(catalogPage.movies, apiKey);
      rawMovies = catalogPage.movies;
      totalPages = catalogPage.totalPages;
      catalogPage.movies.forEach((movie) => cachedMoviesMap.set(movie.id, movie));
    } else if (cinemaList) {
      const cinemaUrl =
        `https://api.themoviedb.org/3/movie/${upcoming ? 'upcoming' : 'now_playing'}?api_key=${apiKey}` +
        `&language=nl-NL&region=NL&page=${page}`;
      const cinemaResponse = await fetchWithTimeout(cinemaUrl, {
        next: { revalidate: 1800 },
      });

      if (!cinemaResponse.ok) {
        return NextResponse.json(
          { error: 'Bioscoopfilms konden niet worden opgehaald' },
          { status: cinemaResponse.status }
        );
      }

      const cinemaData = await cinemaResponse.json();
      // Alleen echte bioscoopfilms: geen concerten, documentaires, tv-films of evenementen zonder poster.
      rawMovies = (cinemaData.results || []).filter((movie: any) =>
        movie.poster_path && !(movie.genre_ids || []).some((id: number) => CINEMA_EXCLUDED_GENRES.has(id)));
      totalPages = cinemaData.total_pages || 1;
    } else if (personId) {
      const creditsUrl =
        `https://api.themoviedb.org/3/person/${encodeURIComponent(personId)}/movie_credits` +
        `?api_key=${apiKey}&language=nl-NL`;
      const creditsResponse = await fetchWithTimeout(creditsUrl, {
        next: { revalidate: 86400 },
      });

      if (!creditsResponse.ok) {
        return NextResponse.json(
          { error: 'Films van deze persoon konden niet worden opgehaald' },
          { status: creditsResponse.status }
        );
      }

      const creditsData = await creditsResponse.json();
      const credits = [
        ...(creditsData.cast || []),
        ...(creditsData.crew || []).filter(
          (credit: any) => credit.job === 'Director'
        ),
      ];
      const uniqueCredits = new Map<number, any>();

      credits.forEach((credit: any) => {
        if (!uniqueCredits.has(credit.id)) {
          uniqueCredits.set(credit.id, credit);
        }
      });

      rawMovies = Array.from(uniqueCredits.values())
        .sort((first, second) => (second.popularity || 0) - (first.popularity || 0))
        .slice(0, 25);
    } else if (isSearch) {
      const searchUrl =
        `https://api.themoviedb.org/3/search/movie?api_key=${apiKey}` +
        `&language=nl-NL&query=${encodeURIComponent(query!.trim())}` +
        `&page=${page}&include_adult=false`;
      const searchResponse = await fetchWithTimeout(searchUrl, {
        next: { revalidate: 600 },
      });

      if (!searchResponse.ok) {
        return NextResponse.json(
          { error: 'Zoekresultaten konden niet worden opgehaald' },
          { status: searchResponse.status }
        );
      }

      const searchData = await searchResponse.json();
      rawMovies = searchData.results || [];
      totalPages = searchData.total_pages || 1;
      // Slim zoeken: niets gevonden (bijvoorbeeld door een typfout als "loin king")?
      // Zoek dan op losse woorden en kies de titels die het meest op je zoekopdracht lijken.
      if (!rawMovies.length && Number(page) === 1 && !onboardingSearch) {
        const fuzzy = await fuzzySearchMovies(query!.trim(), apiKey);
        rawMovies = fuzzy.movies;
        totalPages = 1;
        didYouMean = fuzzy.suggestion;
      }
    } else if (genreIds.length > 0) {
      const discoverUrl =
        `https://api.themoviedb.org/3/discover/movie?api_key=${apiKey}` +
        '&language=nl-NL&sort_by=' + discoverySortQuery + '&watch_region=NL' +
        `&with_watch_providers=${providerIdsQuery}` +
        `&with_watch_monetization_types=flatrate` +
        `&with_genres=${genreIds.join('|')}&page=${page}&include_adult=false`;
      const discoverResponse = await fetchWithTimeout(discoverUrl, {
        next: { revalidate: 3600 },
      });

      if (!discoverResponse.ok) {
        return NextResponse.json(
          { error: 'Films binnen dit genre konden niet worden opgehaald' },
          { status: discoverResponse.status }
        );
      }

      const discoverData = await discoverResponse.json();
      rawMovies = discoverData.results || [];
      totalPages = discoverData.total_pages || 1;
    } else if (similarToId) {
      const recommendationsUrl =
        `https://api.themoviedb.org/3/movie/${similarToId}/recommendations` +
        `?api_key=${apiKey}&language=nl-NL&page=${page}`;
      const recommendationsResponse = await fetchWithTimeout(recommendationsUrl, {
        next: { revalidate: 3600 },
      });

      if (!recommendationsResponse.ok) {
        return NextResponse.json(
          { error: 'Vergelijkbare films konden niet worden opgehaald' },
          { status: recommendationsResponse.status }
        );
      }

      const recommendationsData = await recommendationsResponse.json();
      rawMovies = recommendationsData.results || [];
      totalPages = recommendationsData.total_pages || 1;
    } else {
      const discoverUrl =
        `https://api.themoviedb.org/3/discover/movie?api_key=${apiKey}` +
        '&language=nl-NL&sort_by=' + discoverySortQuery + '&watch_region=NL' +
        `&with_watch_providers=${providerIdsQuery}` +
        `&with_watch_monetization_types=flatrate&page=${page}&include_adult=false` +
        (shortMax ? `&with_runtime.gte=60&with_runtime.lte=${shortMax}&vote_count.gte=300` : '');
      const discoverResponse = await fetchWithTimeout(discoverUrl, {
        next: { revalidate: 3600 },
      });

      if (!discoverResponse.ok) {
        return NextResponse.json(
          { error: 'Films konden niet worden opgehaald' },
          { status: discoverResponse.status }
        );
      }

      const discoverData = await discoverResponse.json();
      rawMovies = discoverData.results || [];
      totalPages = discoverData.total_pages || 1;
    }

    const movieIds = rawMovies.map((movie: any) => movie.id);

    if (supabase && movieIds.length > 0 && !catalogPage) {
      try {
        const { data: dbMovies } = await supabase
          .from('cached_movies')
          .select('*')
          .in('id', movieIds);

        (dbMovies || []).forEach((row: any) => {
          const providersList = Array.isArray(row.providers) ? row.providers : [];

          // Op een acteurpagina ook films die nergens te streamen zijn, als we ze onlangs nog nakeken:
          // anders vragen we bij elk bezoek voor elke oude film opnieuw drie dingen aan TMDB.
          const recentlyChecked = Boolean(personId) && Date.now() - Date.parse(row.updated_at || '') < PERSON_MOVIE_MAX_AGE_MS;
          if (row.imdb_id && (cinemaList || providersList.length > 0 || recentlyChecked)) {
            cachedMoviesMap.set(row.id, {
              id: row.id,
              imdb_id: row.imdb_id,
              title: row.title,
              overview: row.overview || '',
              poster_path: row.poster_path || '',
              backdrop_path: row.backdrop_path || '',
              release_date: row.release_date || '',
              runtime_minutes: row.runtime_minutes,
              genres: row.genres || [],
              director: row.director,
              cast: row.cast_members || [],
              rating: row.rating,
              rating_source: row.rating_source,
              providers: providersList,
            });
          }
        });
      } catch (error) {
        console.warn('Fout bij het uitlezen van cached_movies:', error);
      }
    }

    const newMovieIds = new Set<number>();
    // Films die we zojuist volledig bij TMDB ophaalden, met waar ze in Nederland te zien zijn. Wat daar ontbreekt
    // (bijvoorbeeld de speelduur), heeft TMDB niet: dat hoeven we niet nog eens te vragen.
    const fetchedWatchData = new Map<number, any>();
    const enrichedWithoutRatings = await Promise.all(
      rawMovies.map(async (movie: any) => {
        if (cachedMoviesMap.has(movie.id)) {
          const cachedMovie = cachedMoviesMap.get(movie.id);

          return { ...cachedMovie, title: displayMovieTitle(movie, cachedMovie.title), original_title: movie.original_title || null, original_language: movie.original_language || cachedMovie.original_language || null };
        }

        try {
          // Alles in één aanvraag. Met drie losse aanvragen per film (60 per zoekopdracht) liep er vaak een
          // tegen de tijdslimiet aan: dan wachtte je 2,5 seconde en miste de film ook nog gegevens.
          const detailsResponse = await fetchWithTimeout(
            `https://api.themoviedb.org/3/movie/${movie.id}?api_key=${apiKey}&language=nl-NL&append_to_response=credits,external_ids,watch/providers`,
            { next: { revalidate: 86400 } },
            2500
          ).catch(() => null);
          const detailsData = detailsResponse?.ok
            ? await detailsResponse.json()
            : null;
          let providerData = detailsData?.['watch/providers'] ?? null;
          if (detailsData && !providerData) {
            // Vangnet: stuurt TMDB de kijkinformatie niet mee, dan los opvragen.
            const providerResponse = await fetchWithTimeout(
              `https://api.themoviedb.org/3/movie/${movie.id}/watch/providers?api_key=${apiKey}`,
              { next: { revalidate: 86400 } },
              2500
            ).catch(() => null);
            providerData = providerResponse?.ok ? await providerResponse.json() : null;
          }
          if (providerData) fetchedWatchData.set(movie.id, providerData.results?.NL ?? null);
          const dutchFlatrateProviders: any[] =
            providerData?.results?.NL?.flatrate || [];
          const providerMap = new Map<string, Provider>();

          dutchFlatrateProviders.forEach((provider) => {
            const canonicalName = TARGET_PROVIDERS[provider.provider_id];

            if (canonicalName && !providerMap.has(canonicalName)) {
              providerMap.set(canonicalName, {
                provider_id: provider.provider_id,
                provider_name: canonicalName,
                logo_path: provider.logo_path,
              });
            }
          });

          const imdbId = detailsData?.external_ids?.imdb_id || detailsData?.imdb_id || null;
          // Het IMDb-cijfer volgt hieronder voor alle films tegelijk.
          const realImdbRating: string | null = null;

          const genres =
            detailsData?.genres?.map((genre: any) => genre.name) ||
            (movie.genre_ids || [])
              .map((id: number) => TMDB_GENRES[id])
              .filter(Boolean);
          const director =
            detailsData?.credits?.crew?.find(
              (person: any) => person.job === 'Director'
            )?.name || null;
          const cast = (detailsData?.credits?.cast || [])
            .slice(0, 8)
            .map((person: any) => person.name);
          const providers = Array.from(providerMap.values());

          const newMovie = {
            id: movie.id,
            imdb_id: imdbId,
            title: displayMovieTitle(detailsData ?? movie, displayMovieTitle(movie)),
            original_title: detailsData?.original_title || movie.original_title || null,
            overview: detailsData?.overview || movie.overview || '',
            poster_path: detailsData?.poster_path || movie.poster_path || '',
            backdrop_path: detailsData?.backdrop_path || movie.backdrop_path || '',
            release_date: detailsData?.release_date || movie.release_date || '',
            runtime_minutes: detailsData?.runtime || null,
            original_language: detailsData?.original_language || movie.original_language || null,
            genres,
            director,
            cast,
            rating: realImdbRating,
            rating_source: realImdbRating ? 'IMDb' : null,
            providers,
          };

          newMovieIds.add(newMovie.id);

          return newMovie;
        } catch {

          return {
            id: movie.id,
            title: displayMovieTitle(movie),
            original_title: movie.original_title || null,
            overview: movie.overview || '',
            poster_path: movie.poster_path || '',
            release_date: movie.release_date || '',
            original_language: movie.original_language || null,
            genres: (movie.genre_ids || [])
              .map((id: number) => TMDB_GENRES[id])
              .filter(Boolean),
            rating: null,
            rating_source: null,
            providers: [],
          };
        }
      })
    );

    // Zoeken levert vaak onbekende films op zonder cijfer. Daar laten we de bezoeker niet op wachten.
    const { movies: ratedEnrichedMovies, ratings: imdbRatings } = await applyImdbRatings(enrichedWithoutRatings, omdbKey, isSearch ? after : undefined);
    // Geen Nederlandse titel en de oorspronkelijke in een ander schrift? Dan de Engelse titel.
    const enrichedMovies = await withReadableTitles(ratedEnrichedMovies, apiKey);
    saveCachedMovies(enrichedMovies.filter((movie: any) => newMovieIds.has(movie.id)));

    // Zoeken toont altijd alle films (ook die niet op jouw diensten staan); de site zet ze in een aparte groep.
    const providerFilteredMovies = await withRuntimeAndLanguage((cinemaList || onboardingSearch || isSearch)
      ? enrichedMovies
      : enrichedMovies.filter((movie) => {
          if (!selectedProviderNames || selectedProviderNames.size === 0) {
            return movie.providers && movie.providers.length > 0;
          }

          return movie.providers?.some((provider: any) =>
            selectedProviderNames.has(provider.provider_name)
          );
        }),
      apiKey,
      new Map<number, string>(rawMovies.filter((movie) => movie.original_language).map((movie) => [movie.id, movie.original_language])),
      fetchedWatchData
    );

    let finalMovies: any[] = providerFilteredMovies;
    if (isSearch && !onboardingSearch) {
      // Films die niet op jouw diensten staan alleen tonen als ze bekend genoeg zijn,
      // zodat "harry potter" geen rij obscure documentaires en fanfilms oplevert.
      const voteCounts = new Map<number, number>(rawMovies.map((movie: any) => [movie.id, Number(movie.vote_count) || 0]));
      const isAvailable = (movie: any) => (movie.providers || []).some((provider: any) =>
        !selectedProviderNames || selectedProviderNames.size === 0 || selectedProviderNames.has(provider.provider_name));
      const relevant = providerFilteredMovies.filter((movie: any) =>
        isAvailable(movie) || (voteCounts.get(movie.id) ?? 0) >= MIN_SEARCH_VOTES_ELSEWHERE);
      finalMovies = await withWatchNotes(relevant, selectedProviderNames, apiKey, fetchedWatchData);
    }
    // Tips en filmrijen: alleen speelfilms. Zoek je zelf op titel of op een acteur, dan vind je alles.
    if (!isSearch && !personId && !cinemaList) finalMovies = finalMovies.filter(isFeatureFilm);
    if (cinemaList) {
      // Nu te zien: al in de Nederlandse bioscoop. Binnenkort: komt in Nederland nog uit.
      const today = todayInAmsterdam();
      const popularity = new Map<number, number>(rawMovies.map((movie: any) => [movie.id, Number(movie.popularity) || 0]));
      const dated = (await withCinemaDetails(providerFilteredMovies, apiKey))
        .map((movie: any) => ({ ...movie, popularity: popularity.get(movie.id) ?? null }));
      finalMovies = dated.filter((movie: any) => {
        const release = movie.nl_release_date || movie.release_date || '';
        // Korte films en registraties (bijvoorbeeld een concert van 10 minuten) overslaan.
        if (movie.runtime_minutes && movie.runtime_minutes < CINEMA_MIN_RUNTIME) return false;
        if ((movie.genres || []).some((genre: string) => CINEMA_EXCLUDED_GENRE_NAMES.has(genre))) return false;
        if (upcoming) return release > today;
        return !release || release <= today;
      });
    }

    return NextResponse.json({
      page: Number(page),
      totalPages,
      ...(didYouMean ? { didYouMean } : {}),
      movies: await withImdbVotes(await withMissingCredits(finalMovies, apiKey, fetchedWatchData), imdbRatings),
    });
  } catch {
    return NextResponse.json({ error: 'Interne serverfout' }, { status: 500 });
  }
}
 