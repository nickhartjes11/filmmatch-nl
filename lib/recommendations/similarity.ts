import type { MovieTasteSignals } from './matchScore';

// Volgorde voor de rij "Meer zoals …": hoeveel lijkt een film op de bronfilm? Dit staat los van je eigen matchscore.

// Een zeldzaam genre (horror, animatie) zegt meer over gelijkenis dan een genre dat bijna overal bij staat.
const GENRE_WEIGHTS: Record<string, number> = {
  avontuur: 0.6, drama: 0.7, familie: 0.7, thriller: 0.8, mysterie: 0.8, historisch: 1.1, fantasie: 1.1,
  romantiek: 1.2, muziek: 1.2, sciencefiction: 1.3, oorlog: 1.4, horror: 1.5, animatie: 1.5,
};
// TMDB en onze eigen lijst gebruiken soms een andere naam voor hetzelfde genre.
const GENRE_ALIASES: Record<string, string> = { fantasy: 'fantasie', 'science fiction': 'sciencefiction', geschiedenis: 'historisch' };
const IGNORED_GENRES = new Set(['tv film', 'televisiefilm']);

const POINTS = { genres: 45, quality: 11, director: 12, castMember: 5, series: 25, order: 14, topThree: 3, actionMismatch: 7 } as const;
const AVERAGE_RATING = 6.5;
// Zonder cijfer weten we niet of een film goed is: dan liever lager in de rij.
const UNRATED_QUALITY = -0.6;
// Vanaf deze plek in de lijst van TMDB telt de volgorde niet meer mee.
const ORDER_RANGE = 60;

type ComparableMovie = Omit<MovieTasteSignals, 'genres'> & { genres?: readonly string[] };

const genreSet = (movie: ComparableMovie) => new Set(
  (movie.genres ?? []).map((genre) => genre.trim().toLowerCase()).map((genre) => GENRE_ALIASES[genre] ?? genre).filter((genre) => !IGNORED_GENRES.has(genre))
);
const genreWeight = (genres: Iterable<string>) => [...genres].reduce((sum, genre) => sum + (GENRE_WEIGHTS[genre] ?? 1), 0);

// "Home Alone 2: Lost in New York" -> "home alone"
const seriesName = (title = '') => title.toLowerCase().split(/:| [-–] /)[0].replace(/\s+(\d+|ii|iii|iv|v)$/, '').trim();

function isSameSeries(source: ComparableMovie, movie: ComparableMovie): boolean {
  if (source.collection_movie_ids?.includes(movie.id) || movie.collection_movie_ids?.includes(source.id)) return true;
  const name = seriesName(source.title);
  return name.length > 3 && name === seriesName(movie.title);
}

// position: plek in de lijst van TMDB (0 = eerste).
export function similarityScore(source: ComparableMovie, movie: ComparableMovie, position: number): number {
  const sourceGenres = genreSet(source);
  const genres = genreSet(movie);
  const shared = [...sourceGenres].filter((genre) => genres.has(genre));
  const allWeight = genreWeight(new Set([...sourceGenres, ...genres]));
  const overlap = allWeight ? genreWeight(shared) / allWeight : 0;

  const rating = Number.parseFloat(String(movie.rating ?? ''));
  const quality = Number.isFinite(rating) ? Math.max(-1, Math.min(1, (rating - AVERAGE_RATING) / 1.5)) : UNRATED_QUALITY;
  const sharedCast = (movie.cast ?? []).filter((name) => source.cast?.includes(name)).length;

  return overlap * POINTS.genres
    + quality * POINTS.quality
    + (source.director && source.director === movie.director ? POINTS.director : 0)
    + Math.min(2, sharedCast) * POINTS.castMember
    + (isSameSeries(source, movie) ? POINTS.series : 0)
    + Math.max(0, 1 - position / ORDER_RANGE) * POINTS.order
    + Math.max(0, 3 - position) * POINTS.topThree
    - (sourceGenres.size > 0 && sourceGenres.has('actie') !== genres.has('actie') ? POINTS.actionMismatch : 0);
}

// Meest gelijkende film eerst. `movies` staat in de volgorde van TMDB.
export function rankBySimilarity<T extends ComparableMovie>(source: ComparableMovie, movies: readonly T[]): T[] {
  return movies
    .map((movie, position) => ({ movie, position, score: similarityScore(source, movie, position) }))
    .sort((a, b) => b.score - a.score || a.position - b.position)
    .map(({ movie }) => movie);
}
