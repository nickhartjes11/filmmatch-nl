'use client';

import LibraryBannerArt from './LibraryBannerArt';

import { useEffect, useMemo, useRef, useState } from 'react';
import HeroSpotlight from './HeroSpotlight';
import FilmAvatar from './FilmAvatar';
import { buildDisagreements, buildFriendInsights } from '../lib/friends/friendInsights';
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
const AVATAR_COLORS = 'from-sky-500 to-indigo-600';
const requestButton = 'rounded-full border border-sky-200/25 px-3 py-2 text-xs font-bold hover:bg-sky-200/15 disabled:opacity-50';

type FriendRequest = { person_id: string; display_name: string; incoming: boolean };

// Stuur de ander een pushmelding. Mislukt dit, dan merkt niemand er iets van.
function notifyFriend(event: 'request' | 'accepted', otherId: string) {
  void fetch('/api/push/friend', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event, otherId }) }).catch(() => {});
}

const SITE_URL = 'https://www.filmmatch.nl';
const STEPS = [
  { emoji: '✉️', title: 'Nodig je vrienden uit', text: 'Stuur een uitnodiging of zoek iemand op gebruikersnaam.', colors: 'from-rose-500/30 to-amber-400/20' },
  { emoji: '🎯', title: 'Ontdek jullie smaakmatch', text: 'Hoe meer films jullie allebei beoordelen, hoe beter je ziet of jullie smaak past.', colors: 'from-sky-500/30 to-indigo-500/20' },
  { emoji: '🍿', title: 'Zie wat zij kijken', text: 'Hier verschijnen de films die je vrienden kijken en welk cijfer ze gaven.', colors: 'from-emerald-500/30 to-teal-400/20' },
];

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
    if (data !== 'friends' && data !== 'incoming') notifyFriend('request', id);
    await loadRequests();
  });

  const answer = (id: string, accept: boolean) => run(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) throw new Error();
    const { data, error } = await supabase.rpc('fm_answer_friend_request', { p_sender: id, p_accept: accept });
    if (error) throw error;
    if (accept) onChanged?.();
    if (accept && data) notifyFriend('accepted', id);
    setStatus(!data ? 'Dit verzoek is niet meer open.' : accept ? 'Vriendschap geaccepteerd.' : 'Verzoek geweigerd.');
    await loadRequests();
  });

  const incoming = requests.filter((request) => request.incoming);
  const outgoing = requests.filter((request) => !request.incoming);
  const hasRequests = incoming.length > 0 || outgoing.length > 0;

  return (
    <section aria-labelledby="vriend-toevoegen" className="space-y-3 rounded-2xl border border-sky-200/20 bg-[#17354f] p-4">
      <h2 id="vriend-toevoegen" className="text-base font-bold"><span aria-hidden="true">🔎 </span>Vriend toevoegen</h2>
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void search(); }}>
        <input type="search" aria-label="Gebruikersnaam" placeholder="Gebruikersnaam" value={query} maxLength={100} disabled={busy} onChange={(event) => { setQuery(event.target.value); setMatches(null); }} className="min-w-0 flex-1 rounded-lg border border-sky-200/25 bg-[#10283e] px-3 py-2 text-sm" />
        <button type="submit" className={requestButton} disabled={busy || query.trim().length < 3}>Zoek</button>
      </form>
      {matches?.length === 0 && <p role="status" className="text-sm text-sky-100/80">Geen gebruikers gevonden.</p>}
      {matches?.map((person) => {
        const request = requests.find((item) => item.person_id === person.id);
        return (
          <div key={person.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="truncate">{person.display_name}</span>
            {friends.some((friend) => friend.id === person.id) ? <span className="text-xs text-sky-100/75">Al vrienden</span> :
              request ? <span className="text-xs text-sky-100/75">{request.incoming ? 'Verzoek ontvangen' : 'In afwachting'}</span> :
              <button type="button" className={requestButton + ' bg-rose-600 hover:bg-rose-500'} disabled={busy} onClick={() => void send(person.id)}>Verzoek sturen</button>}
          </div>
        );
      })}
      {hasRequests && (
        <div className="space-y-2 border-t border-sky-200/15 pt-3">
          {incoming.length > 0 && <p className="text-xs font-bold text-rose-200"><span aria-hidden="true">👋 </span>Wil je vriend worden ({incoming.length})</p>}
          {incoming.map((request) => (
            <div key={request.person_id} className="flex items-center gap-2 text-sm">
              <FilmAvatar name={request.display_name} seed={request.person_id} className="h-7 w-7 text-xs" />
              <span className="min-w-0 flex-1 truncate font-semibold">{request.display_name}</span>
              <button type="button" disabled={busy} className="rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50" onClick={() => void answer(request.person_id, true)}>Ja</button>
              <button type="button" disabled={busy} className="rounded-full border border-sky-200/25 px-2.5 py-1 text-xs font-bold hover:bg-sky-200/15 disabled:opacity-50" onClick={() => void answer(request.person_id, false)}>Nee</button>
            </div>
          ))}
          {outgoing.length > 0 && (
            <p className="text-xs text-sky-100/75"><span aria-hidden="true">⏳ </span>Wacht op antwoord: {outgoing.map((request) => request.display_name).join(', ')}</p>
          )}
        </div>
      )}
      {status && <p role="status" className="text-sm text-sky-100">{status}</p>}
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
    </section>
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
  myRatings = EMPTY_RATINGS,
  onFriendshipChanged,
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
  const [selectedFriendFilter, setSelectedFriendFilter] = useState<string>('all');
  const [inviteStatus, setInviteStatus] = useState('');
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
  // Smaakmatch per vriend (uit de cijfers die jullie allebei gaven).
  const friendIds = useMemo(() => friends.map((friend) => friend.id), [friends]);
  const { rows: friendRatingRows, avatars: friendAvatars, loading: friendsLoading } = useFriendRatings(friendIds);
  const insights = useMemo(() => buildFriendInsights(friendRatingRows, myRatings, friendIds), [friendRatingRows, myRatings, friendIds]);
  const sortedFriends = [...friendList].sort((a, b) =>
    (insights.get(b.id)?.tasteMatch ?? -1) - (insights.get(a.id)?.tasteMatch ?? -1) || a.name.localeCompare(b.name, 'nl'));
  const bestMatch = sortedFriends.find((friend) => insights.get(friend.id)?.tasteMatch != null);

  const selectFriend = (id: string) => {
    setSelectedFriendFilter(id);
    if (id !== 'all' && spotlightActivity && getFriendKey(spotlightActivity) !== id) setSpotlightActivity(null);
  };

  const invite = async () => {
    const text = `Ik gebruik FilmMatch om te kiezen welke film we kijken. Maak ook een account en voeg me toe, mijn gebruikersnaam is ${currentUserName || ''}.`;
    setInviteStatus('');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'FilmMatch.nl', text, url: SITE_URL }); } catch { /* geannuleerd */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${SITE_URL}`);
      setInviteStatus('Uitnodiging gekopieerd. Plak hem in een bericht.');
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${SITE_URL}`)}`, '_blank', 'noopener,noreferrer');
    }
  };

  const copyUsername = async () => {
    try {
      await navigator.clipboard.writeText(currentUserName || '');
      setInviteStatus('Gebruikersnaam gekopieerd.');
    } catch {
      setInviteStatus(`Je gebruikersnaam is ${currentUserName}.`);
    }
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

  const firstName = (name: string) => name.split(/\s+/)[0];

  const activityContent = (
    <>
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

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="mr-auto text-lg font-bold tracking-tight text-white">
          <span aria-hidden="true">🎬 </span>{activeFriend ? `Wat ${firstName(activeFriend.name)} kijkt` : 'Wat je vrienden kijken'}
        </h2>
        {activeFriend && (
          <button type="button" onClick={() => selectFriend('all')} className="rounded-full border border-sky-200/25 px-3 py-1.5 text-xs font-bold hover:bg-sky-200/15">
            × Alle vrienden
          </button>
        )}
        <button
          type="button"
          onClick={() => setOnlyUnseen((current) => !current)}
          aria-pressed={onlyUnseen}
          className={'rounded-full border px-3 py-1.5 text-xs font-bold transition ' + (onlyUnseen ? 'border-emerald-300/50 bg-emerald-400/15 text-emerald-100' : 'border-sky-200/25 hover:bg-sky-200/15')}
        >
          {onlyUnseen ? '✓ ' : '👀 '}Nog niet gezien
        </button>
        {displayedActivities.length > 1 && (
          <div role="group" aria-label="Sorteer activiteiten" className="flex gap-0.5 rounded-full border border-sky-200/20 bg-[#15354f] p-0.5">
            {([
              ['recent', 'Recent'],
              ['rating', 'Hoogste cijfer'],
            ] as const).map(([order, label]) => (
              <button key={order} type="button" onClick={() => setSortOrder(order)} aria-pressed={sortOrder === order} className="rounded-full px-3 py-1 text-xs font-semibold text-sky-100 transition hover:bg-sky-200/10 aria-pressed:bg-sky-200/20 aria-pressed:text-white">
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <section aria-label="Beoordelingen van vrienden">
        {displayedActivities.length === 0 ? (
          <div role="status" className="flex items-center gap-3 rounded-2xl border border-sky-200/20 bg-[#17354f] px-4 py-5 text-sm text-sky-100/90">
            <span aria-hidden="true" className="text-3xl">{onlyUnseen ? '🏆' : '🍿'}</span>
            <p>
              {onlyUnseen
                ? 'Je hebt alles al gezien wat ' + (activeFriend ? activeFriend.name : 'je vrienden') + ' onlangs beoordeelden.'
                : activeFriend
                  ? activeFriend.name + ' heeft nog geen films beoordeeld.'
                  : 'Zodra je vrienden films beoordelen, zie je die hier.'}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {activityGroups.map((group) => (
              <div key={group.title || 'alles'} className="space-y-2.5">
                {group.title && (
                  <h3 className="flex items-baseline gap-2 text-sm font-bold uppercase tracking-wider text-sky-100/80">
                    {group.title}
                    <span className="text-xs font-normal normal-case tracking-normal text-slate-400">{group.items.length} {group.items.length === 1 ? 'film' : 'films'}</span>
                  </h3>
                )}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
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
  );

  if (!currentUserId) {
    return (
      <div className="space-y-4 pb-6 text-sky-50">
        {!spotlightMovie && (
          <header className="relative isolate flex min-h-24 flex-col justify-center overflow-hidden rounded-2xl border border-sky-200/20 bg-[#10283e] px-5 py-4 sm:min-h-28 sm:px-8">
            <LibraryBannerArt src="/friends-cinema.png" />
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Vrienden</h1>
            <p className="mt-1 text-sm text-sky-100">Wat je vrienden onlangs keken en welk cijfer ze gaven.</p>
          </header>
        )}
        {activityContent}
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6 text-sky-50">
      {/* Compacte kop */}
      <header className="relative isolate overflow-hidden rounded-2xl border border-sky-200/20 bg-gradient-to-r from-[#1d4a6e] via-[#173553] to-[#3b1d3f] px-5 py-4 sm:px-6">
        <LibraryBannerArt src="/friends-cinema.png" />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-black tracking-tight text-white">Vrienden <span aria-hidden="true">🍿</span></h1>
            <p className="text-sm text-sky-100/90">Wat je vrienden kijken en hoe goed jullie smaak past.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void invite()} className="rounded-full bg-rose-500 px-4 py-2 text-sm font-bold text-white shadow-lg shadow-rose-950/30 transition hover:bg-rose-400">
              <span aria-hidden="true">✉️ </span>Nodig uit
            </button>
            <button type="button" onClick={() => void copyUsername()} title="Kopieer je gebruikersnaam" className="rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs text-sky-50 backdrop-blur-md transition hover:bg-white/15">
              Jouw naam: <strong className="text-white">{currentUserName}</strong> <span aria-hidden="true">📋</span>
            </button>
          </div>
        </div>
        {inviteStatus && <p role="status" className="mt-2 text-xs text-emerald-200">{inviteStatus}</p>}
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[18.5rem_minmax(0,1fr)]">
        {/* Links: vrienden toevoegen en je vriendenlijst */}
        <aside className="space-y-4 lg:sticky lg:top-24">
          <FriendRequests key={currentUserId} friends={friends} onChanged={onFriendshipChanged} />

          {friendList.length > 0 && (
            <section aria-labelledby="jouw-vrienden" className="rounded-2xl border border-sky-200/20 bg-[#17354f] p-3">
              <h2 id="jouw-vrienden" className="px-1 pb-2 text-base font-bold"><span aria-hidden="true">👯 </span>Jouw vrienden <span className="text-xs font-normal text-slate-400">{friendList.length}</span></h2>
              <ul className="space-y-0.5">
                <li>
                  <button type="button" aria-pressed={!activeFriend} onClick={() => selectFriend('all')} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm font-semibold transition hover:bg-sky-200/10 aria-pressed:bg-sky-200/15">
                    <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-200/15 text-lg">🌍</span>
                    Alle vrienden
                  </button>
                </li>
                {sortedFriends.map((friend) => {
                  const insight = insights.get(friend.id);
                  const match = insight?.tasteMatch ?? null;
                  return (
                    <li key={friend.id}>
                      <button type="button" aria-pressed={friend.id === activeFriendId} onClick={() => selectFriend(friend.id)} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-sky-200/10 aria-pressed:bg-sky-200/15">
                        <FilmAvatar avatarId={friendAvatars[friend.id]} name={friend.name} seed={friend.id} className="h-9 w-9 text-sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-white">{friend.name}</span>
                          <span className="block text-[11px] text-sky-100/70">{friendsLoading ? 'Laden…' : `${insight?.ratedCount ?? 0} films beoordeeld`}</span>
                        </span>
                        {match !== null ? (
                          <span title="Smaakmatch" className={'rounded-full px-2 py-0.5 text-xs font-black ' + (match >= 70 ? 'bg-emerald-400 text-slate-950' : match >= 50 ? 'bg-amber-300 text-slate-950' : 'bg-rose-500 text-white')}>{match}%</span>
                        ) : (
                          <span title="Nog te weinig dezelfde films beoordeeld" className="text-xs text-sky-100/50">🎯 ?</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {bestMatch && (
                <p className="mt-2 rounded-xl bg-emerald-400/10 px-3 py-2 text-xs text-emerald-100">
                  <span aria-hidden="true">🎯 </span>Je smaaktweeling: <strong className="text-white">{bestMatch.name}</strong> ({insights.get(bestMatch.id)?.tasteMatch}%)
                </p>
              )}
            </section>
          )}
        </aside>

        {/* Rechts: wat je vrienden kijken */}
        <div className="min-w-0 space-y-4">
          {friends.length === 0 ? (
            <section aria-labelledby="stappen-titel" className="rounded-2xl border border-sky-200/20 bg-[#17354f] p-5">
              <h2 id="stappen-titel" className="text-lg font-bold text-white">Zo werkt FilmMatch met vrienden <span aria-hidden="true">✨</span></h2>
              <ol className="mt-4 grid gap-3 sm:grid-cols-3">
                {STEPS.map((step, index) => (
                  <li key={step.title} className={`rounded-2xl border border-white/10 bg-gradient-to-br ${step.colors} p-4`}>
                    <span aria-hidden="true" className="text-3xl">{step.emoji}</span>
                    <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-sky-100/80">Stap {index + 1}</p>
                    <h3 className="font-bold text-white">{step.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-sky-50">{step.text}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : activityContent}
        </div>
      </div>
    </div>
  );
}
 