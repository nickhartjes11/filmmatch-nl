'use client';

import LibraryBannerArt from './LibraryBannerArt';

import { useEffect, useMemo, useRef, useState } from 'react';
import HeroSpotlight from './HeroSpotlight';
import FriendsOverview from './FriendsOverview';
import { buildDisagreements } from '../lib/friends/friendInsights';
import { avatarGradient, formatRating, useFriendRatings, useMovieMetadata } from '../lib/friends/useFriendData';
import { MovieCard } from './MovieGrid';
import type { FriendActivityItem, Movie } from './types';
import { calculateMatchScore, type MatchPreferences } from '../lib/recommendations/matchScore';
import { createSupabaseBrowserClient } from '../lib/supabase/client';

export interface FriendProfile {
  id: string;
  display_name: string;
  streaming_services?: string[];
  favorite_movie_ids?: number[];
  preferred_genres?: string[];
  disliked_genres?: string[];
}

interface FriendActivityPageProps {
  currentUserId?: string | null;
  currentUserName?: string;
  myStreamingServices?: string[];
  allMovies: Movie[];
  myWatchedIds?: number[];
  myWatchlistIds: number[];
  activities: FriendActivityItem[];
  friends?: FriendProfile[];
  matchPreferences?: MatchPreferences;
  // Jouw eigen cijfers (film-id -> cijfer), voor smaakmatch en aanraders.
  myRatings?: Record<number, number>;
  onFriendshipChanged?: () => void;
  onWatchTogether?: (friendId: string) => void;
  onToggleWatchlist: (movie: Movie) => void;
  onToggleWatched?: (movie: Movie) => void;
  onSelectPerson?: (name: string, department: 'Acting' | 'Directing') => void;
}

const EMPTY_FRIENDS: FriendProfile[] = [];
const EMPTY_MOVIE_IDS: number[] = [];
const EMPTY_RATINGS: Record<number, number> = {};
const EMPTY_SERVICES: string[] = [];
const AVATAR_COLORS = 'from-sky-500 to-indigo-600';
const requestButton = 'rounded-full border border-sky-200/25 px-3 py-2 text-xs font-bold hover:bg-sky-200/15 disabled:opacity-50';

type FriendRequest = { person_id: string; display_name: string; incoming: boolean };

function FriendRequests({ friends, onChanged }: { friends: FriendProfile[]; onChanged?: () => void }) {
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<FriendProfile[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const requestRevision = useRef(0);

  const loadRequests = async () => {
    const revision = ++requestRevision.current;
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) throw new Error();
      const { data, error } = await supabase.rpc('fm_friend_requests');
      if (error) throw error;
      if (revision === requestRevision.current) setRequests(data ?? []);
    } catch {
      if (revision === requestRevision.current) setError('Verzoeken konden niet worden opgehaald.');
    }
  };

  useEffect(() => {
    void loadRequests();
    const refresh = () => { void loadRequests(); };
    window.addEventListener('focus', refresh);
    return () => {
      requestRevision.current++;
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setStatus('');
    setError('');
    try { await action(); }
    catch { setError('Dit is niet gelukt. Probeer het opnieuw.'); }
    finally { setBusy(false); }
  };

  const search = () => run(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) throw new Error();
    const { data, error } = await supabase.rpc('fm_find_friend', { p_name: query.trim() });
    if (error) throw error;
    setMatches(data ?? []);
  });

  const send = (id: string) => run(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) throw new Error();
    const { data, error } = await supabase.rpc('fm_send_friend_request', { p_recipient: id });
    if (error) throw error;
    setStatus(data === 'friends' ? 'Jullie zijn al vrienden.' : data === 'incoming' ? 'Deze persoon heeft jou al een verzoek gestuurd.' : 'Vriendschapsverzoek verstuurd.');
    await loadRequests();
  });

  const answer = (id: string, accept: boolean) => run(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) throw new Error();
    const { data, error } = await supabase.rpc('fm_answer_friend_request', { p_sender: id, p_accept: accept });
    if (error) throw error;
    if (accept) onChanged?.();
    setStatus(!data ? 'Dit verzoek is niet meer open.' : accept ? 'Vriendschap geaccepteerd.' : 'Verzoek geweigerd.');
    await loadRequests();
  });

  const incoming = requests.filter((request) => request.incoming);
  const outgoing = requests.filter((request) => !request.incoming);
  const hasRequests = incoming.length > 0 || outgoing.length > 0;
  const requestsSection = hasRequests && (
    <section aria-label="Vriendschapsverzoeken" className="space-y-3 rounded-2xl border border-rose-300/40 bg-gradient-to-br from-rose-900/40 to-[#17354f] p-4 sm:p-5">
      {incoming.length > 0 && (
        <>
          <h2 className="text-lg font-bold"><span aria-hidden="true">👋 </span>Vriendschapsverzoeken ({incoming.length})</h2>
          {incoming.map((request) => (
            <div key={request.person_id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold">{request.display_name}</span>
              <div className="flex gap-2">
                <button type="button" disabled={busy} className={requestButton + ' bg-rose-600 hover:bg-rose-500'} onClick={() => void answer(request.person_id, true)}>Accepteren</button>
                <button type="button" disabled={busy} className={requestButton} onClick={() => void answer(request.person_id, false)}>Weigeren</button>
              </div>
            </div>
          ))}
        </>
      )}
      {outgoing.length > 0 && (
        <>
          <h2 className="text-sm font-bold text-sky-100">Verstuurd, wacht op antwoord</h2>
          {outgoing.map((request) => <p key={request.person_id} className="text-sm text-sky-100/85">{request.display_name}</p>)}
        </>
      )}
    </section>
  );

  return (
    <div className={hasRequests ? 'grid gap-4 lg:grid-cols-2' : ''}>
      <section className="space-y-3 rounded-2xl border border-sky-200/20 bg-[#17354f] p-4 sm:p-5">
        <div>
          <h2 className="text-lg font-bold"><span aria-hidden="true">🔎 </span>Vriend toevoegen</h2>
          <p className="text-xs text-sky-100/75">Zoek je vriend op de gebruikersnaam waarmee hij of zij zich heeft aangemeld.</p>
        </div>
        <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void search(); }}>
          <input type="search" aria-label="Gebruikersnaam" placeholder="Zoek op gebruikersnaam" value={query} maxLength={100} disabled={busy} onChange={(event) => { setQuery(event.target.value); setMatches(null); }} className="min-w-36 flex-1 rounded-lg border border-sky-200/25 bg-[#10283e] px-3 py-2 text-sm" />
          <button type="submit" className={requestButton} disabled={busy || query.trim().length < 3}>Zoeken</button>
        </form>
        {matches?.length === 0 && <p role="status" className="text-sm text-sky-100/80">Geen gebruikers gevonden.</p>}
        {matches?.map((person) => {
          const request = requests.find((item) => item.person_id === person.id);
          return (
            <div key={person.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{person.display_name}</span>
              {friends.some((friend) => friend.id === person.id) ? <span>Al vrienden</span> :
                request ? <span>{request.incoming ? 'Verzoek ontvangen' : 'In afwachting'}</span> :
                <button type="button" className={requestButton + ' bg-rose-600 hover:bg-rose-500'} disabled={busy} onClick={() => void send(person.id)}>Verzoek sturen</button>}
            </div>
          );
        })}
        {status && <p role="status" className="text-sm text-sky-100">{status}</p>}
        {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      </section>
      {requestsSection}
    </div>
  );
}

// "Hier zijn jullie het oneens over": films waar jouw cijfer en dat van een vriend ver uit elkaar liggen.
interface FriendDisagreementsProps {
  friends: Array<{ id: string; display_name: string }>;
  myRatings: Record<number, number>;
  allMovies: Movie[];
  // Alleen deze vriend tonen (filter op Vriendenactiviteit).
  activeFriendId?: string;
  onOpen: (item: FriendActivityItem, movie: Movie | null) => void;
}

const POSTER_BASE = 'https://image.tmdb.org/t/p/w185';

function FriendDisagreements({ friends, myRatings, allMovies, activeFriendId, onOpen }: FriendDisagreementsProps) {
  const friendIds = useMemo(() => friends.map((friend) => friend.id), [friends]);
  const { rows } = useFriendRatings(friendIds);
  const disagreements = useMemo(() => {
    const filtered = activeFriendId ? rows.filter((row) => row.user_id === activeFriendId) : rows;
    return buildDisagreements(filtered, myRatings, 6);
  }, [rows, myRatings, activeFriendId]);
  const getMovie = useMovieMetadata(disagreements.map((item) => item.movieId), allMovies);

  if (!disagreements.length) return null;
  const nameOf = (id: string) => friends.find((friend) => friend.id === id)?.display_name.trim() || 'Vriend';

  return (
    <section aria-labelledby="oneens-titel" className="space-y-3 rounded-2xl border border-amber-300/25 bg-gradient-to-br from-[#3a2a1c]/60 to-[#17354f] p-4 sm:p-5">
      <div>
        <h2 id="oneens-titel" className="text-lg font-bold tracking-tight text-white">
          Hier zijn jullie het oneens over <span aria-hidden="true">🤔</span>
        </h2>
        <p className="text-xs text-sky-100/75">Leuk om eens over te praten. Of om samen opnieuw te kijken.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {disagreements.map((item) => {
          const movie = getMovie(item.movieId) ?? null;
          const name = nameOf(item.friendId);
          const title = movie?.title || 'Film';
          const activity: FriendActivityItem = {
            id: -item.movieId,
            friendId: item.friendId,
            name,
            initial: name.charAt(0).toUpperCase(),
            avatarGradient: avatarGradient(item.friendId),
            recentFilm: title,
            movieId: item.movieId,
            poster_path: movie?.poster_path || '',
            rating: item.theirs,
            minutesAgo: 0,
          };
          return (
            <li key={`${item.friendId}-${item.movieId}`}>
              <button
                type="button"
                onClick={() => onOpen(activity, movie)}
                className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-[#10283e]/70 p-2.5 text-left transition hover:bg-[#1d4262] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
              >
                {movie?.poster_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`${POSTER_BASE}/${movie.poster_path.replace(/^\/+/, "")}`} alt="" loading="lazy" className="h-20 w-14 shrink-0 rounded-md object-cover" />
                ) : (
                  <span aria-hidden="true" className="flex h-20 w-14 shrink-0 items-center justify-center rounded-md bg-sky-900/60 text-xl">🎬</span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-white">{title}</span>
                  <span className="mt-2 flex items-center gap-3 text-sm">
                    <span><span className="block text-[11px] text-sky-100/70">Jij</span><strong className="text-lg text-white">{formatRating(item.mine)}</strong></span>
                    <span aria-hidden="true" className="text-amber-300">⚡</span>
                    <span className="min-w-0"><span className="block truncate text-[11px] text-sky-100/70">{name}</span><strong className="text-lg text-white">{formatRating(item.theirs)}</strong></span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function getFriendKey(item: FriendActivityItem) {
  return String(item.friendId ?? item.name);
}

function normalizeFriendName(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('nl');
}

function formatElapsedTime(minutesAgo: number) {
  if (minutesAgo < 1) return 'Zojuist';
  if (minutesAgo < 60) return `${minutesAgo} min geleden`;
  if (minutesAgo < 24 * 60) return `${Math.floor(minutesAgo / 60)} uur geleden`;
  const days = Math.floor(minutesAgo / (24 * 60));
  return days === 1 ? 'Gisteren' : `${days} dagen geleden`;
}

export default function FriendActivityPage({
  currentUserId,
  currentUserName,
  myStreamingServices = EMPTY_SERVICES,
  myRatings = EMPTY_RATINGS,
  onFriendshipChanged,
  onWatchTogether,
  allMovies,
  myWatchlistIds,
  myWatchedIds = EMPTY_MOVIE_IDS,
  activities,
  friends = EMPTY_FRIENDS,
  matchPreferences,
  onToggleWatchlist,
  onToggleWatched,
  onSelectPerson,
}: FriendActivityPageProps) {
  const [view, setView] = useState<'friends' | 'activity'>('friends');
  const [selectedFriendFilter, setSelectedFriendFilter] = useState<string>('all');
  const [friendPickerOpen, setFriendPickerOpen] = useState(false);
  const [friendQuery, setFriendQuery] = useState('');
  const friendPickerButtonRef = useRef<HTMLButtonElement>(null);
  const [sortOrder, setSortOrder] = useState<'recent' | 'rating'>('recent');
  // Alleen films tonen die je zelf nog niet gezien of beoordeeld hebt.
  const [onlyUnseen, setOnlyUnseen] = useState(false);
  const [spotlightActivity, setSpotlightActivity] = useState<FriendActivityItem | null>(null);
  // Film die vanuit het vriendenoverzicht is geopend (met volledige gegevens).
  const [spotlightMovieOverride, setSpotlightMovieOverride] = useState<Movie | null>(null);
  const closeSpotlight = () => {
    setSpotlightActivity(null);
    setSpotlightMovieOverride(null);
  };
  const scrollToTop = () => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [activityMovieMetadata, setActivityMovieMetadata] = useState<Record<number, Movie>>({});
  const requestedMetadataIds = useRef(new Set<number>());
  const moviesById = useMemo(() => new Map(allMovies.map((movie) => [movie.id, movie])), [allMovies]);

  const friendList = useMemo(() => {
    const avatars = new Map<string, FriendActivityItem>();
    activities.forEach((item) => {
      const id = getFriendKey(item);
      if (!avatars.has(id)) avatars.set(id, item);
    });
    const people = new Map(friends.map(({ id, display_name }) => [id, display_name]));
    avatars.forEach((item, id) => {
      if (!people.has(id)) people.set(id, item.name);
    });
    return Array.from(people, ([id, displayName]) => {
      const item = avatars.get(id);
      const name = displayName.trim() || 'Vriend';
      return { id, name, initial: item?.initial || name.charAt(0).toUpperCase(), colors: item?.avatarGradient || AVATAR_COLORS };
    }).sort((a, b) => a.name.localeCompare(b.name, 'nl'));
  }, [activities, friends]);
  const activeFriend = friendList.find((friend) => friend.id === selectedFriendFilter);
  const activeFriendId = activeFriend?.id;
  const searchName = normalizeFriendName(friendQuery);
  const visibleFriends = friendPickerOpen ? friendList.filter((friend) => normalizeFriendName(friend.name).includes(searchName)) : [];

  const selectFriend = (id: string) => {
    setSelectedFriendFilter(id);
    if (id !== 'all' && spotlightActivity && getFriendKey(spotlightActivity) !== id) setSpotlightActivity(null);
    setFriendPickerOpen(false);
    friendPickerButtonRef.current?.focus();
  };

  const displayedActivities = useMemo(() => {
    const seen = new Set(myWatchedIds);
    const list = (activeFriendId ? activities.filter((item) => getFriendKey(item) === activeFriendId) : [...activities])
      .filter((item) => !onlyUnseen || (!seen.has(item.movieId) && myRatings[item.movieId] === undefined));
    if (sortOrder === 'rating') {
      list.sort((a, b) => (b.rating || 0) - (a.rating || 0) || a.minutesAgo - b.minutesAgo);
    } else {
      list.sort((a, b) => a.minutesAgo - b.minutesAgo);
    }
    return list;
  }, [activities, activeFriendId, sortOrder, onlyUnseen, myWatchedIds, myRatings]);

  // Bij "Recent": groeperen in Deze week / Vorige week / Eerder.
  const activityGroups = useMemo(() => {
    if (sortOrder !== 'recent') return [{ title: '', items: displayedActivities }];
    const week = 7 * 24 * 60;
    return [
      { title: 'Deze week', items: displayedActivities.filter((item) => item.minutesAgo < week) },
      { title: 'Vorige week', items: displayedActivities.filter((item) => item.minutesAgo >= week && item.minutesAgo < 2 * week) },
      { title: 'Eerder', items: displayedActivities.filter((item) => item.minutesAgo >= 2 * week) },
    ].filter((group) => group.items.length > 0);
  }, [displayedActivities, sortOrder]);

  useEffect(() => {
    const idsToLoad = Array.from(new Set(activities.map((item) => item.movieId))).filter(
      (movieId) => {
        const existingMovie = moviesById.get(movieId);
        return !requestedMetadataIds.current.has(movieId) &&
          (!existingMovie?.providers?.length || !existingMovie.rating_source || !existingMovie.backdrop_path ||
            !existingMovie.director || !existingMovie.cast?.length);
      }
    );

    if (idsToLoad.length === 0) return;
    idsToLoad.forEach((movieId) => requestedMetadataIds.current.add(movieId));

    const loadActivityMovieMetadata = async () => {
      for (let index = 0; index < idsToLoad.length; index += 25) {
        const batch = idsToLoad.slice(index, index + 25);
        try {
          const response = await fetch(`/api/movies?metadataIds=${batch.join(',')}`);
          if (!response.ok) throw new Error('Fout bij laden metadata');
          const data = await response.json();
          const fetchedMovies: Movie[] = Array.isArray(data.movies) ? data.movies : [];

          setActivityMovieMetadata((current) => {
            const next = { ...current };
            fetchedMovies.forEach((movie) => {
              next[movie.id] = movie;
            });
            return next;
          });

        } catch {
          // Keep the activity visible with the film data already available.
        }
      }
    };

    void loadActivityMovieMetadata();
  }, [activities, moviesById]);

  const handleSelectMovieForSpotlight = (activity: FriendActivityItem) => {
    setSpotlightActivity(activity);
    setSpotlightMovieOverride(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'smooth' });
    }

  };

  const resolveMovie = (item: FriendActivityItem): Movie => {
    const fromLibrary = moviesById.get(item.movieId);
    const metadata = activityMovieMetadata[item.movieId];
    const runtimeMinutes = metadata?.runtime_minutes ?? fromLibrary?.runtime_minutes;
    const scoreSource = metadata?.rating_source === 'IMDb' && metadata.rating ? metadata : fromLibrary;
    const movie: Movie = {
      ...fromLibrary,
      ...metadata,
      id: item.movieId,
      title: metadata?.title || fromLibrary?.title || item.recentFilm,
      overview: metadata?.overview || fromLibrary?.overview || '',
      release_date: metadata?.release_date || fromLibrary?.release_date || '',
      poster_path: metadata?.poster_path || fromLibrary?.poster_path || item.poster_path,
      backdrop_path: metadata?.backdrop_path || fromLibrary?.backdrop_path,
      runtime_minutes: runtimeMinutes,
      runtime: runtimeMinutes ? String(runtimeMinutes) : metadata?.runtime || fromLibrary?.runtime,
      genres: metadata?.genres?.length ? metadata.genres : fromLibrary?.genres,
      director: metadata?.director || fromLibrary?.director,
      cast: metadata?.cast?.length ? metadata.cast : fromLibrary?.cast,
      rating: scoreSource?.rating,
      rating_source: scoreSource?.rating_source,
      providers: metadata?.providers ?? fromLibrary?.providers ?? [],
    };
    if (matchPreferences && (metadata || fromLibrary)) {
      movie.match_percentage = calculateMatchScore({ ...movie, genres: movie.genres || [] }, matchPreferences);
    }
    return movie;
  };
  const spotlightMovie = spotlightActivity ? (spotlightMovieOverride ?? resolveMovie(spotlightActivity)) : null;

  return (
    <div className="space-y-4 pb-6 text-sky-50">
      {currentUserId && (
        <nav aria-label="Mijn vrienden" className="flex gap-5 border-b border-sky-200/20">
          {(['friends', 'activity'] as const).map((item) => (
            <button key={item} type="button" aria-pressed={view === item} onClick={() => { setView(item); closeSpotlight(); }} className="border-b-2 border-transparent px-1 pb-2.5 text-sm font-bold text-sky-100/80 hover:text-white aria-pressed:border-rose-500 aria-pressed:text-white">
              {item === 'friends' ? 'Mijn vrienden' : 'Vriendenactiviteit'}
            </button>
          ))}
        </nav>
      )}
      {!currentUserId && !spotlightMovie && (
        <header className="relative isolate flex min-h-24 flex-col justify-center overflow-hidden rounded-2xl border border-sky-200/20 bg-[#10283e] px-5 py-4 sm:min-h-28 sm:px-8">
          <LibraryBannerArt src="/friends-cinema.png" />
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Vriendenactiviteit</h1>
          <p className="mt-1 text-sm text-sky-100">Wat je vrienden onlangs keken en welk cijfer ze gaven.</p>
        </header>
      )}
      {currentUserId && view === 'friends' ? (
        <FriendsOverview
          currentUserName={currentUserName || 'mij'}
          friends={friends}
          myRatings={myRatings}
          myStreamingServices={myStreamingServices}
          onWatchTogether={onWatchTogether}
          onShowFriendActivity={(friendId) => {
            setSelectedFriendFilter(friendId);
            setOnlyUnseen(false);
            setView('activity');
            closeSpotlight();
            scrollToTop();
          }}
          addFriendPanel={<FriendRequests key={currentUserId} friends={friends} onChanged={onFriendshipChanged} />}
        />
      ) : (
        <>
      <section aria-labelledby="mijn-vrienden-titel" className="relative flex flex-wrap items-center gap-x-4 gap-y-1">
        <h1 id="mijn-vrienden-titel" className="sr-only">Vriendenactiviteit</h1>

        {friendList.length > 0 && (
          <div
            className="min-w-0 sm:relative"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setFriendPickerOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || !friendPickerOpen) return;
              event.stopPropagation();
              setFriendPickerOpen(false);
              friendPickerButtonRef.current?.focus();
            }}
          >
            <button
              ref={friendPickerButtonRef}
              type="button"
              aria-expanded={friendPickerOpen}
              aria-controls={friendPickerOpen ? 'mijn-vrienden-filter' : undefined}
              onClick={() => {
                setFriendQuery('');
                setFriendPickerOpen(!friendPickerOpen);
              }}
              className={'flex max-w-48 items-center gap-2 rounded-full border border-sky-200/25 px-3 py-2 text-xs font-bold transition hover:bg-sky-200/15 ' + (activeFriend ? 'bg-sky-200/15' : '')}
            >
              <span className="truncate">{activeFriend?.name ?? 'Alle vrienden'}</span>
              <span aria-hidden="true" className="text-sky-200">⌄</span>
            </button>
            {friendPickerOpen && (
              <div id="mijn-vrienden-filter" role="group" aria-label="Filter op vriend" className="absolute inset-x-0 top-full z-30 mt-2 rounded-xl border border-sky-200/25 bg-[#17354f] p-2 shadow-xl shadow-black/30 sm:inset-x-auto sm:left-0 sm:w-64">
                <label>
                  <span className="sr-only">Zoek een vriend</span>
                  <input
                    type="search"
                    autoFocus
                    value={friendQuery}
                    onChange={(event) => setFriendQuery(event.target.value)}
                    placeholder="Zoek een vriend…"
                    className="w-full rounded-lg border border-sky-200/25 bg-[#10283e] px-3 py-2 text-base placeholder:text-sky-100/55 focus-visible:outline-2 focus-visible:outline-sky-300 sm:text-sm"
                  />
                </label>
                <button type="button" aria-pressed={!activeFriend} onClick={() => selectFriend('all')} className="mt-1 w-full rounded-lg px-2.5 py-2 text-left text-xs font-bold hover:bg-sky-200/10 aria-pressed:bg-sky-200/15">
                  Alle vrienden
                </button>
                {visibleFriends.length ? (
                  <ul className="max-h-56 space-y-0.5 overflow-y-auto overscroll-contain">
                    {visibleFriends.map((friend) => (
                      <li key={friend.id}>
                        <button
                          type="button"
                          aria-pressed={friend.id === activeFriendId}
                          onClick={() => selectFriend(friend.id)}
                          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-bold hover:bg-sky-200/10 aria-pressed:bg-sky-200/15"
                        >
                          <span aria-hidden="true" className={'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr text-[10px] font-black text-white ' + friend.colors}>{friend.initial}</span>
                          <span className="truncate">{friend.name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : <p role="status" className="px-2.5 py-2 text-xs text-sky-100/75">Geen vrienden gevonden.</p>}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setOnlyUnseen((current) => !current)}
          aria-pressed={onlyUnseen}
          className={'rounded-full border px-3 py-2 text-xs font-bold transition ' + (onlyUnseen ? 'border-emerald-300/50 bg-emerald-400/15 text-emerald-100' : 'border-sky-200/25 hover:bg-sky-200/15')}
        >
          {onlyUnseen && <span aria-hidden="true">✓ </span>}Nog niet gezien
        </button>

        {displayedActivities.length > 1 && (
          <div role="group" aria-label="Sorteer activiteiten" className="flex flex-wrap gap-0.5 rounded-full sm:ml-auto border border-sky-200/20 bg-[#15354f] p-0.5">
            {([
              ['recent', 'Recent'],
              ['rating', 'Hoogste cijfer'],
            ] as const).map(([order, label]) => (
              <button key={order} type="button" onClick={() => setSortOrder(order)} aria-pressed={sortOrder === order} className="rounded-full px-3 py-1.5 text-xs font-semibold text-sky-100 transition hover:bg-sky-200/10 aria-pressed:bg-sky-200/20 aria-pressed:text-white">
                {label}
              </button>
            ))}
          </div>
        )}
      </section>



      {spotlightMovie && spotlightActivity && (
        <HeroSpotlight
          movie={spotlightMovie}
          friendActivity={spotlightActivity}
          watchlistIds={myWatchlistIds}
          watchedIds={myWatchedIds}
          onToggleWatchlist={onToggleWatchlist}
          onToggleWatched={onToggleWatched || (() => {})}
          onSelectPerson={onSelectPerson}
          onSelectMovie={closeSpotlight}
        />
      )}

      <section aria-label="Beoordelingen van vrienden">
        {displayedActivities.length === 0 ? (
          <p role="status" className="rounded-xl border border-sky-200/20 bg-[#21445e] px-4 py-3 text-sm text-sky-100/90">
            {onlyUnseen
              ? 'Je hebt alles al gezien wat ' + (activeFriend ? activeFriend.name : 'je vrienden') + ' onlangs beoordeelden.'
              : activeFriend
                ? activeFriend.name + ' heeft nog geen beoordelingen in dit overzicht.'
                : 'Zodra je vrienden films beoordelen, zie je die hier.'}
          </p>
        ) : (
          <div className="space-y-6">
            {activityGroups.map((group) => (
              <div key={group.title || 'alles'} className="space-y-3">
                {group.title && (
                  <h2 className="flex items-baseline gap-2.5 text-lg font-bold tracking-tight text-white">
                    {group.title}
                    <span className="text-xs font-normal text-slate-400">{group.items.length} {group.items.length === 1 ? 'film' : 'films'}</span>
                  </h2>
                )}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:gap-4">
                  {group.items.map((item) => {
                    const movie = resolveMovie(item);
                    return (
                      <div key={item.id} className="min-w-0">
                        <MovieCard
                          movie={movie}
                          variant="friend"
                          friendRating={item.rating > 0 ? { name: item.name, rating: item.rating } : null}
                          ratings={myRatings}
                          watchlistIds={myWatchlistIds}
                          watchedIds={myWatchedIds}
                          onSelectMovie={() => handleSelectMovieForSpotlight(item)}
                          onToggleWatchlist={onToggleWatchlist}
                          onToggleWatched={onToggleWatched}
                          showMatchScore={typeof movie.match_percentage === 'number'}
                        />
                        <p className="mt-1.5 px-0.5 text-[11px] text-sky-100/70">{formatElapsedTime(item.minutesAgo)}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {currentUserId && friends.length > 0 && (
        <FriendDisagreements
          friends={friends}
          myRatings={myRatings}
          allMovies={allMovies}
          activeFriendId={activeFriendId}
          onOpen={(item, movie) => {
            setSpotlightActivity(item);
            setSpotlightMovieOverride(movie);
            scrollToTop();
          }}
        />
      )}
        </>
      )}
    </div>
  );
}
 