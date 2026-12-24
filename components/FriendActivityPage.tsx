'use client';

import LibraryBannerArt from './LibraryBannerArt';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import HeroSpotlight from './HeroSpotlight';
import FilmAvatar from './FilmAvatar';
import {
  buildFriendFeed,
  buildFriendInsights,
  buildFriendPicks,
  countCloseRatings,
  MIN_SHARED_FOR_MATCH,
  RECOMMEND_FROM,
} from '../lib/friends/friendInsights';
import { avatarGradient, formatRating, useFriendRatings, useMovieMetadata } from '../lib/friends/useFriendData';
import Icon, { type IconName } from './Icon';
import { MovieCard } from './MovieGrid';
import ReactButton from './ReactButton';
import type { FriendActivityItem, Movie } from './types';
import { calculateMatchScore, type MatchPreferences } from '../lib/recommendations/matchScore';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import { chatKey, type Chat } from '../lib/chat/chat';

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
  // Aantal open verzoeken aan jou, na laden, accepteren of weigeren.
  onRequestCountChange?: (count: number) => void;
  onWatchTogether?: (friendId: string) => void;
  onToggleWatchlist: (movie: Movie) => void;
  onToggleWatched?: (movie: Movie) => void;
  onSelectPerson?: (name: string, department: 'Acting' | 'Directing') => void;
  // Praten over een film; ontbreekt zolang gesprekken nog niet werken.
  chats?: Map<string, Chat>;
  onOpenChat?: (friendId: string, movieId: number) => void;
}

const EMPTY_FRIENDS: FriendProfile[] = [];
const EMPTY_MOVIE_IDS: number[] = [];
const EMPTY_RATINGS: Record<number, number> = {};
const AVATAR_COLORS = 'from-sky-500 to-indigo-600';
const SITE_URL = 'https://www.filmmatch.nl';
// Zoveel films per keer in het overzicht van één vriend.
const GRID_PAGE = 24;
// Zoveel vrienden zie je meteen; de rest staat achter "Toon alle" of vind je met zoeken.
const FRIENDS_SHOWN = 6;
// Zoveel films per keer bij "Wat je vrienden keken".
const FEED_PAGE = 10;

const pillButton = 'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300';
const softButton = `${pillButton} bg-white/10 text-white hover:bg-white/20`;
const primaryButton = `${pillButton} bg-rose-500 text-white shadow-[0_10px_24px_-10px_rgba(244,63,94,.8)] hover:bg-rose-400`;
const panel = 'rounded-[1.75rem] bg-[#1b4163]/70 shadow-[0_20px_40px_-24px_rgba(0,0,0,.6)]';

type FriendRequest = { person_id: string; display_name: string; incoming: boolean };

const STEPS: Array<{ icon: IconName; title: string; text: string }> = [
  { icon: 'mail', title: 'Nodig je vrienden uit', text: 'Deel je link via WhatsApp of zoek iemand op gebruikersnaam.' },
  { icon: 'target', title: 'Ontdek jullie smaakmatch', text: 'Hoe meer films jullie allebei beoordelen, hoe beter je ziet of jullie smaak past.' },
  { icon: 'screen', title: 'Kijk wat zij aanraden', text: 'Zie welke films je vrienden goed vonden en die jij nog niet zag.' },
];

// Stuur de ander een pushmelding. Mislukt dit, dan merkt niemand er iets van.
function notifyFriend(event: 'request' | 'accepted', otherId: string) {
  void fetch('/api/push/friend', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event, otherId }) }).catch(() => {});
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

function minutesSince(date: string | null) {
  const time = Date.parse(date || '');
  return Number.isFinite(time) ? Math.max(0, Math.round((Date.now() - time) / 60_000)) : null;
}

const firstName = (name: string) => name.split(/\s+/)[0];

function ratingColors(rating: number) {
  if (rating < 5.5) return 'bg-rose-500 text-white';
  // Een 9,5 of 10 is een echte topper en valt daarom extra op.
  if (rating >= 9.5) return 'bg-emerald-700 text-white';
  if (rating >= 8) return 'bg-emerald-400 text-emerald-950';
  return 'bg-amber-300 text-amber-950';
}

// Ronde meter voor de smaakmatch.
function MatchRing({ value, size = 'md' }: { value: number | null; size?: 'md' | 'lg' }) {
  const dimension = size === 'lg' ? 'h-20 w-20' : 'h-14 w-14';
  const text = size === 'lg' ? 'text-lg' : 'text-sm';
  const color = value === null ? 'text-sky-200/40' : value >= 70 ? 'text-emerald-400' : value >= 50 ? 'text-amber-300' : 'text-rose-400';
  const progress = value === null ? 0 : (Math.max(0, Math.min(100, value)) / 100) * 88;
  return (
    <span className={`relative inline-grid shrink-0 place-items-center ${dimension} ${color}`} title={value === null ? 'Nog te weinig dezelfde films beoordeeld' : `Smaakmatch ${value}%`}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3.5" />
        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${progress} 88`} />
      </svg>
      <span className={`${text} font-extrabold text-white`}>{value === null ? '?' : `${value}%`}</span>
    </span>
  );
}

function SectionTitle({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 className="text-xl font-extrabold tracking-[-0.025em] text-white md:text-2xl">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-sky-100/75">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

// Openstaande vriendschapsverzoeken, gedeeld door de verzoekbalk en het toevoegvenster.
function useFriendRequests(onChanged?: () => void, onCountChange?: (count: number) => void) {
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const requestRevision = useRef(0);
  // Het rode bolletje in de navigatie gelijk houden met de verzoeken op deze pagina.
  const countChangeRef = useRef(onCountChange);
  useEffect(() => { countChangeRef.current = onCountChange; }, [onCountChange]);

  const loadRequests = useCallback(async () => {
    const revision = ++requestRevision.current;
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) throw new Error();
      const { data, error: loadError } = await supabase.rpc('fm_friend_requests');
      if (loadError) throw loadError;
      if (revision === requestRevision.current) {
        const list: FriendRequest[] = data ?? [];
        setRequests(list);
        countChangeRef.current?.(list.filter((request) => request.incoming).length);
      }
    } catch {
      if (revision === requestRevision.current) setError('Verzoeken konden niet worden opgehaald.');
    }
  }, []);

  useEffect(() => {
    void loadRequests();
    const refresh = () => { void loadRequests(); };
    window.addEventListener('focus', refresh);
    return () => {
      requestRevision.current++;
      window.removeEventListener('focus', refresh);
    };
  }, [loadRequests]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setStatus('');
    setError('');
    try { await action(); }
    catch { setError('Dit is niet gelukt. Probeer het opnieuw.'); }
    finally { setBusy(false); }
  };

  const send = (id: string) => run(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) throw new Error();
    const { data, error: sendError } = await supabase.rpc('fm_send_friend_request', { p_recipient: id });
    if (sendError) throw sendError;
    setStatus(data === 'friends' ? 'Jullie zijn al vrienden.' : data === 'incoming' ? 'Deze persoon heeft jou al een verzoek gestuurd.' : 'Vriendschapsverzoek verstuurd.');
    if (data !== 'friends' && data !== 'incoming') notifyFriend('request', id);
    await loadRequests();
  });

  const answer = (id: string, accept: boolean) => run(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) throw new Error();
    const { data, error: answerError } = await supabase.rpc('fm_answer_friend_request', { p_sender: id, p_accept: accept });
    if (answerError) throw answerError;
    if (accept) onChanged?.();
    if (accept && data) notifyFriend('accepted', id);
    setStatus(!data ? 'Dit verzoek is niet meer open.' : accept ? 'Vriendschap geaccepteerd.' : 'Verzoek geweigerd.');
    await loadRequests();
  });

  return { requests, busy, status, error, run, send, answer };
}

type RequestsState = ReturnType<typeof useFriendRequests>;

// Balk bovenaan: iemand wil je vriend worden.
function RequestsBanner({ state }: { state: RequestsState }) {
  const incoming = state.requests.filter((request) => request.incoming);
  if (!incoming.length && !state.status && !state.error) return null;
  return (
    <section aria-label="Vriendschapsverzoeken" className="space-y-2">
      {incoming.map((request) => (
        <div key={request.person_id} className="flex flex-wrap items-center gap-3 rounded-[1.5rem] bg-gradient-to-r from-rose-500/25 to-[#1b4163]/80 px-4 py-3">
          <FilmAvatar name={request.display_name} seed={request.person_id} className="h-10 w-10 text-sm" />
          <p className="min-w-0 flex-1 text-[0.9375rem] text-white">
            <strong className="font-bold">{request.display_name}</strong> wil je vriend worden
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={state.busy} className={`${pillButton} bg-emerald-400 text-emerald-950 hover:bg-emerald-300`} onClick={() => void state.answer(request.person_id, true)}>Accepteren</button>
            <button type="button" disabled={state.busy} className={softButton} onClick={() => void state.answer(request.person_id, false)}>Weigeren</button>
          </div>
        </div>
      ))}
      {state.status && <p role="status" className="px-1 text-sm text-emerald-200">{state.status}</p>}
      {state.error && <p role="alert" className="px-1 text-sm text-rose-200">{state.error}</p>}
    </section>
  );
}

// Venster "Vriend toevoegen": uitnodigen, je naam delen of iemand zoeken.
function AddFriendDialog({ open, onClose, state, friends, currentUserName }: {
  open: boolean;
  onClose: () => void;
  state: RequestsState;
  friends: FriendProfile[];
  currentUserName?: string;
}) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<FriendProfile[] | null>(null);
  const [inviteStatus, setInviteStatus] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open, onClose]);

  if (!open) return null;

  const inviteText = `Ik gebruik FilmMatch om te kiezen welke film we kijken. Maak ook een account en voeg me toe, mijn gebruikersnaam is ${currentUserName || ''}.`;
  const outgoing = state.requests.filter((request) => !request.incoming);

  const search = () => state.run(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) throw new Error();
    const { data, error } = await supabase.rpc('fm_find_friend', { p_name: query.trim() });
    if (error) throw error;
    setMatches(data ?? []);
  });

  const share = async () => {
    setInviteStatus('');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'FilmMatch.nl', text: inviteText, url: SITE_URL }); } catch { /* geannuleerd */ }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${inviteText} ${SITE_URL}`)}`, '_blank', 'noopener,noreferrer');
  };

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setInviteStatus(done);
    } catch {
      setInviteStatus(`Je gebruikersnaam is ${currentUserName}.`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="vriend-toevoegen-titel" className="w-full max-w-lg space-y-5 rounded-t-[2rem] bg-[#1b4163] p-6 shadow-2xl sm:rounded-[2rem]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="vriend-toevoegen-titel" className="text-2xl font-extrabold tracking-[-0.025em] text-white">Vriend toevoegen</h2>
            <p className="mt-1 text-sm text-sky-100/80">Nodig iemand uit of zoek op gebruikersnaam.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Sluiten" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20">×</button>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={() => void share()} className={primaryButton}>Uitnodiging delen</button>
          <button type="button" onClick={() => void copy(`${inviteText} ${SITE_URL}`, 'Uitnodiging gekopieerd. Plak hem in een bericht.')} className={softButton}>Link kopiëren</button>
        </div>
        <button type="button" onClick={() => void copy(currentUserName || '', 'Gebruikersnaam gekopieerd.')} className="w-full rounded-2xl bg-white/5 px-4 py-3 text-left text-sm text-sky-100 transition hover:bg-white/10">
          Jouw gebruikersnaam: <strong className="text-white">{currentUserName}</strong>
          <span className="float-right text-xs font-semibold text-rose-300">Kopieer</span>
        </button>
        {inviteStatus && <p role="status" className="text-sm text-emerald-200">{inviteStatus}</p>}

        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void search(); }}>
          <label htmlFor="vriend-zoeken" className="text-sm font-semibold text-white">Zoek op gebruikersnaam</label>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              id="vriend-zoeken"
              type="search"
              placeholder="Bijvoorbeeld sanne"
              value={query}
              maxLength={100}
              disabled={state.busy}
              onChange={(event) => { setQuery(event.target.value); setMatches(null); }}
              className="min-w-0 flex-1 rounded-full bg-[#10283e] px-4 py-2.5 text-sm text-white placeholder:text-sky-100/50 focus:outline-2 focus:outline-sky-300"
            />
            <button type="submit" className={softButton} disabled={state.busy || query.trim().length < 3}>Zoek</button>
          </div>
        </form>

        {matches?.length === 0 && <p role="status" className="text-sm text-sky-100/80">Geen gebruikers gevonden.</p>}
        {matches && matches.length > 0 && (
          <ul className="space-y-2">
            {matches.map((person) => {
              const request = state.requests.find((item) => item.person_id === person.id);
              return (
                <li key={person.id} className="flex items-center gap-3 rounded-2xl bg-white/5 px-3 py-2">
                  <FilmAvatar name={person.display_name} seed={person.id} className="h-9 w-9 text-sm" />
                  <span className="min-w-0 flex-1 truncate font-semibold text-white">{person.display_name}</span>
                  {friends.some((friend) => friend.id === person.id) ? <span className="text-xs text-sky-100/75">Al vrienden</span> :
                    request ? <span className="text-xs text-sky-100/75">{request.incoming ? 'Verzoek ontvangen' : 'In afwachting'}</span> :
                    <button type="button" className={primaryButton} disabled={state.busy} onClick={() => void state.send(person.id)}>Verzoek sturen</button>}
                </li>
              );
            })}
          </ul>
        )}

        {outgoing.length > 0 && (
          <p className="text-xs text-sky-100/75">Wacht op antwoord: {outgoing.map((request) => request.display_name).join(', ')}</p>
        )}
        {state.status && <p role="status" className="text-sm text-emerald-200">{state.status}</p>}
        {state.error && <p role="alert" className="text-sm text-rose-200">{state.error}</p>}
      </div>
    </div>
  );
}

// Horizontale rij met filmkaarten.
function Rail({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-1 flex snap-x snap-proximity gap-3 overflow-x-auto overscroll-x-contain px-1 pb-3 pt-1 sm:gap-4 [scrollbar-color:rgba(96,165,250,0.3)_transparent] [scrollbar-width:thin]">
      {children}
    </div>
  );
}

export default function FriendActivityPage({
  currentUserId,
  currentUserName,
  myStreamingServices,
  myRatings = EMPTY_RATINGS,
  onFriendshipChanged,
  onRequestCountChange,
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
  chats,
  onOpenChat,
}: FriendActivityPageProps) {
  const [selectedFriendFilter, setSelectedFriendFilter] = useState<string>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [sortOrder, setSortOrder] = useState<'recent' | 'rating'>('recent');
  // Alleen films tonen die je zelf nog niet gezien of beoordeeld hebt.
  const [onlyUnseen, setOnlyUnseen] = useState(false);
  const [spotlightActivity, setSpotlightActivity] = useState<FriendActivityItem | null>(null);
  // Film die vanuit een rij is geopend (met volledige gegevens).
  const [spotlightMovie, setSpotlightMovie] = useState<Movie | null>(null);
  const requestsState = useFriendRequests(onFriendshipChanged, onRequestCountChange);
  const closeAdd = useCallback(() => setAddOpen(false), []);

  const closeSpotlight = () => {
    setSpotlightActivity(null);
    setSpotlightMovie(null);
  };
  // Naar boven pas nádat de film bovenaan getekend is. Scroll je meteen bij de klik, dan verschuift de
  // nieuwe film de pagina terwijl je scrolt en houdt de browser de aangeklikte rij in beeld (je bleef onderaan).
  const [scrollRequest, setScrollRequest] = useState(0);
  const scrollToTop = () => setScrollRequest((count) => count + 1);
  useEffect(() => {
    if (!scrollRequest) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollRequest]);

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
  const activeFriend = useMemo(() => friendList.find((friend) => friend.id === selectedFriendFilter), [friendList, selectedFriendFilter]);
  const activeFriendId = selectedFriendFilter !== 'all' && activeFriend ? selectedFriendFilter : undefined;
  const nameOf = (id: string) => friendList.find((friend) => friend.id === id)?.name || 'Vriend';

  // Cijfers van vrienden: voor smaakmatch en tips.
  const friendIds = useMemo(() => friends.map((friend) => friend.id), [friends]);
  const { rows: allFriendRows, avatars: friendAvatars, loading: friendsLoading } = useFriendRatings(friendIds);
  const insights = useMemo(() => buildFriendInsights(allFriendRows, myRatings, friendIds), [allFriendRows, myRatings, friendIds]);
  const friendRows = useMemo(() => activeFriendId ? allFriendRows.filter((row) => row.user_id === activeFriendId) : allFriendRows, [allFriendRows, activeFriendId]);
  const sortedFriends = [...friendList].sort((a, b) =>
    (insights.get(b.id)?.tasteMatch ?? -1) - (insights.get(a.id)?.tasteMatch ?? -1) || a.name.localeCompare(b.name, 'nl'));

  const watchedSet = useMemo(() => new Set(myWatchedIds), [myWatchedIds]);
  // Tips alleen op de pagina van één vriend; tips van al je vrienden samen staan al op Aanbevolen.
  const picks = useMemo(() => activeFriendId ? buildFriendPicks(friendRows, myRatings, watchedSet, 12) : [], [activeFriendId, friendRows, myRatings, watchedSet]);

  // Persoonlijke pagina van één vriend: alles wat hij of zij keek, behalve de films die al bij de tips staan.
  const [gridLimit, setGridLimit] = useState(GRID_PAGE);
  const friendGridRows = useMemo(() => {
    if (!activeFriendId) return [];
    const tipIds = new Set(picks.map((pick) => pick.movieId));
    const list = friendRows.filter((row) => !tipIds.has(row.movie_id) && (!onlyUnseen || (!watchedSet.has(row.movie_id) && myRatings[row.movie_id] === undefined)));
    return sortOrder === 'rating'
      ? list.sort((a, b) => b.rating - a.rating || Date.parse(b.created_at || '') - Date.parse(a.created_at || ''))
      : list.sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || ''));
  }, [friendRows, activeFriendId, picks, onlyUnseen, watchedSet, myRatings, sortOrder]);
  const visibleGridRows = friendGridRows.slice(0, gridLimit);

  // Wat al je vrienden keken: 10 films tegelijk.
  const [feedLimit, setFeedLimit] = useState(FEED_PAGE);
  const feed = useMemo(() => buildFriendFeed(allFriendRows, sortOrder)
    .filter((item) => !onlyUnseen || (!watchedSet.has(item.movieId) && myRatings[item.movieId] === undefined)),
  [allFriendRows, sortOrder, onlyUnseen, watchedSet, myRatings]);
  const visibleFeed = activeFriendId ? [] : feed.slice(0, feedLimit);

  // Vriendenlijst: ingeklapt, helemaal open of gefilterd op naam.
  const [showAllFriends, setShowAllFriends] = useState(false);
  const [friendQuery, setFriendQuery] = useState('');

  const getMovie = useMovieMetadata(
    [
      ...picks.map((pick) => pick.movieId),
      ...visibleFeed.map((item) => item.movieId),
      ...visibleGridRows.map((row) => row.movie_id),
    ],
    allMovies,
  );

  const selectFriend = (id: string) => {
    setSelectedFriendFilter(id);
    setSpotlightActivity(null);
    setSpotlightMovie(null);
    setGridLimit(GRID_PAGE);
    setFeedLimit(FEED_PAGE);
    setFriendQuery('');
    setOnlyUnseen(false);
    scrollToTop();
  };

  const withMatch = (movie: Movie): Movie => {
    if (matchPreferences && movie.genres?.length && typeof movie.match_percentage !== 'number') {
      return { ...movie, match_percentage: calculateMatchScore({ ...movie, genres: movie.genres || [] }, matchPreferences) };
    }
    return movie;
  };

  // Een film uit een rij bovenaan tonen, met het cijfer van de vriend erbij.
  const openFromRow = (friendId: string, movieId: number, rating: number, movie: Movie, createdAt: string | null = null) => {
    const name = nameOf(friendId);
    setSpotlightActivity({
      id: -movieId,
      friendId,
      name,
      initial: name.charAt(0).toUpperCase(),
      avatarGradient: avatarGradient(friendId),
      recentFilm: movie.title,
      movieId,
      poster_path: movie.poster_path || '',
      rating,
      minutesAgo: minutesSince(createdAt) ?? 0,
    });
    setSpotlightMovie(withMatch(movie));
    scrollToTop();
  };

  // Staat de film op een van jouw diensten? Alleen als we dat zeker weten.
  const isUnavailable = (movie: Movie) => Boolean(
    myStreamingServices?.length && movie.providers?.length &&
    !movie.providers.some((provider) => myStreamingServices.some((service) => provider.provider_name?.toLowerCase().includes(service.toLowerCase())))
  );

  const reactButton = (friendId: string, movie: Movie) => onOpenChat && (
    <ReactButton chat={chats?.get(chatKey(friendId, movie.id))} friendName={nameOf(friendId)} movieTitle={movie.title} onClick={() => onOpenChat(friendId, movie.id)} />
  );

  const spotlight = spotlightMovie && spotlightActivity && (
    <HeroSpotlight
      movie={spotlightMovie}
      friendActivity={spotlightActivity}
      friendAction={spotlightActivity.friendId ? reactButton(String(spotlightActivity.friendId), spotlightMovie) : undefined}
      watchlistIds={myWatchlistIds}
      watchedIds={myWatchedIds}
      onToggleWatchlist={onToggleWatchlist}
      onToggleWatched={onToggleWatched || (() => {})}
      onSelectPerson={onSelectPerson}
      onSelectMovie={closeSpotlight}
      backLabel="Terug naar je vrienden"
    />
  );

  // Persoonlijke pagina van één vriend: kop met smaakmatch, cijfers en acties.
  const profile = activeFriend && (() => {
    const insight = insights.get(activeFriend.id);
    const match = insight?.tasteMatch ?? null;
    const close = countCloseRatings(allFriendRows, myRatings, activeFriend.id);
    const average = friendRows.length ? friendRows.reduce((sum, row) => sum + row.rating, 0) / friendRows.length : null;
    const fanCount = friendRows.filter((row) => row.rating >= RECOMMEND_FROM).length;
    const ratedCount = insight?.ratedCount ?? 0;
    const stats = [
      `${ratedCount} ${ratedCount === 1 ? 'film' : 'films'} beoordeeld`,
      average === null ? '' : `gemiddeld een ${formatRating(average)}`,
      fanCount ? `${fanCount}× een 8 of hoger` : '',
    ].filter(Boolean).join(' · ');
    return (
      <section aria-label={`Profiel van ${activeFriend.name}`} className="space-y-4">
        <button type="button" onClick={() => selectFriend('all')} className={`${softButton} px-3.5 py-1.5`}>
          <span aria-hidden="true">←</span> Alle vrienden
        </button>
        <div className={`${panel} space-y-5 bg-gradient-to-r from-[#1d4a6e] via-[#1b4163] to-[#3b1d3f] p-5 sm:p-7`}>
          <div className="flex flex-wrap items-center gap-5">
            <FilmAvatar avatarId={friendAvatars[activeFriend.id]} name={activeFriend.name} seed={activeFriend.id} className="h-20 w-20 text-3xl sm:h-24 sm:w-24" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-rose-300">Jouw vriend</p>
              <h2 className="break-words text-3xl font-black tracking-[-0.035em] text-white sm:text-4xl">{activeFriend.name}</h2>
              {!friendsLoading && <p className="mt-1 text-sm font-semibold text-white">{stats}</p>}
              <p className="mt-0.5 text-sm text-sky-100/80">
                {friendsLoading ? 'Cijfers laden…' : insight?.sharedCount
                  ? `Jullie beoordeelden ${insight.sharedCount} dezelfde ${insight.sharedCount === 1 ? 'film' : 'films'}; bij ${close} gaven jullie (bijna) hetzelfde cijfer.`
                  : `Nog geen films die jullie allebei beoordeelden. Vanaf ${MIN_SHARED_FOR_MATCH} zie je jullie smaakmatch.`}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <MatchRing value={match} size="lg" />
              {onWatchTogether && <button type="button" className={primaryButton} onClick={() => onWatchTogether(activeFriend.id)}>Samen kijken</button>}
            </div>
          </div>
        </div>
      </section>
    );
  })();

  // Alles wat deze vriend beoordeelde, als postergrid.
  const friendGrid = activeFriend && (
    <section aria-labelledby="alles-titel" className="space-y-4">
      <div id="alles-titel">
        <SectionTitle
          title={picks.length ? `Verder beoordeeld door ${firstName(activeFriend.name)}` : `Alles wat ${firstName(activeFriend.name)} keek`}
          subtitle={friendsLoading ? 'Laden…' : `${friendGridRows.length} ${friendGridRows.length === 1 ? 'film' : 'films'}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => { setOnlyUnseen((current) => !current); setGridLimit(GRID_PAGE); }}
              aria-pressed={onlyUnseen}
              className={`${pillButton} px-3.5 py-1.5 text-xs ${onlyUnseen ? 'bg-emerald-400/20 text-emerald-100' : 'bg-white/10 text-sky-50 hover:bg-white/20'}`}
            >
              {onlyUnseen ? '✓ ' : ''}Nog niet door jou gezien
            </button>
            <div role="group" aria-label="Sorteer films" className="flex gap-0.5 rounded-full bg-[#10283e]/60 p-1">
              {([
                ['recent', 'Nieuwste'],
                ['rating', 'Hoogste cijfer'],
              ] as const).map(([order, label]) => (
                <button key={order} type="button" onClick={() => { setSortOrder(order); setGridLimit(GRID_PAGE); }} aria-pressed={sortOrder === order} className="rounded-full px-3 py-1 text-xs font-semibold text-sky-100 transition hover:bg-white/10 aria-pressed:bg-[#f1f5f9] aria-pressed:text-[#173553]">
                  {label}
                </button>
              ))}
            </div>
          </div>
        </SectionTitle>
      </div>

      {!friendsLoading && friendGridRows.length === 0 ? (
        <div role="status" className={`${panel} flex items-center gap-3 px-5 py-5 text-sm text-sky-100/90`}>
          <Icon name="film" className="h-7 w-7 text-rose-300" />
          <p>{onlyUnseen ? `Je hebt alles al gezien wat ${activeFriend.name} beoordeelde.` : `${activeFriend.name} heeft nog geen films beoordeeld.`}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {visibleGridRows.map((row) => {
              const movie = getMovie(row.movie_id);
              if (!movie) {
                return <div key={row.movie_id} aria-hidden="true" className="aspect-[2/3] w-full animate-pulse rounded-[1.25rem] bg-[#244967]/70" />;
              }
              const card = withMatch(movie);
              return (
                <div key={row.movie_id} className="flex min-w-0 flex-col justify-between gap-2">
                <MovieCard
                  movie={card}
                  variant="friend"
                  friendRating={{ name: firstName(activeFriend.name), rating: row.rating }}
                  ratings={myRatings}
                  watchlistIds={myWatchlistIds}
                  watchedIds={myWatchedIds}
                  unavailable={isUnavailable(card)}
                  onSelectMovie={() => openFromRow(activeFriend.id, row.movie_id, row.rating, movie)}
                  onToggleWatchlist={onToggleWatchlist}
                  onToggleWatched={onToggleWatched}
                  showMatchScore={typeof card.match_percentage === 'number'}
                />
                {reactButton(activeFriend.id, movie)}
                </div>
              );
            })}
          </div>
          {friendGridRows.length > visibleGridRows.length && (
            <div className="flex justify-center">
              <button type="button" className={softButton} onClick={() => setGridLimit((limit) => limit + GRID_PAGE)}>
                Toon meer ({friendGridRows.length - visibleGridRows.length})
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );

  const searchName = friendQuery.trim().toLocaleLowerCase('nl');
  const foundFriends = searchName ? sortedFriends.filter((friend) => friend.name.toLocaleLowerCase('nl').includes(searchName)) : sortedFriends;
  const visibleFriends = searchName || showAllFriends ? foundFriends : foundFriends.slice(0, FRIENDS_SHOWN);
  const manyFriends = sortedFriends.length > FRIENDS_SHOWN;

  const friendCards = (
    <section aria-label="Jouw vrienden" className="space-y-3">
      <SectionTitle title="Jouw vrienden" subtitle={sortedFriends.length === 1 ? '1 vriend' : `${sortedFriends.length} vrienden, beste smaakmatch eerst`}>
        {manyFriends && (
          <input
            type="search"
            value={friendQuery}
            onChange={(event) => setFriendQuery(event.target.value)}
            placeholder="Zoek een vriend"
            aria-label="Zoek in je vrienden"
            className="w-full rounded-full bg-[#10283e] px-4 py-2 text-base text-white placeholder:text-sky-100/60 focus:outline-2 focus:outline-sky-300 sm:w-60 sm:text-sm"
          />
        )}
      </SectionTitle>
      {visibleFriends.length ? (
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 2xl:grid-cols-6">
          {visibleFriends.map((friend) => {
            const insight = insights.get(friend.id);
            const match = insight?.tasteMatch ?? null;
            const count = insight?.ratedCount ?? 0;
            return (
              <li key={friend.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => selectFriend(friend.id)}
                  aria-label={`Profiel van ${friend.name} openen`}
                  className="flex h-full w-full items-center gap-2.5 rounded-2xl bg-[#1b4163]/80 p-2.5 text-left transition hover:bg-[#21496d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 sm:gap-3 sm:p-3"
                >
                  <FilmAvatar avatarId={friendAvatars[friend.id]} name={friend.name} seed={friend.id} className="h-11 w-11 shrink-0 text-base" />
                  <span className="min-w-0 flex-1">
                    <strong className="block break-words text-[0.9375rem] font-bold leading-tight text-white">{friend.name}</strong>
                    <span className="block truncate text-xs text-sky-100/80">
                      {friendsLoading ? 'Laden…' : match !== null
                        ? <><strong className={match >= 70 ? 'text-emerald-300' : match >= 50 ? 'text-amber-200' : 'text-rose-300'}>{match}%</strong> smaakmatch</>
                        : `${count} ${count === 1 ? 'film' : 'films'}`}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p role="status" className="text-sm text-sky-100/80">Geen vriend gevonden met die naam.</p>}
      {manyFriends && !searchName && (
        <div className="flex justify-center">
          <button type="button" className={softButton} aria-expanded={showAllFriends} onClick={() => setShowAllFriends((current) => !current)}>
            {showAllFriends ? 'Toon minder' : `Toon alle ${sortedFriends.length} vrienden`}
          </button>
        </div>
      )}
    </section>
  );

  const picksSection = picks.length > 0 && (
    <section aria-labelledby="tips-titel" className="space-y-3">
      <div id="tips-titel">
        <SectionTitle
          title={activeFriend ? `Tips van ${firstName(activeFriend.name)}` : ''}
          subtitle="Films met een 8 of hoger die jij nog niet zag"
        />
      </div>
      <Rail>
        {picks.map((pick) => {
          const movie = getMovie(pick.movieId);
          if (!movie) return null;
          const fan = pick.fans[0];
          const card = withMatch(movie);
          return (
            <MovieCard
              key={pick.movieId}
              railCard
              movie={card}
              variant="friend"
              friendRating={{ name: firstName(nameOf(fan.friendId)) + (pick.fans.length > 1 ? ` +${pick.fans.length - 1}` : ''), rating: fan.rating }}
              ratings={myRatings}
              watchlistIds={myWatchlistIds}
              watchedIds={myWatchedIds}
              unavailable={isUnavailable(card)}
              onSelectMovie={() => openFromRow(fan.friendId, pick.movieId, fan.rating, movie)}
              onToggleWatchlist={onToggleWatchlist}
              onToggleWatched={onToggleWatched}
              showMatchScore={typeof card.match_percentage === 'number'}
            />
          );
        })}
      </Rail>
    </section>
  );

  const timeline = (
    <section aria-labelledby="tijdlijn-titel" className="space-y-4">
      <div id="tijdlijn-titel">
        <SectionTitle title="Wat je vrienden keken">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => { setOnlyUnseen((current) => !current); setFeedLimit(FEED_PAGE); }}
              aria-pressed={onlyUnseen}
              className={`${pillButton} px-3.5 py-1.5 text-xs ${onlyUnseen ? 'bg-emerald-400/20 text-emerald-100' : 'bg-white/10 text-sky-50 hover:bg-white/20'}`}
            >
              {onlyUnseen ? '✓ ' : ''}Nog niet gezien
            </button>
            <div role="group" aria-label="Sorteer films van je vrienden" className="flex gap-0.5 rounded-full bg-[#10283e]/60 p-1">
              {([
                ['recent', 'Nieuwste'],
                ['rating', 'Hoogste cijfer'],
              ] as const).map(([order, label]) => (
                <button key={order} type="button" onClick={() => { setSortOrder(order); setFeedLimit(FEED_PAGE); }} aria-pressed={sortOrder === order} className="rounded-full px-3 py-1 text-xs font-semibold text-sky-100 transition hover:bg-white/10 aria-pressed:bg-[#f1f5f9] aria-pressed:text-[#173553]">
                  {label}
                </button>
              ))}
            </div>
          </div>
        </SectionTitle>
      </div>

      {friendsLoading && !feed.length ? (
        <p role="status" className="text-sm text-sky-100/80">Laden…</p>
      ) : feed.length === 0 ? (
        <div role="status" className={`${panel} flex items-center gap-3 px-5 py-5 text-sm text-sky-100/90`}>
          <Icon name="film" className="h-7 w-7 text-rose-300" />
          <p>{onlyUnseen ? 'Je hebt alles al gezien wat je vrienden beoordeelden.' : 'Zodra je vrienden films beoordelen, zie je die hier.'}</p>
        </div>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {visibleFeed.map(({ movieId, raters }) => {
              const movie = getMovie(movieId);
              if (!movie) return <li key={movieId} aria-hidden="true" className="aspect-[2/3] w-full animate-pulse rounded-[1.25rem] bg-[#244967]/70" />;
              const rater = raters[0];
              const name = nameOf(rater.user_id);
              const minutes = minutesSince(rater.created_at);
              const card = withMatch(movie);
              return (
                <li key={movieId} className="flex min-w-0 flex-col gap-2 rounded-[1.5rem] bg-[#1b4163]/80 p-2 sm:gap-2.5 sm:p-2.5">
                  {/* Eerst wie er keek en welk cijfer die gaf, dan pas de film. */}
                  {/* De naam staat er altijd helemaal; op een telefoon daarom onder de avatar en het cijfer. */}
                  <div className="flex flex-1 flex-wrap content-start items-center gap-x-2 gap-y-1.5 sm:flex-nowrap sm:items-center sm:gap-x-2.5">
                    <FilmAvatar avatarId={friendAvatars[rater.user_id]} name={name} seed={rater.user_id} className="h-10 w-10 shrink-0 text-sm sm:h-12 sm:w-12 sm:text-lg" />
                    <button
                      type="button"
                      onClick={() => selectFriend(rater.user_id)}
                      aria-label={`Profiel van ${name} openen`}
                      className="order-last min-w-0 basis-full rounded-lg px-0.5 text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 sm:order-none sm:flex-1 sm:basis-0"
                    >
                      <span className="block break-words text-[0.9375rem] font-extrabold leading-tight text-white sm:text-base" title={raters.map((item) => `${nameOf(item.user_id)}: ${formatRating(item.rating)}`).join(', ')}>
                        {name}
                        {raters.length > 1 && <span className="whitespace-nowrap text-xs font-semibold text-sky-100/80"> +{raters.length - 1}</span>}
                      </span>
                      {minutes !== null && <span className="mt-0.5 block text-xs text-sky-100/80">{formatElapsedTime(minutes)}</span>}
                    </button>
                    <span className={`ml-auto flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl px-1.5 text-lg font-black sm:h-12 sm:min-w-12 sm:rounded-2xl sm:px-2 sm:text-xl ${ratingColors(rater.rating)}`} aria-label={`${name} gaf een ${formatRating(rater.rating)}`}>{formatRating(rater.rating)}</span>
                  </div>
                  <MovieCard
                    movie={card}
                    variant="friend"
                    ratings={myRatings}
                    watchlistIds={myWatchlistIds}
                    watchedIds={myWatchedIds}
                    unavailable={isUnavailable(card)}
                    onSelectMovie={() => openFromRow(rater.user_id, movieId, rater.rating, movie, rater.created_at)}
                    onToggleWatchlist={onToggleWatchlist}
                    onToggleWatched={onToggleWatched}
                    showMatchScore={typeof card.match_percentage === 'number'}
                  />
                  {reactButton(rater.user_id, movie)}
                </li>
              );
            })}
          </ul>
          {feed.length > visibleFeed.length && (
            <div className="flex justify-center">
              <button type="button" className={softButton} onClick={() => setFeedLimit((limit) => limit + FEED_PAGE)}>
                Toon {Math.min(FEED_PAGE, feed.length - visibleFeed.length)} meer
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );

  if (!currentUserId) {
    return (
      <div className="space-y-6 pb-6 text-sky-50">
        {spotlight}
        {!spotlightMovie && (
          <header className="relative isolate flex min-h-24 flex-col justify-center overflow-hidden rounded-[2rem] bg-[#10283e] px-5 py-4 sm:min-h-28 sm:px-8">
            <LibraryBannerArt src="/friends-cinema.png" />
            <h1 className="text-3xl font-black tracking-[-0.035em] sm:text-4xl">Vrienden</h1>
            <p className="mt-1 text-sm text-sky-100">Wat je vrienden onlangs keken en welk cijfer ze gaven.</p>
          </header>
        )}
        {timeline}
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-6 text-sky-50">
      <header className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-r from-[#1d4a6e] via-[#173553] to-[#3b1d3f] px-5 py-5 sm:px-7">
        <LibraryBannerArt src="/friends-cinema.png" />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-black tracking-[-0.035em] text-white sm:text-4xl">Vrienden</h1>
            <p className="mt-1 text-sm text-sky-100/90">Ontdek wat je vrienden aanraden en hoe goed jullie smaak past.</p>
          </div>
          <button type="button" onClick={() => setAddOpen(true)} className={primaryButton}>
            <span aria-hidden="true" className="text-base leading-none">+</span> Vriend toevoegen
          </button>
        </div>
      </header>

      <RequestsBanner state={requestsState} />

      {friends.length === 0 ? (
        <section aria-labelledby="stappen-titel" className={`${panel} space-y-5 p-6`}>
          <div id="stappen-titel"><SectionTitle title="Zo werkt FilmMatch met vrienden" /></div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-[1.5rem] bg-[#10283e]/60 p-5">
                <Icon name={step.icon} className="h-8 w-8 text-rose-300" />
                <p className="mt-3 text-xs font-bold uppercase tracking-[0.12em] text-rose-300">Stap {index + 1}</p>
                <h3 className="mt-0.5 font-bold text-white">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-sky-50/85">{step.text}</p>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => setAddOpen(true)} className={primaryButton}>Nodig je eerste vriend uit</button>
        </section>
      ) : (
        <>
          {spotlight}
          {activeFriend ? (
            <>
              {profile}
              {picksSection}
              {friendGrid}
            </>
          ) : (
            <>
              {friendCards}
              {timeline}
            </>
          )}
        </>
      )}

      <AddFriendDialog open={addOpen} onClose={closeAdd} state={requestsState} friends={friends} currentUserName={currentUserName} />
    </div>
  );
}
