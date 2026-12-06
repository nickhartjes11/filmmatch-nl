// Ophalen van films en vriendenactiviteit voor het dashboard (vanuit de browser).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { FriendActivityItem, Movie } from '../../components/types';
import { curateCinemaMovies, mapMovieResults } from './catalog';

export interface CatalogRequest {
  cinemaMode: 'now' | 'upcoming' | null; // null = geen bioscoop
  providers: string;
  query: string;
  personId?: number;
  genre: string;
}

// Films voor Aanbevolen, zoeken, een acteur/regisseur of de bioscoop.
export async function fetchCatalogMovies(request: CatalogRequest, signal: AbortSignal): Promise<{ movies: Movie[]; didYouMean: string | null }> {
  const { cinemaMode, providers, query, personId, genre } = request;
  // Bioscoop: 3 pagina's van TMDB, zodat je (bijna) alles ziet wat er draait.
  const pages = cinemaMode ? [1, 2, 3] : query || personId ? [1] : [1, 2];
  const results = await Promise.all(pages.map(async (page) => {
    const params = new URLSearchParams({ page: String(page) });
    if (cinemaMode) {
      params.set(cinemaMode === 'upcoming' ? 'upcoming' : 'nowPlaying', 'true');
    } else {
      params.set('providers', providers);
      if (personId) params.set('personId', String(personId));
      else if (query) params.set('query', query);
      else if (genre) params.set('genre', genre);
    }
    const res = await fetch(`/api/movies?${params.toString()}`, { signal });
    return res.ok ? res.json() : null;
  }));

  const suggestion = results.find((data) => data?.didYouMean)?.didYouMean;
  const movies: Movie[] = [];
  const seen = new Set<number>();
  results.forEach((data) => {
    if (!data) return;
    mapMovieResults(data.movies || []).forEach((movie) => {
      if (seen.has(movie.id)) return;
      seen.add(movie.id);
      movies.push(movie);
    });
  });
  return {
    movies: cinemaMode ? curateCinemaMovies(movies, cinemaMode) : movies,
    didYouMean: query && typeof suggestion === 'string' ? suggestion : null,
  };
}

// TMDB-aanbevelingen voor de films die de gebruiker het best vond, en welke favoriet elke film aanraadde.
export async function fetchSeedRecommendations(
  seedIds: readonly number[], providers: string, signal: AbortSignal
): Promise<{ movies: Movie[]; recommendedBy: Map<number, number[]> }> {
  const results = await Promise.all(seedIds.map(async (seedId) => {
    try {
      const params = new URLSearchParams({ similarTo: String(seedId), providers, page: '1' });
      const response = await fetch(`/api/movies?${params.toString()}`, { signal });
      if (!response.ok) return { seedId, movies: [] as Movie[] };
      const data = await response.json();
      return { seedId, movies: mapMovieResults(Array.isArray(data.movies) ? data.movies : []) };
    } catch {
      return { seedId, movies: [] as Movie[] };
    }
  }));
  const moviesById = new Map<number, Movie>();
  const recommendedBy = new Map<number, number[]>();
  results.forEach(({ seedId, movies }) => {
    movies.forEach((movie) => {
      moviesById.set(movie.id, movie);
      recommendedBy.set(movie.id, [...(recommendedBy.get(movie.id) ?? []), seedId]);
    });
  });
  return { movies: [...moviesById.values()], recommendedBy };
}

// Titel en poster voor een lijst films. De API geeft maximaal 25 films per keer terug.
async function fetchMovieTitles(movieIds: readonly number[]): Promise<Record<number, { title: string; poster_path: string }>> {
  let movieMap: Record<number, { title: string; poster_path: string }> = {};
  for (let offset = 0; offset < movieIds.length; offset += 25) {
    const res = await fetch(`/api/movies?metadataIds=${movieIds.slice(offset, offset + 25).join(',')}`);
    if (!res.ok) continue;
    const d = await res.json();
    if (Array.isArray(d.movies)) {
      movieMap = { ...movieMap, ...Object.fromEntries(d.movies.map((m: Movie) => [m.id, { title: m.title, poster_path: m.poster_path || '' }])) };
    }
  }
  return movieMap;
}

// De 60 nieuwste cijfers van je vrienden, met titel en poster.
export async function fetchFriendsActivity(
  supabase: SupabaseClient, friends: ReadonlyArray<{ id: string; display_name: string }>
): Promise<FriendActivityItem[]> {
  if (friends.length === 0) return [];
  const { data: ratings } = await supabase
    .from('movie_ratings')
    .select('user_id, movie_id, rating, created_at')
    .in('user_id', friends.map((friend) => friend.id))
    .order('created_at', { ascending: false })
    .limit(60);
  const rows: Array<{ user_id: string; movie_id: number; rating: number | string; created_at: string | null }> = ratings ?? [];
  const names = new Map(friends.map((friend) => [friend.id, friend.display_name || 'Vriend']));
  const movieMap = await fetchMovieTitles(Array.from(new Set(rows.map((row) => row.movie_id))));

  return rows.map((item, index) => {
    const friendName = names.get(item.user_id) || 'Vriend';
    const movieInfo = movieMap[item.movie_id];
    const createdDate = item.created_at ? new Date(item.created_at) : new Date();
    return {
      id: index + 1,
      friendId: item.user_id,
      name: friendName,
      initial: friendName.slice(0, 1).toUpperCase(),
      avatarGradient: 'from-rose-500 to-amber-500',
      recentFilm: movieInfo?.title || 'Onbekende film',
      movieId: item.movie_id,
      poster_path: movieInfo?.poster_path || '',
      rating: Number(item.rating),
      minutesAgo: Math.max(1, Math.round((Date.now() - createdDate.getTime()) / 60000)),
    };
  });
}
