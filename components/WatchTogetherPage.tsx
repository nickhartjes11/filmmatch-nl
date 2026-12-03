'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import LibraryBannerArt from './LibraryBannerArt';
import { MovieCard } from './MovieGrid';
import StreamingLogo from './StreamingLogo';
import type { Movie, StreamingPlatform } from './types';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import { calculateMatchScore, getMatchColorBand, type MatchPreferences } from '../lib/recommendations/matchScore';
import FilmAvatar from './FilmAvatar';
import { formatFilmLanguage } from './filmRuntime';

interface PersonProfile {
  id: string;
  streaming_services?: string[];
  favorite_movie_ids?: number[];
  disliked_movie_ids?: number[];
  disliked_genres?: string[];
  favorite_directors?: string[];
  favorite_cast?: string[];
}

interface WatchTogetherPageProps {
  initialFriendId?: string;
  currentUserId: string | null;
  currentUserName: string;
  myAvatarId?: string | null;
  myWatchlist: Movie[];
  myStreamingServices: string[];
  // Jouw volledige smaakprofiel (dezelfde als bij Aanbevolen).
  myMatchPreferences?: MatchPreferences;
  friends: Array<{ id: string; display_name: string }>;
  platforms: StreamingPlatform[];
  onSelectMovieSpotlight: (id: number) => void;
  onToggleWatchlist: (movie: Movie) => void;
}

type GroupMovie = Movie & { personScores?: Array<{ id: string; score: number }>; watchlistCount?: number };

// Jij plus maximaal 3 vrienden.
const MAX_FRIENDS = 3;
// Zoveel recente cijfers per vriend gebruiken we om de smaak te bepalen.
const RATINGS_PER_FRIEND = 60;
const control = 'rounded-full border border-sky-200/25 bg-[#15354f] px-3 py-2 text-xs font-bold text-white focus-visible:outline-2 focus-visible:outline-sky-300';
const button = 'rounded-full border border-sky-200/25 px-4 py-2 text-sm font-bold text-white transition hover:bg-sky-200/15 disabled:opacity-45';
const posterGrid = 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:gap-4';
const NO_WATCHED_IDS: number[] = [];
const matchColors = {
  strong: 'border-emerald-300/40 bg-emerald-950 text-emerald-100',
  medium: 'border-amber-300/40 bg-amber-950 text-amber-100',
  low: 'border-rose-300/40 bg-rose-950 text-rose-100',
};

// Standard theatrical runtimes for the curated monthly tips, used only
// when the movie metadata does not include a usable runtime.
const MONTHLY_RUNTIME_MINUTES: Record<number, number> = {
  671: 152,
  299534: 181,
  438631: 155,
  693134: 167,
  771: 103,
};

function formatFilmRuntime(runtime: unknown, movieId: number): string | null {
  let minutes: number | undefined;
  if (typeof runtime === 'number' && Number.isFinite(runtime) && runtime > 0) {
    minutes = runtime;
  } else if (typeof runtime === 'string') {
    const value = runtime.trim();
    const plain = value.match(/^(\d+)\s*(?:m|min|mins|minuten|minutes)?$/i);
    const hours = value.match(/^(\d+)\s*(?:h|u|uur)\s*(?:(\d+)\s*(?:m|min|minuten)?)?$/i);
    if (plain) minutes = Number(plain[1]);
    else if (hours) minutes = Number(hours[1]) * 60 + Number(hours[2] || 0);
  }
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) {
    minutes = MONTHLY_RUNTIME_MINUTES[movieId];
  }
  return minutes ? `${Math.round(minutes)} min` : null;
}

async function fetchMovies(url: string, signal: AbortSignal): Promise<Movie[]> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Films ophalen mislukt');
  const data = await response.json();
  return Array.isArray(data.movies) ? data.movies : [];
}

async function fetchMetadata(ids: number[], signal: AbortSignal) {
  const batches = [];
  for (let offset = 0; offset < ids.length; offset += 25) {
    batches.push(fetchMovies('/api/movies?metadataIds=' + ids.slice(offset, offset + 25).join(','), signal).catch(() => [] as Movie[]));
  }
  return new Map((await Promise.all(batches)).flat().map((movie) => [movie.id, movie]));
}

function taste(movie: Movie) {
  return { ...movie, genres: movie.genres || [] };
}

// Groepsscore: wie de film het minst leuk vindt telt het zwaarst, zodat niemand zich verveelt.
function groupScore(scores: number[]): number | undefined {
  if (!scores.length) return undefined;
  if (scores.length === 1) return scores[0];
  const lowest = Math.min(...scores);
  const average = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  return Math.round(lowest * 0.6 + average * 0.4);
}

// Smaakprofiel van een vriend: onboarding-antwoorden plus de cijfers die hij of zij gaf.
function preferences(
  profile: PersonProfile | undefined, metadata: Map<number, Movie>, ratings: Array<{ movie_id: number; rating: number }> = []
): MatchPreferences | null {
  if (!profile) return null;
  const moviesFor = (ids: number[] = []) => ids.flatMap((id) => {
    const movie = metadata.get(Number(id));
    return movie ? [taste(movie)] : [];
  });
  const favoriteMovies = moviesFor(profile.favorite_movie_ids);
  const dislikedMovies = moviesFor(profile.disliked_movie_ids);
  const ratedMovies = ratings.flatMap((row) => {
    const movie = metadata.get(row.movie_id);
    return movie ? [{ ...taste(movie), rating: row.rating }] : [];
  });
  if (!favoriteMovies.length && !dislikedMovies.length && !ratedMovies.length && !profile.disliked_genres?.length &&
      !profile.favorite_directors?.length && !profile.favorite_cast?.length) return null;
  return {
    favoriteMovies,
    dislikedMovies,
    ratedMovies,
    dislikedGenres: profile.disliked_genres,
    favoriteDirectors: profile.favorite_directors,
    favoriteCast: profile.favorite_cast,
  };
}

function imageUrl(path: string | undefined, size: 'original' | 'w500') {
  return path?.startsWith('/') ? 'https://image.tmdb.org/t/p/' + size + path : path;
}

export default function WatchTogetherPage({
  initialFriendId = '', currentUserId, currentUserName, myAvatarId, myWatchlist, myStreamingServices, myMatchPreferences, friends, platforms,
  onSelectMovieSpotlight, onToggleWatchlist,
}: WatchTogetherPageProps) {
  const [memberIds, setMemberIds] = useState<string[]>(initialFriendId ? [initialFriendId] : []);
  const members = memberIds.flatMap((id) => {
    const friend = friends.find((item) => item.id === id);
    return friend ? [{ id: friend.id, name: friend.display_name.trim() || 'Vriend' }] : [];
  });
  const memberKey = members.map((member) => member.id).sort().join(',');
  const firstNames = new Map(members.map((member) => [member.id, member.name.split(/\s+/)[0]]));
  const groupLabel = members.length === 1 ? 'jullie allebei' : 'jullie allemaal';

  const [maxRuntime, setMaxRuntime] = useState('');
  const [genre, setGenre] = useState('');
  const [page, setPage] = useState(1);
  const [collection, setCollection] = useState<'all' | 'shared' | 'top'>('all');
  const [selectedMovie, setSelectedMovie] = useState<GroupMovie | null>(null);
  const [pickedForUs, setPickedForUs] = useState(false);
  const [filmDetails, setFilmDetails] = useState<Movie | null>(null);
  const spotlightRef = useRef<HTMLElement>(null);
  const filmTriggerRef = useRef<HTMLButtonElement | null>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const trailerTriggerRef = useRef<HTMLButtonElement>(null);
  const trailerCloseRef = useRef<HTMLButtonElement>(null);
  const [trailer, setTrailer] = useState<{ movieId: number; key?: string; failed?: boolean } | null>(null);
  const cinemaTrailerKey = trailer?.movieId === selectedMovie?.id ? trailer?.key : undefined;
  const trailerLoading = !!trailer && trailer.movieId === selectedMovie?.id && !trailer.key && !trailer.failed;
  const [session, setSession] = useState<{
    group: string;
    // Film-id -> op hoeveel watchlists hij staat (jij meegerekend). Null als dat niet lukte.
    shared: Map<number, number> | null;
    profiles: PersonProfile[];
    ratings: Record<string, Array<{ movie_id: number; rating: number }>>;
    metadata: Map<number, Movie>;
  } | null>(null);
  const [results, setResults] = useState<{ query: string; movies: Movie[] | null } | null>(null);
  const [unseenCheck, setUnseenCheck] = useState<{ key: string; allowedIds: Set<number> | null; permissionDenied?: boolean } | null>(null);
  const [checkAttempt, setCheckAttempt] = useState(0);
  const [friendAvatars, setFriendAvatars] = useState<Record<string, string>>({});
  const friendIdKey = friends.map((friend) => friend.id).sort().join(',');

  // Filmavatars van je vrienden (apart, zodat alles blijft werken zonder de kolom avatar_id).
  useEffect(() => {
    if (!friendIdKey) return;
    let active = true;
    void (async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      const { data: rows, error } = await supabase.from('profiles').select('id, avatar_id').in('id', friendIdKey.split(','));
      if (!active || error) return;
      const list: Array<{ id: string; avatar_id: string | null }> = rows ?? [];
      setFriendAvatars(Object.fromEntries(list.flatMap((row) => row.avatar_id ? [[row.id, row.avatar_id]] : [])));
    })().catch(() => {});
    return () => { active = false; };
  }, [friendIdKey]);
  const group = currentUserId && memberKey ? currentUserId + ':' + memberKey : '';
  const data = session?.group === group ? session : null;

  const changeMembers = (next: string[]) => {
    setMemberIds(next);
    setPage(1);
    setCollection('all');
    setResults(null);
    setUnseenCheck(null);
    setSelectedMovie(null);
    setPickedForUs(false);
    setTrailer(null);
  };

  useEffect(() => {
    if (!group || !currentUserId) return;
    const controller = new AbortController();
    const friendIds = memberKey.split(',');
    const load = async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) throw new Error('Supabase ontbreekt');
      const people = [currentUserId, ...friendIds];
      const [overlaps, profileRows, ratingRows] = await Promise.all([
        Promise.all(friendIds.map((id) => supabase.rpc('watch_together_overlap', { p_friend_id: id }))),
        supabase.from('profiles').select('id, streaming_services, favorite_movie_ids, disliked_genres, favorite_directors, favorite_cast').in('id', people),
        supabase.from('movie_ratings').select('user_id, movie_id, rating').in('user_id', friendIds).order('created_at', { ascending: false }).limit(2000),
      ]);
      if (controller.signal.aborted) return;
      let shared: Map<number, number> | null = new Map();
      for (const overlap of overlaps) {
        if (overlap.error) { shared = null; break; }
        for (const item of (overlap.data || []) as Array<{ movie_id: number }>) {
          const id = Number(item.movie_id);
          shared.set(id, (shared.get(id) ?? 1) + 1);
        }
      }
      const ratings: Record<string, Array<{ movie_id: number; rating: number }>> = {};
      for (const row of (ratingRows.data || []) as Array<{ user_id: string; movie_id: number | string; rating: number | string }>) {
        const list = (ratings[row.user_id] ??= []);
        if (list.length < RATINGS_PER_FRIEND) list.push({ movie_id: Number(row.movie_id), rating: Number(row.rating) });
      }
      const profiles: PersonProfile[] = profileRows.data || [];
      setSession({ group, shared, profiles, ratings, metadata: new Map() });
      // Read optional onboarding fields separately so older profiles still work.
      const extra = await supabase.from('profiles').select('id, disliked_movie_ids').in('id', people);
      if (controller.signal.aborted) return;
      const extraRows: Array<{ id: string; disliked_movie_ids?: number[] | null }> = extra.data || [];
      const dislikes = new Map<string, number[] | undefined>(extraRows.map((item) => [item.id, item.disliked_movie_ids ?? undefined]));
      const withDislikes = profiles.map((item) => ({ ...item, disliked_movie_ids: dislikes.get(item.id) }));
      const ids = new Set<number>([
        ...(shared?.keys() ?? []),
        ...withDislikes.flatMap((item) => [...(item.favorite_movie_ids || []), ...(item.disliked_movie_ids || [])]).map(Number),
        ...Object.values(ratings).flat().map((row) => row.movie_id),
      ]);
      const metadata = await fetchMetadata([...ids], controller.signal).catch(() => new Map<number, Movie>());
      if (!controller.signal.aborted) setSession({ group, shared, profiles: withDislikes, ratings, metadata });
    };
    void load().catch(() => {
      if (!controller.signal.aborted) setSession({ group, shared: null, profiles: [], ratings: {}, metadata: new Map() });
    });
    return () => controller.abort();
  }, [group, currentUserId, memberKey]);

  // Wie welke streamingdienst heeft: films mogen op de dienst van iedereen in de groep staan.
  const myProfile = data?.profiles.find((item) => item.id === currentUserId);
  const serviceOwners = new Map<string, string[]>();
  const addOwner = (service: string, owner: string) => {
    const key = service.trim().toLowerCase();
    serviceOwners.set(key, [...(serviceOwners.get(key) ?? []), owner]);
  };
  (myProfile?.streaming_services ?? myStreamingServices).forEach((service) => addOwner(service, 'me'));
  members.forEach((member) => {
    data?.profiles.find((item) => item.id === member.id)?.streaming_services?.forEach((service) => addOwner(service, member.id));
  });
  const serviceNames = platforms.map((platform) => platform.name).filter((name) => serviceOwners.has(name.toLowerCase()));
  const providerQuery = [...new Set(serviceNames)].sort().join(',');
  const query = data && providerQuery ? group + '|' + providerQuery + '|' + genre + '|' + page : '';
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ providers: providerQuery });
    if (genre) params.set('genre', genre);
    void Promise.all([page, page + 1].map((number) => {
      params.set('page', String(number));
      return fetchMovies('/api/movies?' + params.toString(), controller.signal);
    })).then((pages) => {
      if (!controller.signal.aborted) setResults({ query, movies: pages.flat() });
    }).catch(() => {
      if (!controller.signal.aborted) setResults({ query, movies: null });
    });
    return () => controller.abort();
  }, [query, providerQuery, genre, page]);

  // "Op Netflix (via Daphne)" als alleen een vriend die dienst heeft.
  const watchVia = (movie: Movie): string | null => {
    const owners = (movie.providers || []).flatMap((provider) => serviceOwners.get(provider.provider_name.toLowerCase()) ?? []);
    if (!owners.length || owners.includes('me')) return null;
    const provider = movie.providers?.find((item) => serviceOwners.has(item.provider_name.toLowerCase()));
    return provider ? `Op ${provider.provider_name} van ${firstNames.get(owners[0]) ?? 'je vriend'}` : null;
  };

  const availableProviders = new Set(serviceNames);
  const options = results?.query === query ? results : null;
  const candidateById = new Map(myWatchlist.map((movie) => [movie.id, movie]));
  for (const movie of options?.movies || []) candidateById.set(movie.id, movie);
  for (const id of data?.shared?.keys() || []) {
    const movie = data?.metadata.get(id);
    if (movie) candidateById.set(id, movie);
  }

  const eligibleMovies: Movie[] = [];
  for (const source of candidateById.values()) {
    const providers = (source.providers || []).filter((provider) => availableProviders.has(provider.provider_name));
    if (!providers.length || (genre && !source.genres?.includes(genre))) continue;
    const runtime = formatFilmRuntime(source.runtime_minutes ?? source.runtime, source.id);
    if (maxRuntime && (!runtime || Number.parseInt(runtime, 10) > Number(maxRuntime))) continue;
    eligibleMovies.push({ ...source, providers, runtime: runtime ?? undefined });
  }

  // Alleen films die niemand in de groep al gezien heeft.
  const candidateIds = eligibleMovies.map((movie) => movie.id).sort((a, b) => a - b).join(',');
  const checkKey = options && candidateIds ? query + '|' + candidateIds + '|' + checkAttempt : '';
  const currentCheck = unseenCheck?.key === checkKey ? unseenCheck : null;

  useEffect(() => {
    if (!checkKey || !memberKey) return;
    let active = true;
    const check = async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) throw new Error('Supabase ontbreekt');
      const ids = candidateIds.split(',').map(Number);
      const friendIds = memberKey.split(',');
      const perFriend = await Promise.all(friendIds.map((friendId) => {
        const requests = [];
        for (let offset = 0; offset < ids.length; offset += 100) {
          requests.push(supabase.rpc('watch_together_unseen', { p_friend_id: friendId, p_movie_ids: ids.slice(offset, offset + 100) }));
        }
        return Promise.all(requests);
      }));
      if (!active) return;
      const unseenPerFriend: Array<Set<number>> = [];
      for (const batches of perFriend) {
        const failed = batches.find(({ error, data: rows }) => error || !Array.isArray(rows));
        if (failed) {
          setUnseenCheck({ key: checkKey, allowedIds: null, permissionDenied: failed.error?.code === '42501' });
          return;
        }
        const unseen = new Set<number>();
        for (const { data: rows } of batches) {
          for (const item of (rows || []) as Array<{ movie_id: number }>) unseen.add(Number(item.movie_id));
        }
        unseenPerFriend.push(unseen);
      }
      const [first = new Set<number>(), ...rest] = unseenPerFriend;
      const allowedIds = new Set([...first].filter((id) => rest.every((set) => set.has(id))));
      setUnseenCheck({ key: checkKey, allowedIds });
    };
    void check().catch(() => {
      if (active) setUnseenCheck({ key: checkKey, allowedIds: null });
    });
    return () => { active = false; };
  }, [candidateIds, checkKey, memberKey]);

  const metadata = data?.metadata ?? new Map<number, Movie>();
  const tastes: Array<{ id: string; prefs: MatchPreferences | null }> = [
    { id: 'me', prefs: myMatchPreferences ?? preferences(myProfile, metadata) },
    ...members.map((member) => ({
      id: member.id,
      prefs: preferences(data?.profiles.find((item) => item.id === member.id), metadata, data?.ratings[member.id]),
    })),
  ];
  const sharedMovies: GroupMovie[] = [];
  const suggestions: GroupMovie[] = [];
  for (const source of eligibleMovies) {
    if (!currentCheck?.allowedIds?.has(source.id)) continue;
    const signals = taste(source);
    const personScores = tastes.flatMap(({ id, prefs }) => prefs ? [{ id, score: calculateMatchScore(signals, prefs) }] : []);
    const watchlistCount = data?.shared?.get(source.id);
    const movie: GroupMovie = {
      ...source,
      match_percentage: groupScore(personScores.map((item) => item.score)),
      personScores: personScores.length > 1 ? personScores : undefined,
      watchlistCount,
    };
    if (watchlistCount && myWatchlist.some((item) => item.id === movie.id)) sharedMovies.push(movie);
    else suggestions.push(movie);
  }
  const byScore = (a: GroupMovie, b: GroupMovie) => (b.match_percentage ?? 0) - (a.match_percentage ?? 0);
  sharedMovies.sort((a, b) => (b.watchlistCount ?? 0) - (a.watchlistCount ?? 0) || byScore(a, b));
  suggestions.sort(byScore);
  const shortlist = [...sharedMovies, ...suggestions].sort(byScore).slice(0, 3);

  const openFilm = (movie: GroupMovie, picked = false) => {
    const trigger = document.activeElement;
    if (!picked) filmTriggerRef.current = trigger instanceof HTMLButtonElement ? trigger : null;
    setPickedForUs(picked);
    if (selectedMovie?.id === movie.id) {
      spotlightRef.current?.focus({ preventScroll: true });
      spotlightRef.current?.scrollIntoView({ block: 'start' });
      return;
    }
    setTrailer(null);
    setFilmDetails(null);
    setSelectedMovie(movie);
  };

  // Kies er één voor ons: willekeurig uit de best passende films (watchlistfilms tellen dubbel).
  const pickForUs = () => {
    const pool = [...sharedMovies.slice(0, 5), ...sharedMovies.slice(0, 5), ...suggestions.slice(0, 8)]
      .filter((movie) => movie.id !== selectedMovie?.id);
    if (!pool.length) return;
    openFilm(pool[Math.floor(Math.random() * pool.length)], true);
  };

  const closeFilm = () => {
    setTrailer(null);
    setSelectedMovie(null);
    setPickedForUs(false);
    const trigger = filmTriggerRef.current;
    if (trigger?.isConnected) trigger.focus();
    else resultsHeadingRef.current?.focus();
  };

  const activeMovie = selectedMovie && currentCheck?.allowedIds?.has(selectedMovie.id) ? selectedMovie : null;
  const activeMovieId = activeMovie?.id;
  const details = filmDetails?.id === activeMovieId ? filmDetails : null;

  useEffect(() => {
    if (!activeMovieId) return;
    const spotlight = spotlightRef.current;
    spotlight?.focus({ preventScroll: true });
    spotlight?.scrollIntoView({ block: 'start' });
    const controller = new AbortController();
    void fetchMetadata([activeMovieId], controller.signal).then((movies) => {
      const movie = movies.get(activeMovieId);
      if (movie && !controller.signal.aborted) setFilmDetails(movie);
    }).catch(() => {});
    return () => controller.abort();
  }, [activeMovieId]);

  const closeTrailer = () => {
    setTrailer(null);
    trailerTriggerRef.current?.focus();
  };

  useEffect(() => {
    if (!cinemaTrailerKey || !activeMovieId) return;
    trailerCloseRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTrailer(null);
        trailerTriggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [cinemaTrailerKey, activeMovieId]);

  const openCinemaTrailer = async (movieId: number) => {
    const request = { movieId };
    setTrailer(request);
    try {
      const response = await fetch('/api/movies?trailerMovieId=' + movieId);
      const result = response.ok ? await response.json() : {};
      setTrailer((current) => current === request ? { movieId, key: result.youtubeKey, failed: !result.youtubeKey } : current);
    } catch {
      setTrailer((current) => current === request ? { movieId, failed: true } : current);
    }
  };

  const nameOf = (id: string) => id === 'me' ? 'Jij' : firstNames.get(id) ?? 'Vriend';
  const personScoreLine = (movie: GroupMovie, large = false) => movie.personScores && (
    <p className={`flex flex-wrap gap-x-2 gap-y-0.5 ${large ? 'text-sm' : 'mt-1.5 px-0.5 text-[11px]'} font-semibold`}>
      {movie.personScores.map(({ id, score }) => (
        <span key={id} className={score < 55 ? 'text-rose-300' : score >= 75 ? 'text-emerald-300' : 'text-sky-100/85'}>
          {nameOf(id)} {score}%
        </span>
      ))}
    </p>
  );

  const watchlistIds = myWatchlist.map((movie) => movie.id);
  const visibleMovies = collection === 'top' ? shortlist : collection === 'shared' ? sharedMovies : [...sharedMovies, ...suggestions.slice(0, 18)];
  const canPick = sharedMovies.length + suggestions.length > 0;
  const availableFriends = friends.filter((friend) => !memberIds.includes(friend.id));
  const backdrop = imageUrl(details?.backdrop_path || activeMovie?.backdrop_path, 'original');
  const poster = imageUrl(details?.poster_path || activeMovie?.poster_path, 'w500');
  const runtime = activeMovie && formatFilmRuntime(details?.runtime_minutes ?? details?.runtime ?? activeMovie.runtime_minutes ?? activeMovie.runtime, activeMovie.id);
  const credits = details?.cast?.length ? details.cast : activeMovie?.cast;
  const director = details?.director || activeMovie?.director;
  const overview = details?.overview || activeMovie?.overview;
  const rating = (details?.rating_source === 'IMDb' ? details.rating : null) ??
    (activeMovie?.rating_source === 'IMDb' ? activeMovie.rating : null);
  const activeVia = activeMovie ? watchVia(activeMovie) : null;

  return (
    <div className="space-y-4 pb-8 text-sky-50">
      {/* Kop: met wie kijk je? */}
      <section aria-labelledby="samen-kijken-titel" className="relative isolate overflow-hidden rounded-2xl border border-sky-200/20 bg-[#10283e] px-5 py-6 sm:px-8 sm:py-8">
        <LibraryBannerArt src="/samen-kijken-banner.png" />
        <h1 id="samen-kijken-titel" className="text-2xl font-black tracking-tight sm:text-4xl">Samen kijken</h1>
        <p className="mt-1 text-sm text-sky-100/90">
          {!friends.length
            ? 'Voeg een vriend toe via Mijn vrienden om samen films te vinden.'
            : members.length
              ? `Films die ${groupLabel} nog niet zagen en leuk vinden, op jullie diensten.`
              : 'Kies met wie je kijkt. Je kunt met maximaal 3 vrienden tegelijk kijken.'}
        </p>
        {friends.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-2 rounded-full border border-white/15 bg-white/10 py-1 pl-1 pr-3 text-sm font-bold backdrop-blur-md">
              <FilmAvatar avatarId={myAvatarId} name={currentUserName} seed={currentUserId || undefined} className="h-8 w-8 text-sm" /> Jij
            </span>
            {members.map((member) => (
              <span key={member.id} className="flex items-center gap-2 rounded-full border border-white/15 bg-white/10 py-1 pl-1 pr-1.5 text-sm font-bold backdrop-blur-md">
                <span aria-hidden="true" className="-ml-0.5 text-sky-200/70">+</span>
                <FilmAvatar avatarId={friendAvatars[member.id]} name={member.name} seed={member.id} className="h-8 w-8 text-sm" />
                <span className="max-w-32 truncate">{member.name}</span>
                <button
                  type="button"
                  aria-label={`${member.name} verwijderen`}
                  onClick={() => changeMembers(memberIds.filter((id) => id !== member.id))}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-sky-100 transition hover:bg-white/15"
                >
                  ×
                </button>
              </span>
            ))}
            {members.length < MAX_FRIENDS && availableFriends.length > 0 && (
              <select
                aria-label={members.length ? 'Voeg nog iemand toe' : 'Kies een vriend'}
                value=""
                onChange={(event) => { if (event.target.value) changeMembers([...memberIds, event.target.value]); }}
                className={`rounded-full px-4 py-2.5 text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-sky-300 ${members.length ? 'border border-dashed border-sky-200/40 bg-[#15354f]/80' : 'bg-rose-500 hover:bg-rose-400'}`}
              >
                <option value="">{members.length ? '+ Voeg iemand toe' : '+ Kies een vriend'}</option>
                {availableFriends.map((friend) => <option key={friend.id} value={friend.id}>{friend.display_name}</option>)}
              </select>
            )}
            {members.length > 0 && (
              <button
                type="button"
                onClick={pickForUs}
                disabled={!canPick}
                className="rounded-full bg-rose-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-950/30 transition hover:bg-rose-400 disabled:opacity-45 sm:ml-auto"
              >
                <span aria-hidden="true">🎲 </span>Kies er één voor ons
              </button>
            )}
          </div>
        )}
      </section>

      {members.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Filmselectie" className="flex flex-wrap items-center gap-0.5 rounded-full border border-sky-200/20 bg-[#15354f] p-0.5">
            {([
              ['all', 'Voor jullie'],
              ['shared', 'Op jullie watchlists' + (sharedMovies.length ? ' · ' + sharedMovies.length : '')],
              ['top', 'Top 3'],
            ] as const).map(([view, label]) => (
              <button key={view} type="button" aria-pressed={collection === view} onClick={() => setCollection(view)} className="rounded-full px-3 py-1.5 text-xs font-semibold text-sky-100 transition hover:bg-sky-200/10 aria-pressed:bg-sky-200/20 aria-pressed:text-white">{label}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <select aria-label="Maximale speelduur" value={maxRuntime} onChange={(event) => setMaxRuntime(event.target.value)} className={control}>
              <option value="">Elke speelduur</option><option value="90">Max. 90 min</option><option value="120">Max. 120 min</option><option value="150">Max. 150 min</option>
            </select>
            <select aria-label="Genre" value={genre} onChange={(event) => { setGenre(event.target.value); setPage(1); }} className={control}>
              <option value="">Alle genres</option>
              {['Actie', 'Animatie', 'Avontuur', 'Drama', 'Familie', 'Horror', 'Komedie', 'Misdaad', 'Sciencefiction', 'Thriller'].map((name) => <option key={name}>{name}</option>)}
            </select>
            {collection !== 'shared' && <button type="button" onClick={() => setPage((value) => value + 2)} disabled={!query || !options} className="rounded-full border border-sky-200/25 px-3 py-2 text-xs font-bold text-white transition hover:bg-sky-200/15 disabled:opacity-45">Andere films ↻</button>}
          </div>
        </div>
      )}

      {activeMovie && (
        <section ref={spotlightRef} tabIndex={-1} aria-labelledby="samen-kijken-film-titel" className="relative isolate scroll-mt-24 overflow-hidden rounded-2xl border border-sky-200/25 bg-[#21445e] p-4 focus:outline-none sm:p-5">
          {backdrop && (
            <>
              <Image src={backdrop} alt="" fill unoptimized sizes="100vw" className="-z-20 object-cover object-center sm:object-right" />
              <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#173750] via-[#173750]/95 to-[#173750]/55 lg:to-[#173750]/15" />
            </>
          )}
          <div className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-start gap-x-3 gap-y-3 sm:grid-cols-[minmax(7rem,8rem)_minmax(0,42rem)] sm:gap-x-4">
            <div className="relative row-span-1 aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/20 bg-[#10283e] sm:row-span-2">
              {poster && <Image src={poster} alt="" fill unoptimized sizes="(min-width: 640px) 128px, 76px" className="object-cover" />}
            </div>
            <div className="min-w-0 space-y-2">
              {pickedForUs && <p className="text-xs font-bold uppercase tracking-wider text-rose-200"><span aria-hidden="true">🎲 </span>Gekozen voor jullie</p>}
              <h2 id="samen-kijken-film-titel" className="text-2xl font-black leading-tight tracking-tight sm:text-3xl">{activeMovie.title}</h2>
              <p className="text-xs font-medium text-sky-100/90 sm:text-sm">
                {[activeMovie.release_date?.slice(0, 4), (details?.genres?.length ? details.genres : activeMovie.genres)?.slice(0, 2).join(', '), runtime, formatFilmLanguage(details?.original_language ?? activeMovie.original_language)].filter(Boolean).join(' · ')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {activeMovie.match_percentage !== undefined && <span className={'rounded-full border px-2.5 py-1 text-xs font-bold ' + matchColors[getMatchColorBand(activeMovie.match_percentage)]}>{activeMovie.match_percentage}% groepsmatch</span>}
                {rating && <span className="rounded-lg bg-[#10283e] px-2 py-1 text-xs font-bold"><span className="rounded bg-[#f5c518] px-1 text-slate-950">IMDb</span> {rating}</span>}
                {activeMovie.providers?.map((provider) => (
                  <StreamingLogo key={provider.provider_id} name={provider.provider_name} logoPath={provider.logo_path} className="h-6 w-6 rounded" />
                ))}
                {activeVia && <span className="text-xs font-semibold text-sky-100/85">{activeVia}</span>}
              </div>
              {personScoreLine(activeMovie, true)}
            </div>
            <div className="col-span-2 space-y-3 sm:col-span-1 sm:col-start-2">
              {overview && <p className="text-sm leading-relaxed text-sky-50">{overview}</p>}
              {(director || credits?.length) && <p className="text-xs leading-relaxed text-sky-100/90">
                {director && <span className="mr-3"><strong>Regie</strong> {director}</span>}
                {!!credits?.length && <span><strong>Cast</strong> {credits.slice(0, 5).join(', ')}</span>}
              </p>}
              <div className="flex flex-wrap items-center gap-2">
                <button ref={trailerTriggerRef} type="button" onClick={() => openCinemaTrailer(activeMovie.id)} disabled={trailerLoading} className="rounded-full bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-45">{trailerLoading ? 'Trailer laden…' : '▶ Bekijk trailer'}</button>
                {pickedForUs && <button type="button" onClick={pickForUs} className={button}>🎲 Nog een keer</button>}
                <button type="button" onClick={() => onToggleWatchlist(activeMovie)} className={button}>{myWatchlist.some((movie) => movie.id === activeMovie.id) ? '✓ In watchlist' : '+ Watchlist'}</button>
                <button type="button" onClick={() => onSelectMovieSpotlight(activeMovie.id)} className="px-2 py-2 text-sm font-semibold text-sky-100 hover:underline">Open in FilmMatch</button>
                <button type="button" onClick={closeFilm} className="px-2 py-2 text-sm font-semibold text-sky-100 hover:underline">Terug naar films</button>
              </div>
              {trailer?.movieId === activeMovie.id && trailer.failed && <p role="status" className="text-sm text-rose-200">Er is geen trailer beschikbaar.</p>}
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="samen-kijken-resultaten" className="min-w-0 space-y-3">
        <h2 ref={resultsHeadingRef} tabIndex={-1} id="samen-kijken-resultaten" className="sr-only">Films voor jullie</h2>
        {members.length > 0 && (
          <>
            {visibleMovies.length > 0 && (
              <div className={posterGrid}>
                {visibleMovies.map((movie) => {
                  const via = watchVia(movie);
                  return (
                    <div key={movie.id} className="min-w-0">
                      <MovieCard
                        movie={movie}
                        watchlistIds={watchlistIds}
                        watchedIds={NO_WATCHED_IDS}
                        onSelectMovie={() => openFilm(movie)}
                        onToggleWatchlist={onToggleWatchlist}
                        showMatchScore={typeof movie.match_percentage === 'number'}
                      />
                      {personScoreLine(movie)}
                      {(movie.watchlistCount || via) && (
                        <p className="mt-0.5 px-0.5 text-[11px] text-sky-100/75">
                          {[
                            movie.watchlistCount ? `Op ${movie.watchlistCount} van ${members.length + 1} watchlists` : null,
                            via,
                          ].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {checkKey && !currentCheck ? (
              <p role="status" className="text-sm text-sky-100/85">Controleren welke films {groupLabel} nog niet gezien hebben…</p>
            ) : currentCheck?.allowedIds === null ? (
              <div className="flex flex-wrap items-center gap-2 text-sm text-sky-100/85">
                <p role="status">{currentCheck.permissionDenied ? 'Dit werkt alleen als jullie elkaars vrienden zijn.' : 'We konden niet controleren welke films jullie al hebben gezien.'}</p>
                {!currentCheck.permissionDenied && <button type="button" onClick={() => setCheckAttempt((value) => value + 1)} className={button}>Opnieuw proberen</button>}
              </div>
            ) : (!visibleMovies.length || (collection !== 'shared' && options?.movies === null)) && (
              <p role="status" className="text-sm text-sky-100/85">
                {collection === 'shared'
                  ? !data ? 'Jullie watchlists worden vergeleken…' : !data.shared ? 'De watchlists konden niet worden vergeleken.' : data.shared.size ? 'Geen films van jullie watchlists passen bij deze diensten of filters.' : 'Er staan nog geen films op jouw watchlist én die van een vriend.'
                  : !data ? 'Filmtips laden…' : !query ? 'Er staan nog geen streamingdiensten in jullie profielen.' : !options ? 'Filmtips laden…' : options.movies === null ? 'Nieuwe filmtips konden niet worden opgehaald.' : `Geen films gevonden die passen en die ${groupLabel} nog niet zagen.`}
              </p>
            )}
          </>
        )}
      </section>

      {/* APARTE GROTE BIOSCOOP TRAILER OVERLAY (THEATER MODUS) */}
      {activeMovie && cinemaTrailerKey && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filmtrailer"
          onClick={closeTrailer}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95 backdrop-blur-xl p-4 sm:p-8 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl rounded-3xl overflow-hidden border border-white/20 bg-black shadow-2xl space-y-2"
          >
            <div className="flex items-center justify-between px-4 pt-3 pb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                Trailer Bioscoopmodus 🍿
              </span>
              <button
                type="button"
                ref={trailerCloseRef}
                aria-label="Sluit trailer"
                onClick={closeTrailer}
                className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition"
              >
                ✕
              </button>
            </div>
            <div className="relative aspect-video w-full bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${cinemaTrailerKey}?autoplay=1`}
                title="Bioscoop Trailer"
                allow="autoplay; encrypted-media; fullscreen"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
 