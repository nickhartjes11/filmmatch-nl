// Films, diensten en filters voor het dashboard. Losse functies zonder React, zodat ze te testen zijn.
import type { LibraryView, Movie, MovieRating, StreamingPlatform } from '../../components/types.ts';
import { calculateMatchScore, type MatchPreferences, type MovieTasteSignals, type RatedMovieTasteSignals } from '../recommendations/matchScore.ts';
import { pickDiverseSeeds } from '../recommendations/diversity.ts';
import { ONBOARDING_MOVIES } from '../recommendations/onboardingCatalog.ts';

export type AppView = 'landing' | 'register' | 'login' | 'dashboard' | 'profile' | 'activity' | 'friends' | 'watch-together' | 'help';

export interface MovieApiResult extends Partial<Movie> {
  id: number;
  title: string;
  vote_average?: number;
  imdb_rating?: string | number;
  imdbRating?: string | number;
}

export interface PersonSearchResult {
  id: number;
  name: string;
  known_for_department: string;
  profile_path: string | null;
  birthday?: string | null;
  biography?: string;
  place_of_birth?: string | null;
}

export interface MovieTasteMetadata extends MovieTasteSignals {
  title?: string;
  poster_path?: string;
  year?: string;
  release_date: string;
  runtime_minutes: number | null;
}

// Zoveel films tonen we per keer op Aanbevolen (en per klik op "meer laden").
export const TARGET_DISCOVERY_COUNT = 25;
// Voor hoeveel van je best beoordeelde films we TMDB-aanbevelingen ophalen.
export const MAX_RECOMMENDATION_SEEDS = 6;

export const FIVE_PLATFORMS: StreamingPlatform[] = [
  { name: 'Netflix', logo_path: '/pbpMk2JmcoNnQwx5JGpXngfoWtp.jpg', id: 8, mark: 'N', color: '#e50914' },
  { name: 'Prime Video', logo_path: '/gMZdpavHmxFNnLpMHwVxfqeux2g.png', id: 119, mark: 'P', color: '#1769aa' },
  { name: 'Disney+', logo_path: '/5eZ872CghnHFLB1j8grszbrx0dx.png', id: 337, mark: 'D+', color: '#172b73' },
  { name: 'HBO Max', logo_path: '/skypuy7SXuugIQeYg0IglmzoKaS.png', id: 1899, mark: 'H', color: '#5428a8' },
  { name: 'Videoland', logo_path: '/3IdfSLRjSoDoo9lrpvX4oxZmnVi.png', id: 72, mark: 'V', color: '#e30a64' },
];

export const ALL_PLATFORM_NAMES = FIVE_PLATFORMS.map((platform) => platform.name);

export function calculateAge(birthday?: string | null, today = new Date()): number | null {
  if (!birthday) return null;
  const date = new Date(`${birthday}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  let age = today.getFullYear() - date.getFullYear();
  const passed = today.getMonth() > date.getMonth() || (today.getMonth() === date.getMonth() && today.getDate() >= date.getDate());
  if (!passed) age -= 1;
  return age >= 0 ? age : null;
}

export function mapMovieResults(list: MovieApiResult[]): Movie[] {
  return (list || []).map((movie) => {
    const genres = Array.isArray(movie.genres) ? movie.genres : [];
    const imdbRating = movie.imdb_rating ?? movie.imdbRating;
    const hasImdbRating = imdbRating !== undefined && Number.isFinite(Number(imdbRating)) && Number(imdbRating) > 0;

    return {
      ...movie,
      ...(hasImdbRating ? { rating: String(imdbRating), rating_source: 'IMDb' } : {}),
      id: movie.id,
      title: movie.title || 'Onbekende titel',
      overview: movie.overview || '',
      poster_path: movie.poster_path || '',
      backdrop_path: movie.backdrop_path || '',
      release_date: movie.release_date || '',
      runtime: movie.runtime || (movie.runtime_minutes ? `${movie.runtime_minutes}m` : undefined),
      genres,
      providers: Array.isArray(movie.providers) ? movie.providers : [],
      friend_recommendation: undefined,
    };
  });
}

export function matchesDiscoveryFilters(
  movie: Movie,
  selectedPlatforms: string[],
  minimumImdbRating: number,
  releaseYearBefore: number | null,
  maxRuntimeMinutes: number | null,
  isCinema = false
): boolean {
  const year = Number.parseInt(movie.release_date?.slice(0, 4) || '', 10);
  const matchesPlatform = isCinema || selectedPlatforms.length === 0 ||
    Boolean(movie.providers?.some((p) => selectedPlatforms.includes(p.provider_name)));
  const matchesImdb = minimumImdbRating === 0 || (
    movie.rating_source === 'IMDb' && Number.parseFloat(movie.rating || '0') >= minimumImdbRating
  );
  const matchesYear = releaseYearBefore === null || !Number.isFinite(year) || year <= releaseYearBefore;
  const matchesRuntime = maxRuntimeMinutes === null || !movie.runtime_minutes || movie.runtime_minutes <= maxRuntimeMinutes;

  return matchesPlatform && matchesImdb && matchesYear && matchesRuntime;
}

// Bioscoop: alleen de grote films tonen.
// - Nu: geen heruitbrengingen van oude films, en alleen de populairste titels.
// - Binnenkort: alleen wat in de komende maanden uitkomt, en alleen de populairste titels.
const CINEMA_NOW_LIMIT = 24;
const CINEMA_UPCOMING_LIMIT = 20;
const CINEMA_UPCOMING_DAYS = 120;
export function curateCinemaMovies(movies: Movie[], mode: 'now' | 'upcoming', today = new Date()): Movie[] {
  const thisYear = today.getFullYear();
  const horizon = new Date(today.getTime() + CINEMA_UPCOMING_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const fitting = movies.filter((movie) => {
    if (mode === 'now') {
      const year = Number.parseInt(movie.release_date?.slice(0, 4) || '', 10);
      return !Number.isFinite(year) || year >= thisYear - 1;
    }
    const release = movie.nl_release_date || movie.release_date || '';
    return !release || release <= horizon;
  });
  return [...fitting]
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, mode === 'now' ? CINEMA_NOW_LIMIT : CINEMA_UPCOMING_LIMIT);
}

// De films waarop de aanbevelingen gebaseerd worden: eerst je hoogste cijfers (8+), daarna je favorieten.
// Geeft de ids terug als tekst ("1,2,3"), zodat React alleen opnieuw ophaalt als de lijst echt verandert.
export function chooseRecommendationSeedIds(
  movieRatings: readonly MovieRating[], favoriteIds: readonly number[], tasteById: ReadonlyMap<number, MovieTasteSignals>,
  max = MAX_RECOMMENDATION_SEEDS
): string {
  const lowRated = new Set(movieRatings.filter((item) => item.rating < 8).map((item) => item.movie_id));
  const topRated = [...movieRatings].filter((item) => item.rating >= 8).sort((a, b) => b.rating - a.rating).map((item) => item.movie_id);
  const favorites = favoriteIds.filter((id) => !lowRated.has(id));
  // Hoge cijfers en favorieten om de beurt uit verschillende genres, zodat niet alleen je eerste hartjes tellen.
  const ordered = [...new Set([...topRated, ...favorites])].map((id) => tasteById.get(id) ?? { id, genres: [] });
  return pickDiverseSeeds(ordered, max).join(',');
}

// Je twee favoriete genres, op basis van hartjes en cijfers. Genres die in de registratie vaak voorkomen tellen iets minder.
export function computePreferredGenres(
  favoriteMovies: readonly MovieTasteSignals[], ratedMovies: readonly RatedMovieTasteSignals[],
  offeredMovies: readonly MovieTasteSignals[] = ONBOARDING_MOVIES
): string[] {
  const genreWeights = new Map<string, { name: string; weight: number }>();
  const ratedById = new Map(ratedMovies.map((m) => [m.id, m.rating]));
  const favoriteIds = new Set(favoriteMovies.map((m) => m.id));

  const addGenres = (genres: readonly string[], weight: number) => {
    if (weight <= 0) return;
    Array.from(new Set(genres.map((g) => g.trim()).filter(Boolean))).forEach((name) => {
      const key = name.toLocaleLowerCase();
      const cur = genreWeights.get(key);
      const offeredCount = offeredMovies.filter((film) => film.genres.some((genre) => genre.toLocaleLowerCase() === key)).length;
      genreWeights.set(key, { name: cur?.name || name, weight: (cur?.weight || 0) + weight / Math.max(1, genres.length) / Math.sqrt(Math.max(1, offeredCount / 3)) });
    });
  };

  const ratingWeight = (r: number) => Math.max(0, (r - 5.5) / 4.5);
  favoriteMovies.forEach((m) => {
    const r = ratedById.get(m.id);
    addGenres(m.genres, r === undefined ? 1 : ratingWeight(r));
  });
  ratedMovies.forEach((m) => {
    if (!favoriteIds.has(m.id)) addGenres(m.genres, ratingWeight(m.rating));
  });

  return Array.from(genreWeights.values()).sort((a, b) => b.weight - a.weight).map((g) => g.name).slice(0, 2);
}

// Eén regel voor de Gezien-banner, bijvoorbeeld "12 films · gemiddeld cijfer 7,5 · vaakst gekeken: drama".
export function buildWatchedStats(watched: readonly Movie[], ratingsByMovieId: Readonly<Record<number, number>>): string {
  const ratings = watched.map((movie) => ratingsByMovieId[movie.id]).filter((value): value is number => typeof value === 'number');
  const average = ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : null;
  const genreCounts = new Map<string, number>();
  watched.forEach((movie) => (movie.genres || []).forEach((genre) => genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1)));
  const favoriteGenre = [...genreCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return [
    `${watched.length} ${watched.length === 1 ? 'film' : 'films'}`,
    average !== null ? `gemiddeld cijfer ${average.toFixed(1).replace('.', ',')}` : null,
    favoriteGenre ? `vaakst gekeken: ${favoriteGenre.toLocaleLowerCase()}` : null,
  ].filter(Boolean).join(' · ');
}

// Gebruik voor de dienstenknoppen hetzelfde logo als op de filmkaarten.
// TMDB kent Prime Video en HBO soms onder een ander regionaal nummer.
const PROVIDER_IDS_BY_NAME: Record<string, number[]> = {
  'Prime Video': [119, 9],
  'HBO Max': [1899, 384],
};
export function platformsWithProviderLogos(platforms: readonly StreamingPlatform[], movies: readonly Movie[]): StreamingPlatform[] {
  const providerLogos = new Map<number, string>();
  for (const movie of movies) {
    for (const provider of movie.providers || []) {
      if (provider.logo_path?.trim()) providerLogos.set(provider.provider_id, provider.logo_path);
    }
  }
  return platforms.map((platform) => {
    const ids = PROVIDER_IDS_BY_NAME[platform.name] || (typeof platform.id === 'number' ? [platform.id] : []);
    const logo = ids.map((id) => providerLogos.get(id)).find(Boolean);
    return { ...platform, logo_path: logo || platform.logo_path };
  });
}

export type LibrarySort = 'default' | 'rating' | 'match';

export interface LibraryFilterOptions {
  movies: readonly Movie[];
  library: { watchlist: readonly Movie[]; watched: readonly Movie[] };
  libraryView: LibraryView;
  librarySort: LibrarySort;
  cinemaMode: 'now' | 'upcoming';
  searchQuery: string;
  hasSelectedPerson: boolean;
  selectedPlatforms: string[];
  minimumImdbRating: number;
  releaseYearBefore: number | null;
  maxRuntimeMinutes: number | null;
  ratingsByMovieId: Readonly<Record<number, number>>;
  matchPreferences: MatchPreferences;
}

// De films voor de huidige pagina (Aanbevolen, Watchlist, Gezien of Bioscoop), gesorteerd en gefilterd.
export function filterLibraryMovies(options: LibraryFilterOptions): Movie[] {
  const { library, libraryView, librarySort, cinemaMode, ratingsByMovieId, matchPreferences } = options;
  const query = options.searchQuery.trim();
  const watchedIds = new Set(library.watched.map((m) => m.id));
  let catalog = libraryView === 'watchlist' ? [...library.watchlist] : libraryView === 'watched' ? [...library.watched] : [...options.movies];

  if (librarySort === 'rating') {
    const sortRating = (movie: Movie) =>
      (libraryView === 'watched' ? ratingsByMovieId[movie.id] : undefined) ??
      (movie.rating_source === 'IMDb' ? Number(movie.rating) || 0 : 0);
    catalog.sort((a, b) => sortRating(b) - sortRating(a));
  } else if (librarySort === 'match') {
    if (libraryView === 'watchlist' || libraryView === 'watched') {
      catalog = catalog.map((movie) => ({
        ...movie,
        match_percentage: calculateMatchScore({ ...movie, genres: movie.genres || [] }, matchPreferences),
      }));
    }
    catalog.sort((a, b) => (b.match_percentage || 0) - (a.match_percentage || 0));
  } else if (libraryView === 'cinema' && cinemaMode === 'upcoming') {
    // Binnenkort: eerstvolgende premières eerst.
    const releaseOf = (movie: Movie) => movie.nl_release_date || movie.release_date || '9999-12-31';
    catalog.sort((a, b) => releaseOf(a).localeCompare(releaseOf(b)));
  }

  const isCinema = libraryView === 'cinema';
  const isOwnList = libraryView !== 'discover' && !isCinema;
  return catalog.filter((m) => {
    const matchQuery = libraryView === 'discover' || options.hasSelectedPerson || !query || `${m.title} ${m.overview}`.toLowerCase().includes(query.toLowerCase());
    // Bij zoeken alle films tonen; MovieGrid zet wat niet op jouw diensten staat in een aparte groep.
    const isTextSearch = libraryView === 'discover' && Boolean(query) && !options.hasSelectedPerson;
    const matchesFilters = isOwnList || isTextSearch || matchesDiscoveryFilters(m, options.selectedPlatforms, options.minimumImdbRating, options.releaseYearBefore, options.maxRuntimeMinutes, isCinema);
    const isUnwatched = isOwnList || (libraryView === 'discover' && Boolean(query)) || !watchedIds.has(m.id);
    return matchQuery && matchesFilters && isUnwatched;
  });
}

// Kies uit de watchlist een film voor vanavond: het liefst één die op jouw diensten staat,
// willekeurig uit de 3 beste matches, zodat je bij nog een klik iets anders krijgt.
export function pickMovieForTonight(
  watchlist: readonly Movie[], watched: readonly Movie[], selectedPlatforms: string[], matchPreferences: MatchPreferences,
  currentId: number | null, random = Math.random
): Movie | null {
  const watchedIdSet = new Set(watched.map((movie) => movie.id));
  const candidates = watchlist.filter((movie) => !watchedIdSet.has(movie.id));
  const available = selectedPlatforms.length
    ? candidates.filter((movie) => movie.providers?.some((provider) => selectedPlatforms.includes(provider.provider_name)))
    : candidates;
  const pool = available.length ? available : candidates;
  if (!pool.length) return null;
  const ranked = pool
    .map((movie) => ({ movie, score: calculateMatchScore({ ...movie, genres: movie.genres || [] }, matchPreferences) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .filter(({ movie }) => movie.id !== currentId || pool.length === 1);
  return ranked[Math.floor(random() * ranked.length)]?.movie ?? null;
}
