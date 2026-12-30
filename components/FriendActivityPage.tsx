'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import HeroSpotlight from './HeroSpotlight';
import FilmAvatar from './FilmAvatar';
import {
  buildFriendInsights,
  buildFriendPicks,
  buildFriendPosts,
  MIN_SHARED_FOR_MATCH,
  RECOMMEND_FROM,
  type FriendPost,
} from '../lib/friends/friendInsights';
import { avatarGradient, formatRating, useFriendRatings, useMovieMetadata, useMovieMetadataState } from '../lib/friends/useFriendData';
import { buildStamps, countEarned, passportRank } from '../lib/filmmatch/stamps';
import Icon, { type IconName } from './Icon';
import { chosen, pageTitle, panel, pillButton, primaryButton, ratingColors, sectionTitle, softButton } from './ui';
import { MovieCard } from './MovieGrid';
import RatingReactions, { ReactionLabel, type NamedReaction } from './RatingReactions';
import ReactButton from './ReactButton';
import type { FriendActivityItem, Movie } from './types';
import { calculateMatchScore, type MatchPreferences } from '../lib/recommendations/matchScore';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import { chatKey, reactionFor, type Chat } from '../lib/chat/chat';
import { joinNames, reactionsOn, recentlyReceived } from '../lib/friends/ratingReactions';
import { useRatingReactions } from '../lib/friends/useRatingReactions';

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
// Pas bij meer vrienden dan dit verschijnt een zoekvak; tot die tijd is de rij kort genoeg.
const SEARCH_FROM = 15;
// Zoveel berichten per keer bij "Laatst beoordeeld".
const FEED_PAGE = 10;
// Zoveel posters in één bericht; de rest staat op de pagina van die vriend.
const POST_FILMS = 10;
// Een ring om je vriend: gaf deze week een cijfer, en je hebt zijn of haar pagina sindsdien niet geopend.
const NEWS_DAYS = 7;
// Emoji's op jouw cijfers: hooguit zoveel regels bovenaan.
const RECEIVED_LINES = 3;
const NEWS_RING = 'ring-[3px] ring-rose-400 ring-offset-[3px] ring-offset-[#1a3d5c]';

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

// Per vriend de tijd van de nieuwste film toen je de pagina opende (alleen op dit apparaat).
const visitsKey = (userId?: string | null) => `fm-friend-visits:${userId ?? ''}`;
function readVisits(userId?: string | null): Record<string, number> {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(visitsKey(userId)) || '{}');
    return stored && typeof stored === 'object' ? stored as Record<string, number> : {};
  } catch { return {}; }
}

function Poster({ movie }: { movie: Movie }) {
  if (!movie.poster_path) return <span className="flex h-full items-center justify-center p-2 text-center text-xs font-semibold text-sky-100/75">{movie.title}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={movie.poster_path.startsWith('/') ? `https://image.tmdb.org/t/p/w342${movie.poster_path}` : movie.poster_path} alt="" loading="lazy" className="h-full w-full object-cover" />;
}

const firstName = (name: string) => name.split(/\s+/)[0];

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
        <h2 className={sectionTitle}>{title}</h2>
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
            <button type="submit" className={softButton} disabled={state.busy || !query.trim()}>Zoek</button>
          </div>
        </form>

        {matches?.length === 0 && <p role="status" className="text-sm text-sky-100/80">Geen gebruikers gevonden.{query.trim().length < 3 && ' Bij een korte naam moet je de hele naam precies intypen.'}</p>}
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

  // Laatst beoordeeld: één bericht per vriend per dag.
  const [feedLimit, setFeedLimit] = useState(FEED_PAGE);
  const feed = useMemo(() => buildFriendPosts(allFriendRows.filter((row) =>
    !onlyUnseen || (!watchedSet.has(row.movie_id) && myRatings[row.movie_id] === undefined))),
  [allFriendRows, onlyUnseen, watchedSet, myRatings]);
  const visibleFeed = activeFriendId ? [] : feed.slice(0, feedLimit);

  const [visits, setVisits] = useState<Record<string, number>>(() => readVisits(currentUserId));
  const [openedAt] = useState(() => Date.now());
  const hasNews = (id: string) => {
    const latest = Date.parse(insights.get(id)?.latest?.createdAt || '');
    return latest > openedAt - NEWS_DAYS * 86_400_000 && latest > (visits[id] ?? 0);
  };

  // Vriendenrij: eventueel gefilterd op naam.
  const [friendQuery, setFriendQuery] = useState('');

  // Emoji's bij cijfers; null zolang de database dit nog niet kent.
  const { reactions, error: reactionError, react } = useRatingReactions(currentUserId);
  const received = useMemo(() => reactions && currentUserId ? recentlyReceived(reactions, currentUserId, NEWS_DAYS, RECEIVED_LINES) : [], [reactions, currentUserId]);

  const getMovie = useMovieMetadata(
    [
      ...received.map((item) => item.movieId),
      ...picks.map((pick) => pick.movieId),
      ...visibleFeed.flatMap((post) => post.films.slice(0, POST_FILMS).map((film) => film.movieId)),
      ...visibleGridRows.map((row) => row.movie_id),
    ],
    allMovies,
  );

  // Niveau in het filmpaspoort van deze vriend, berekend uit alle films met een cijfer. Pas tonen als alle filmgegevens
  // er zijn, anders loopt het niveau zichtbaar op.
  const friendFilms = useMovieMetadataState(activeFriendId ? friendRows.map((row) => row.movie_id) : EMPTY_MOVIE_IDS, allMovies);
  const friendStamps = activeFriendId && !friendsLoading && !friendFilms.loading
    ? countEarned(buildStamps(
        friendRows.flatMap((row) => friendFilms.getMovie(row.movie_id) ?? []),
        Object.fromEntries(friendRows.map((row) => [row.movie_id, row.rating])),
        {},
        // Hoeveel vrienden iemand heeft weten we niet, maar jij bent er in elk geval één.
        1,
      ))
    : null;

  const selectFriend = (id: string) => {
    if (id !== 'all') {
      const next = { ...visits, [id]: Date.parse(insights.get(id)?.latest?.createdAt || '') || 0 };
      setVisits(next);
      try { window.localStorage.setItem(visitsKey(currentUserId), JSON.stringify(next)); } catch { /* dan blijft de ring staan */ }
    }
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

  const namedReactions = (friendId: string, movieId: number): NamedReaction[] => reactionsOn(reactions ?? [], friendId, movieId)
    .map((reaction) => ({ name: nameOf(reaction.userId), emoji: reaction.emoji, mine: reaction.userId === currentUserId }));
  const emojiButton = (friendId: string, movie: Movie) => reactions && (
    <RatingReactions reactions={namedReactions(friendId, movie.id)} friendName={nameOf(friendId)} movieTitle={movie.title} onReact={(emoji) => void react(friendId, movie.id, emoji, movie.title)} />
  );

  const spotlight = spotlightMovie && spotlightActivity && (
    <HeroSpotlight
      movie={spotlightMovie}
      friendActivity={spotlightActivity}
      friendAction={spotlightActivity.friendId ? <>{emojiButton(String(spotlightActivity.friendId), spotlightMovie)}{reactButton(String(spotlightActivity.friendId), spotlightMovie)}</> : undefined}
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
    const average = friendRows.length ? friendRows.reduce((sum, row) => sum + row.rating, 0) / friendRows.length : null;
    const fanCount = friendRows.filter((row) => row.rating >= RECOMMEND_FROM).length;
    const ratedCount = insight?.ratedCount ?? 0;
    const stats = [
      `${ratedCount} ${ratedCount === 1 ? 'film' : 'films'} gekeken`,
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
              <p className="mt-2 inline-flex flex-wrap items-center gap-x-1.5 rounded-full bg-[#f4ead3] px-3 py-1 text-sm text-[#3d3423]">
                {friendStamps === null ? 'Filmpaspoort laden…' : (
                  <><span aria-hidden="true">🎟️</span><strong className="font-black">{passportRank(friendStamps).name}</strong><span>· {friendStamps} {friendStamps === 1 ? 'stempel' : 'stempels'}</span></>
                )}
              </p>
              {!friendsLoading && match === null && <p className="mt-2 text-sm text-sky-100/80">Vanaf {MIN_SHARED_FOR_MATCH} films die jullie allebei zagen, zie je jullie smaakmatch.</p>}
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

  // Eén rustige rij gezichten op de telefoon; op een groot scherm staat dezelfde lijst rechts naast de films.
  const friendSearch = sortedFriends.length > SEARCH_FROM && (
    <input
      type="search"
      value={friendQuery}
      onChange={(event) => setFriendQuery(event.target.value)}
      placeholder="Zoek een vriend"
      aria-label="Zoek in je vrienden"
      className="w-full rounded-full bg-[#10283e] px-4 py-2 text-base text-white placeholder:text-sky-100/60 focus:outline-2 focus:outline-sky-300 lg:text-sm"
    />
  );
  const noFriendFound = foundFriends.length === 0 && <p role="status" className="text-sm text-sky-100/80">Geen vriend gevonden met die naam.</p>;
  const friendLabel = (id: string, name: string) => `Profiel van ${name} openen${hasNews(id) ? ', beoordeelde iets nieuws' : ''}`;

  const friendFaces = (
    <section aria-label="Jouw vrienden" className="min-w-0 space-y-3 lg:hidden">
      {friendSearch}
      <ul className="-mx-4 flex gap-3 overflow-x-auto overscroll-x-contain px-4 pb-1 pt-2 [scrollbar-width:none]">
        {[...foundFriends].sort((a, b) => Number(hasNews(b.id)) - Number(hasNews(a.id))).map((friend) => (
          <li key={friend.id} className="shrink-0">
            <button type="button" onClick={() => selectFriend(friend.id)} aria-label={friendLabel(friend.id, friend.name)} className="flex w-[4.5rem] flex-col items-center gap-2.5 rounded-2xl text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">
              <FilmAvatar avatarId={friendAvatars[friend.id]} name={friend.name} seed={friend.id} className={`h-[3.75rem] w-[3.75rem] shrink-0 text-xl ${hasNews(friend.id) ? NEWS_RING : ''}`} />
              <strong className="w-full break-words text-[0.8125rem] font-bold leading-tight text-white">{friend.name}</strong>
            </button>
          </li>
        ))}
      </ul>
      {noFriendFound}
    </section>
  );

  const friendSidebar = (
    <aside aria-label="Jouw vrienden" className="hidden space-y-3 lg:block">
      <h2 className={sectionTitle}>Jouw vrienden</h2>
      {friendSearch}
      <ul className="-mx-2 max-h-[max(16rem,calc(100vh-24rem))] space-y-1 overflow-y-auto overscroll-y-contain py-1 [scrollbar-color:rgba(96,165,250,0.3)_transparent] [scrollbar-width:thin]">
        {foundFriends.map((friend) => {
          const insight = insights.get(friend.id);
          const match = insight?.tasteMatch ?? null;
          const count = insight?.ratedCount ?? 0;
          return (
            <li key={friend.id}>
              <button type="button" onClick={() => selectFriend(friend.id)} aria-label={friendLabel(friend.id, friend.name)} className="flex w-full items-center gap-3.5 rounded-2xl px-3 py-2 text-left transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300">
                <FilmAvatar avatarId={friendAvatars[friend.id]} name={friend.name} seed={friend.id} className={`h-10 w-10 shrink-0 text-base ${hasNews(friend.id) ? NEWS_RING : ''}`} />
                <strong className="min-w-0 flex-1 break-words text-[0.9375rem] font-bold leading-tight text-white">{friend.name}</strong>
                <span className="shrink-0 text-[0.8125rem] font-semibold text-sky-100/75">
                  {friendsLoading ? '…' : match !== null ? `${match}% match` : `${count} ${count === 1 ? 'film' : 'films'}`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {noFriendFound}
      {onWatchTogether && <button type="button" onClick={() => onWatchTogether('')} className={`${primaryButton} w-full`}>Samen een film kiezen</button>}
    </aside>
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
              friendRating={{ name: firstName(nameOf(fan.friendId)), rating: fan.rating }}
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

  // Wat andere vrienden van dezelfde film vonden.
  const otherRaters = (friendId: string, movieId: number) => {
    const others = allFriendRows.filter((row, index, rows) => row.movie_id === movieId && row.user_id !== friendId
      && rows.findIndex((item) => item.movie_id === movieId && item.user_id === row.user_id) === index);
    if (!others.length) return null;
    const [first] = others;
    const average = others.reduce((sum, row) => sum + row.rating, 0) / others.length;
    return (
      <p className="mt-3 flex items-center gap-2 text-[0.8125rem] text-sky-100/90">
        <FilmAvatar avatarId={friendAvatars[first.user_id]} name={nameOf(first.user_id)} seed={first.user_id} className="h-6 w-6 shrink-0 text-[10px]" />
        <span>{others.length === 1 ? `${nameOf(first.user_id)} gaf een ${formatRating(first.rating)}` : `${others.length} andere vrienden gaven gemiddeld een ${formatRating(average)}`}</span>
      </p>
    );
  };

  // Eén film in een bericht: poster met alles wat je wilt weten ernaast.
  const singleFilm = (post: FriendPost, movieId: number, rating: number) => {
    const movie = getMovie(movieId);
    if (!movie) return <div aria-hidden="true" className="aspect-[2/3] w-24 animate-pulse rounded-2xl bg-[#244967]/70 sm:w-32" />;
    const name = nameOf(post.friendId);
    const seen = watchedSet.has(movieId) || myRatings[movieId] !== undefined;
    const onWatchlist = myWatchlistIds.includes(movieId);
    const open = () => openFromRow(post.friendId, movieId, rating, movie, post.createdAt);
    return (
      <div className="flex gap-3.5 sm:gap-[1.125rem]">
        <button type="button" onClick={open} aria-label={`${movie.title} openen`} className="relative aspect-[2/3] w-24 shrink-0 self-start overflow-hidden rounded-2xl bg-[#10283e] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 sm:w-32">
          <Poster movie={movie} />
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="text-lg font-extrabold leading-tight tracking-[-0.02em] text-white sm:text-xl">
            <button type="button" onClick={open} className="break-words rounded text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">{movie.title}</button>
          </h3>
          <p className="mt-1 text-sm text-sky-100/75">{[movie.release_date?.slice(0, 4), movie.genres?.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</p>
          <div className="relative mt-3 flex items-center gap-2 text-sm text-sky-50">
            <span className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg px-1.5 text-base font-black ${ratingColors(rating)}`}>{formatRating(rating)}</span>
            <span className="min-w-0 break-words max-sm:mr-auto sm:mr-1">van {name}</span>
            {emojiButton(post.friendId, movie)}
          </div>
          {seen && <p className="mt-2 text-sm text-sky-100/75">{myRatings[movieId] !== undefined ? `Jij gaf een ${formatRating(myRatings[movieId])}` : 'Jij hebt deze film gezien'}</p>}
          {otherRaters(post.friendId, movieId)}
          <div className="mt-auto flex flex-wrap gap-1.5 pt-3.5 sm:gap-2">
            {!seen && (
              <button type="button" onClick={() => onToggleWatchlist(movie)} aria-pressed={onWatchlist} aria-label={`${movie.title} op je watchlist`} className={`${onWatchlist ? chosen : 'bg-rose-500 text-white hover:bg-rose-400'} ${pillButton} min-h-10 max-sm:px-2.5 max-sm:text-[0.8125rem]`}>
                <Icon name="bookmark" filled={onWatchlist} className="h-4 w-4" />Watchlist
              </button>
            )}
            {onOpenChat && <div>{reactButton(post.friendId, movie)}</div>}
          </div>
        </div>
      </div>
    );
  };

  // Meer films op één dag: een rij posters met alleen het cijfer. Tik op een film voor de rest.
  const filmRow = (post: FriendPost) => (
    <ul className="-mx-4 flex gap-3 overflow-x-auto overscroll-x-contain px-4 pb-1 pt-1 sm:-mx-5 sm:px-5 [scrollbar-color:rgba(96,165,250,0.3)_transparent] [scrollbar-width:thin] max-sm:[scrollbar-width:none]">
      {post.films.slice(0, POST_FILMS).map(({ movieId, rating }) => {
        const movie = getMovie(movieId);
        return (
          <li key={movieId} className="w-28 shrink-0">
            {movie ? (
              <button type="button" onClick={() => openFromRow(post.friendId, movieId, rating, movie, post.createdAt)} aria-label={`${movie.title}, ${nameOf(post.friendId)} gaf een ${formatRating(rating)}`} className="group w-full rounded-xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300">
                <span className="relative block aspect-[2/3] overflow-hidden rounded-xl bg-[#10283e] transition group-hover:brightness-110">
                  <Poster movie={movie} />
                  <span className={`absolute right-1.5 top-1.5 flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-sm font-black ${ratingColors(rating)}`}>{formatRating(rating)}</span>
                  <ReactionLabel reactions={namedReactions(post.friendId, movieId)} />
                </span>
                <span className="mt-1.5 line-clamp-2 text-[0.8125rem] font-semibold leading-tight text-white">{movie.title}</span>
              </button>
            ) : <div aria-hidden="true" className="aspect-[2/3] animate-pulse rounded-xl bg-[#244967]/70" />}
          </li>
        );
      })}
      {post.films.length > POST_FILMS && (
        <li className="w-28 shrink-0">
          <button type="button" onClick={() => selectFriend(post.friendId)} className="flex aspect-[2/3] w-full items-center justify-center rounded-xl bg-white/10 px-2 text-center text-sm font-bold text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">
            Nog {post.films.length - POST_FILMS} {post.films.length - POST_FILMS === 1 ? 'film' : 'films'}
          </button>
        </li>
      )}
    </ul>
  );

  const timeline = (
    <section aria-labelledby="tijdlijn-titel" className="min-w-0 space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="tijdlijn-titel" className={sectionTitle}>Laatst beoordeeld</h2>
        <button
          type="button"
          onClick={() => { setOnlyUnseen((current) => !current); setFeedLimit(FEED_PAGE); }}
          aria-pressed={onlyUnseen}
          className={`${pillButton} text-[0.8125rem] ${onlyUnseen ? 'bg-[#f1f5f9] text-[#173553]' : 'bg-white/10 text-white hover:bg-white/20'}`}
        >
          Nog niet gezien
        </button>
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
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3.5 min-[1400px]:grid-cols-2 min-[1400px]:gap-4 min-[2200px]:grid-cols-3">
            {visibleFeed.map((post) => {
              const name = nameOf(post.friendId);
              const minutes = minutesSince(post.createdAt);
              return (
                <li key={post.key} className="min-w-0 rounded-[1.375rem] bg-[#1b4163]/70 p-4 sm:p-5">
                  <button type="button" onClick={() => selectFriend(post.friendId)} aria-label={`Profiel van ${name} openen`} className="mb-3.5 flex max-w-full items-center gap-3 rounded-2xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300">
                    <FilmAvatar avatarId={friendAvatars[post.friendId]} name={name} seed={post.friendId} className="h-11 w-11 shrink-0 text-base" />
                    <span className="min-w-0">
                      <span className="block break-words text-[0.9375rem] leading-tight text-sky-100"><strong className="font-extrabold text-white">{name}</strong> beoordeelde {post.films.length === 1 ? 'een film' : `${post.films.length} films`}</span>
                      {minutes !== null && <span className="mt-1 block text-[0.8125rem] text-sky-100/75">{formatElapsedTime(minutes)}</span>}
                    </span>
                  </button>
                  {post.films.length === 1 ? singleFilm(post, post.films[0].movieId, post.films[0].rating) : filmRow(post)}
                </li>
              );
            })}
          </ul>
          {feed.length > visibleFeed.length && (
            <div className="flex justify-center pt-1">
              <button type="button" className={softButton} onClick={() => setFeedLimit((limit) => limit + FEED_PAGE)}>Toon meer</button>
            </div>
          )}
        </>
      )}
    </section>
  );

  // Wat vrienden van jouw cijfers vonden: een paar rustige regels, na een week vanzelf weg.
  const receivedLines = received.flatMap(({ movieId, reactions: given }) => {
    const title = getMovie(movieId)?.title;
    if (!title) return [];
    const symbols = [...new Set(given.map((reaction) => reactionFor(reaction.emoji)?.symbol))].join('');
    const rating = myRatings[movieId];
    const text = <><strong className="font-bold text-white">{joinNames(given.map((reaction) => nameOf(reaction.userId)))}</strong> {given.length === 1 ? 'reageerde' : 'reageerden'} op {rating === undefined ? 'jouw cijfer' : `jouw ${formatRating(rating)}`} voor {title}</>;
    return [
      <li key={movieId} className="flex items-start gap-2.5 text-[0.9375rem] leading-snug text-sky-100">
        <span className="shrink-0">{symbols}</span>
        {onOpenChat
          ? <button type="button" onClick={() => onOpenChat(given[0].userId, movieId)} className="min-w-0 rounded text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">{text}</button>
          : <span className="min-w-0">{text}</span>}
      </li>,
    ];
  });

  if (!currentUserId) {
    return (
      <div className="space-y-6 pb-6 text-sky-50">
        {spotlight}
        {!spotlightMovie && (
          <header>
            <h1 className={pageTitle}>Vrienden</h1>
            <p className="mt-1 text-sm text-sky-100/85 sm:text-base">Welke films je vrienden onlangs beoordeelden en welk cijfer ze gaven.</p>
          </header>
        )}
        {timeline}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-6 text-sky-50">
      {!activeFriend && (
        <header className="flex items-center justify-between gap-4">
          <h1 className={pageTitle}>Vrienden</h1>
          <button type="button" onClick={() => setAddOpen(true)} className={softButton}>
            <span aria-hidden="true" className="text-base leading-none">+</span> Vriend toevoegen
          </button>
        </header>
      )}

      <RequestsBanner state={requestsState} />

      {!activeFriend && receivedLines.length > 0 && <ul aria-label="Emoji's op jouw cijfers" className="space-y-2">{receivedLines}</ul>}
      {reactionError && <p role="alert" className="text-sm text-rose-200">{reactionError}</p>}

      {friends.length === 0 ? (
        <section aria-labelledby="stappen-titel" className={`${panel} space-y-5 p-6`}>
          <div id="stappen-titel"><SectionTitle title="Zo werkt FilmMatch met vrienden" /></div>
          <ol className="grid gap-6 sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <Icon name={step.icon} className="h-8 w-8 text-rose-300" />
                <p className="mt-3 text-sm font-semibold text-rose-300">Stap {index + 1}</p>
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
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
              {friendFaces}
              {timeline}
              {friendSidebar}
            </div>
          )}
        </>
      )}

      <AddFriendDialog open={addOpen} onClose={closeAdd} state={requestsState} friends={friends} currentUserName={currentUserName} />
    </div>
  );
}
