// De vrijdagtip: één film voor vanavond, op een dienst die je zelf hebt.
// Losse functies zonder database, zodat ze te testen zijn. Het versturen staat in app/api/cron/friday-tip.
import type { Movie } from '../../components/types.ts';
import { chooseRecommendationSeedIds, matchesDiscoveryFilters } from '../filmmatch/catalog.ts';
import { isFeatureFilm } from '../featureFilms.ts';
import { calculateMatchScore, type MatchPreferences, type MovieTasteSignals } from '../recommendations/matchScore.ts';
import { ONBOARDING_MOVIES, toOnboardingMovie } from '../recommendations/onboardingCatalog.ts';

// Alleen een echt goede match is een melding waard, en alleen dan noemen we het percentage.
export const MIN_TIP_MATCH = 75;

export interface TipProfile {
  id: string;
  streaming_services: string[] | null;
  favorite_movie_ids: Array<number | string> | null;
  disliked_movie_ids: Array<number | string> | null;
  disliked_genres: string[] | null;
  favorite_directors: string[] | null;
  favorite_cast: string[] | null;
  taste_movie_metadata: unknown;
  release_year_before: number | null;
  max_runtime_minutes: number | null;
}

export interface TipLists {
  ratings: Array<{ movie_id: number; rating: number }>;
  watchlist: Movie[];
  watched: Movie[];
}

export interface FridayTip {
  movie: Movie;
  service: string;
  match: number;
  fromWatchlist: boolean;
}

const numbers = (ids: Array<number | string> | null) => [...new Set((ids ?? []).map(Number))];

// Alle films die iets over iemands smaak zeggen; hiervan zijn actuele gegevens nodig.
export function tasteMovieIds(profile: TipProfile, lists: TipLists): number[] {
  return [...new Set([
    ...numbers(profile.favorite_movie_ids), ...numbers(profile.disliked_movie_ids), ...lists.ratings.map((item) => item.movie_id),
    ...lists.watched.map((movie) => movie.id), ...lists.watchlist.map((movie) => movie.id),
  ])];
}

// Dezelfde smaak als op de site (matchPreferences in app/page.tsx), zodat de melding hetzelfde percentage noemt.
export function buildTipTaste(
  profile: TipProfile, lists: TipLists, films: ReadonlyMap<number, Movie>
): { preferences: MatchPreferences; seedIds: number[] } {
  const stored = profile.taste_movie_metadata && typeof profile.taste_movie_metadata === 'object' ? Object.values(profile.taste_movie_metadata) : [];
  const fresh = tasteMovieIds(profile, lists).map((id) => films.get(id));
  const known = [...stored, ...fresh].map(toOnboardingMovie).filter((movie) => movie !== null);
  const tasteById = new Map<number, MovieTasteSignals>(
    [...ONBOARDING_MOVIES, ...lists.watchlist, ...lists.watched, ...known].map((movie) => [movie.id, { ...movie, genres: movie.genres || [] }])
  );
  const signals = (id: number): MovieTasteSignals => tasteById.get(id) ?? { id, genres: [] };
  const favorites = numbers(profile.favorite_movie_ids);
  const seeds = chooseRecommendationSeedIds(lists.ratings, favorites, tasteById);
  return {
    seedIds: seeds ? seeds.split(',').map(Number) : [],
    preferences: {
      favoriteMovies: favorites.map(signals),
      ratedMovies: lists.ratings.map((item) => ({ ...signals(item.movie_id), rating: item.rating })),
      dislikedMovies: numbers(profile.disliked_movie_ids).filter((id) => !favorites.includes(id)).map(signals),
      watchlistMovies: lists.watchlist.map((movie) => signals(movie.id)),
      offeredMovies: ONBOARDING_MOVIES,
      dislikedGenres: profile.disliked_genres ?? [],
      favoriteDirectors: profile.favorite_directors ?? [],
      favoriteCast: profile.favorite_cast ?? [],
    },
  };
}

// Eerst een film van je watchlist die je vanavond kunt kijken, anders de beste match die je nog niet kent.
// `recentlyTipped`: films die je kortgeleden al als vrijdagtip kreeg.
export function pickFridayTip({ profile, lists, films, candidates, preferences, recentlyTipped }: {
  profile: TipProfile;
  lists: TipLists;
  films: ReadonlyMap<number, Movie>;
  candidates: readonly Movie[];
  preferences: MatchPreferences;
  recentlyTipped: ReadonlySet<number>;
}): FridayTip | null {
  const services = profile.streaming_services ?? [];
  const favorites = numbers(profile.favorite_movie_ids);
  const seen = new Set([...lists.watched.map((movie) => movie.id), ...lists.ratings.map((item) => item.movie_id)]);
  const best = (movies: readonly Movie[], fromWatchlist: boolean) => movies
    .flatMap((movie): FridayTip[] => {
      const service = movie.providers?.find((provider) => services.includes(provider.provider_name))?.provider_name;
      if (!service || seen.has(movie.id) || recentlyTipped.has(movie.id)) return [];
      return [{ movie, service, fromWatchlist, match: calculateMatchScore({ ...movie, genres: movie.genres || [] }, preferences) }];
    })
    .sort((a, b) => b.match - a.match)[0] ?? null;

  // Alleen films waarvan we de diensten van vandaag kennen: een oude lijst kan niet meer kloppen.
  const wanted = best(lists.watchlist.flatMap((movie) => films.get(movie.id) ?? []), true);
  if (wanted) return wanted;

  const known = new Set([...favorites, ...numbers(profile.disliked_movie_ids), ...lists.watchlist.map((movie) => movie.id)]);
  const match = best(candidates.filter((movie) => !known.has(movie.id) && isFeatureFilm(movie)
    && matchesDiscoveryFilters(movie, services, 0, profile.release_year_before, profile.max_runtime_minutes)), false);
  return match && match.match >= MIN_TIP_MATCH ? match : null;
}

export function fridayTipMessage({ movie, service, match, fromWatchlist }: FridayTip) {
  const percentage = match >= MIN_TIP_MATCH ? ` ${match}% match.` : '';
  return {
    title: `🍿 Voor vanavond: ${movie.title}`,
    body: `${fromWatchlist ? 'Van je watchlist, nu te zien' : 'Te zien'} op ${service}.${percentage}`,
    url: `/?open=film&film=${movie.id}`,
    tag: 'friday-tip',
  };
}
