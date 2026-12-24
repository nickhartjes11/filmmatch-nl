'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import ChatBubble from './ChatBubble';
import FilmAvatar from './FilmAvatar';
import Icon from './Icon';
import type { Movie } from './types';
import { formatClock, formatDay, groupReactions, MAX_MESSAGE_LENGTH, withMyReaction, type ChatMessage, type MessageReaction, type ReactionId } from '../lib/chat/chat';
import { formatRating, useMovieMetadata } from '../lib/friends/useFriendData';
import { createSupabaseBrowserClient } from '../lib/supabase/client';

const POLL_MS = 5_000;
const QUICK_REPLIES = ['Is die echt zo goed?', 'Wil ik ook zien!', 'Eens!', 'Vond ik matig'];

interface ChatDialogProps {
  friend: { id: string; name: string; avatarId?: string };
  movieId: number;
  allMovies: Movie[];
  friendRating: number | null;
  myRating: number | null;
  watched: boolean;
  onWatchlist: boolean;
  muted: boolean;
  blocked: boolean;
  // Er ligt een ander venster bovenop (cijfer geven): Escape is dan niet voor dit gesprek.
  covered: boolean;
  onToggleWatchlist: (movie: Movie) => void;
  onRate: (movie: Movie) => void;
  onChanged: () => void;
  onSent: () => void;
  onClose: () => void;
}

interface PendingMessage { key: number; body: string }

function ratingColors(rating: number) {
  if (rating < 5.5) return 'bg-rose-500 text-white';
  return rating >= 8 ? 'bg-emerald-400 text-emerald-950' : 'bg-amber-300 text-amber-950';
}

const chip = 'inline-flex min-h-10 items-center gap-1.5 rounded-full border border-sky-100/25 px-3.5 text-[0.8125rem] font-semibold text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-60';
const roundButton = 'flex h-10 w-10 items-center justify-center rounded-full bg-[#0b1d30]/70 text-white transition hover:bg-[#0b1d30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300';

// Privégesprek met één vriend over één film. Op een telefoon vult het het hele scherm.
export default function ChatDialog({
  friend, movieId, allMovies, friendRating, myRating, watched, onWatchlist, muted, blocked, covered,
  onToggleWatchlist, onRate, onChanged, onSent, onClose,
}: ChatDialogProps) {
  const movie = useMovieMetadata([movieId], allMovies)(movieId);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  // null zolang de database nog geen emoji's kent (message-reactions.sql).
  const [reactions, setReactions] = useState<Record<number, MessageReaction[]> | null>(null);
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [menu, setMenu] = useState<'closed' | 'open' | 'delete' | 'block'>('closed');
  const [viewport, setViewport] = useState<{ height: number; top: number } | null>(null);
  const panel = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const lastRead = useRef(0);
  const nextKey = useRef(1);
  const deleted = useRef(false);
  // Telt je eigen emoji-wijzigingen, zodat een oudere keer verversen ze niet terugdraait.
  const reactionRevision = useRef(0);

  const load = useCallback(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    try {
      const revision = reactionRevision.current;
      const [{ data, error: loadError }, reactionResult] = await Promise.all([
        supabase.rpc('fm_chat_messages', { p_friend: friend.id, p_movie_id: movieId }),
        supabase.rpc('fm_chat_reactions', { p_friend: friend.id, p_movie_id: movieId }),
      ]);
      if (deleted.current) return;
      if (!reactionResult.error && revision === reactionRevision.current) {
        const grouped = groupReactions(Array.isArray(reactionResult.data) ? reactionResult.data : []);
        setReactions((current) => JSON.stringify(current) === JSON.stringify(grouped) ? current : grouped);
      }
      if (loadError) { setError('Berichten laden lukt nu niet. We proberen het zo opnieuw.'); return; }
      const rows: Array<{ id: number | string; mine: boolean; body: string; created_at: string }> = Array.isArray(data) ? data : [];
      const next = rows.map((row) => ({ id: Number(row.id), mine: row.mine, body: row.body, createdAt: row.created_at }));
      setError((current) => current.startsWith('Berichten laden') ? '' : current);
      setMessages((current) => current && current.length === next.length && current.at(-1)?.id === next.at(-1)?.id ? current : next);
      const newest = next.findLast((message) => !message.mine)?.id ?? 0;
      if (newest > lastRead.current) {
        const { error: readError } = await supabase.rpc('fm_mark_chat_read', { p_friend: friend.id, p_movie_id: movieId, p_up_to: newest });
        if (!readError) { lastRead.current = newest; onChanged(); }
      }
    } catch {
      setError('Berichten laden lukt nu niet. We proberen het zo opnieuw.');
    }
  }, [friend.id, movieId, onChanged]);

  // Openen, en daarna bijhouden zolang het gesprek in beeld is.
  useEffect(() => {
    const update = () => { if (document.visibilityState === 'visible') void load(); };
    const onPush = (event: MessageEvent) => { if (event.data?.type === 'filmmatch:push') update(); };
    update();
    const timer = setInterval(update, POLL_MS);
    document.addEventListener('visibilitychange', update);
    navigator.serviceWorker?.addEventListener('message', onPush);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      navigator.serviceWorker?.removeEventListener('message', onPush);
    };
  }, [load]);

  // Nieuwste bericht in beeld houden.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages, pending, viewport]);

  // Komt er onderaan een emoji bij, dan blijft die in beeld. Lees je iets terug, dan verschuift er niets.
  useEffect(() => {
    const element = list.current;
    if (element && element.scrollHeight - element.scrollTop - element.clientHeight < 60) element.scrollTo({ top: element.scrollHeight });
  }, [reactions]);

  // De pagina erachter staat stil, en de focus gaat terug naar waar je was.
  useEffect(() => {
    const before = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);

  // Op een iPhone schuift het toetsenbord over de pagina heen: het gesprek krijgt de ruimte die overblijft.
  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    const update = () => setViewport(window.innerWidth < 640 ? { height: visual.height, top: visual.offsetTop } : null);
    visual.addEventListener('resize', update);
    visual.addEventListener('scroll', update);
    return () => {
      visual.removeEventListener('resize', update);
      visual.removeEventListener('scroll', update);
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (covered) return;
      if (event.key === 'Escape') {
        if (pickerFor !== null) setPickerFor(null); else if (menu !== 'closed') setMenu('closed'); else onClose();
      }
      if (event.key === 'Tab' && panel.current) {
        const focusable = [...panel.current.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled)')];
        const first = focusable[0];
        const last = focusable.at(-1);
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [covered, menu, pickerFor, onClose]);

  const send = async (text: string) => {
    const body = text.trim();
    const supabase = createSupabaseBrowserClient();
    if (!body || !supabase) return;
    const key = nextKey.current++;
    setError('');
    setPending((current) => [...current, { key, body }]);
    let failure = '';
    try {
      const { data, error: sendError } = await supabase.rpc('fm_send_message', { p_friend: friend.id, p_movie_id: movieId, p_body: body });
      if (sendError) {
        failure = sendError.code === '54000' ? 'Even rustig aan: wacht een minuutje en probeer het opnieuw.'
          : sendError.code === '42501' ? `Je kunt ${friend.name} nu geen bericht sturen.`
          : 'Niet verstuurd. Controleer je internet en probeer het opnieuw.';
      } else {
        const id = Number(Array.isArray(data) ? data[0]?.id : NaN);
        if (Number.isSafeInteger(id)) {
          void fetch('/api/push/message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messageId: id, movieTitle: movie?.title ?? '' }), keepalive: true }).catch(() => {});
        }
        onSent();
        await load();
        onChanged();
      }
    } catch {
      failure = 'Niet verstuurd. Controleer je internet en probeer het opnieuw.';
    }
    setPending((current) => current.filter((item) => item.key !== key));
    if (failure) {
      setError(failure);
      // Je tekst gaat niet verloren.
      setDraft((current) => current || body);
    }
  };

  const react = async (messageId: number, emoji: ReactionId | null) => {
    setPickerFor(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const revision = ++reactionRevision.current;
    setReactions((current) => ({ ...current, [messageId]: withMyReaction(current?.[messageId], emoji) }));
    let failed = false;
    try {
      failed = Boolean((await supabase.rpc('fm_set_reaction', { p_message_id: messageId, p_emoji: emoji })).error);
    } catch { failed = true; }
    if (revision !== reactionRevision.current) return;
    // Alles wat vóór nu is opgevraagd, kan nog de oude stand hebben.
    reactionRevision.current++;
    setError(failed ? 'Je emoji is niet opgeslagen. Probeer het opnieuw.' : '');
    await load();
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!draft.trim()) return;
    void send(draft);
    setDraft('');
    input.current?.focus();
  };

  const change = async (name: 'fm_set_chat_muted' | 'fm_delete_chat' | 'fm_set_blocked', args: Record<string, unknown>) => {
    setMenu('closed');
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return false;
    try {
      const { error: changeError } = await supabase.rpc(name, args);
      if (!changeError) { setError(''); onChanged(); return true; }
    } catch { /* melding hieronder */ }
    setError('Dat is niet gelukt. Probeer het opnieuw.');
    return false;
  };
  const removeChat = async () => {
    deleted.current = true;
    if (await change('fm_delete_chat', { p_friend: friend.id, p_movie_id: movieId })) onClose();
    else deleted.current = false;
  };

  const title = movie?.title ?? 'Film';
  const empty = messages !== null && messages.length === 0 && pending.length === 0;
  const all = [...(messages ?? []), ...pending.map((item) => ({ id: -item.key, mine: true, body: item.body, createdAt: '' }))];
  const menuItem = 'flex w-full items-center rounded-xl px-3.5 py-3 text-left text-sm font-semibold transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300';

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[#071b2f]/80 backdrop-blur-sm sm:items-center sm:p-6" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-title"
        onPointerDown={(event) => {
          if (pickerFor !== null && event.target instanceof Element && !event.target.closest('[data-reaction-picker], [data-reaction-toggle]')) setPickerFor(null);
        }}
        style={viewport ? { height: viewport.height, top: viewport.top, bottom: 'auto' } : undefined}
        className="fixed inset-0 flex flex-col overflow-hidden bg-gradient-to-b from-[#1c4a6e] to-[#16304d] text-sky-50 outline-none sm:relative sm:inset-auto sm:h-[min(46rem,calc(100dvh-3rem))] sm:w-full sm:max-w-[28rem] sm:rounded-[1.75rem] sm:shadow-[0_40px_80px_-20px_rgba(0,0,0,.8)]"
      >
        <header className="relative shrink-0 border-b border-white/10">
          <div className="h-[clamp(5.5rem,20vh,10rem)] overflow-hidden [mask-image:linear-gradient(#000_40%,transparent)]">
            {movie?.backdrop_path && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`https://image.tmdb.org/t/p/w780${movie.backdrop_path}`} alt="" className="h-full w-full object-cover object-[center_25%]" />
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Gesprek sluiten" className={`${roundButton} absolute left-3 top-[calc(.75rem+env(safe-area-inset-top))]`}><Icon name="back" /></button>
          <button type="button" onClick={() => setMenu((current) => current === 'closed' ? 'open' : 'closed')} aria-label="Meer opties" aria-expanded={menu !== 'closed'} className={`${roundButton} absolute right-3 top-[calc(.75rem+env(safe-area-inset-top))]`}><Icon name="dots" /></button>

          {menu !== 'closed' && (
            <div className="absolute right-3 top-[calc(3.75rem+env(safe-area-inset-top))] z-20 w-72 rounded-2xl bg-[#10283e] p-1.5 shadow-[0_24px_48px_-12px_rgba(0,0,0,.8)] ring-1 ring-white/15">
              {menu === 'open' ? (
                <>
                  <button type="button" className={menuItem} onClick={() => void change('fm_set_chat_muted', { p_friend: friend.id, p_movie_id: movieId, p_muted: !muted })}>{muted ? 'Meldingen aanzetten' : 'Meldingen uitzetten'}</button>
                  {!empty && <button type="button" className={menuItem} onClick={() => setMenu('delete')}>Gesprek verwijderen</button>}
                  {blocked
                    ? <button type="button" className={menuItem} onClick={() => void change('fm_set_blocked', { p_person: friend.id, p_blocked: false })}>Blokkering opheffen</button>
                    : <button type="button" className={`${menuItem} text-rose-300`} onClick={() => setMenu('block')}>{friend.name} blokkeren</button>}
                </>
              ) : (
                <div className="space-y-3 p-2.5 text-sm">
                  <p className="leading-relaxed">{menu === 'delete'
                    ? `Het gesprek verdwijnt bij jou. ${friend.name} houdt de berichten, tot die ze ook verwijdert.`
                    : `Jij en ${friend.name} kunnen elkaar dan geen berichten meer sturen, over geen enkele film. Jullie blijven wel vrienden.`}</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { if (menu === 'delete') void removeChat(); else void change('fm_set_blocked', { p_person: friend.id, p_blocked: true }); }} className="min-h-10 flex-1 rounded-full bg-rose-500 px-3 font-bold text-white hover:bg-rose-400">{menu === 'delete' ? 'Verwijderen' : 'Blokkeren'}</button>
                    <button type="button" onClick={() => setMenu('closed')} className="min-h-10 flex-1 rounded-full bg-white/10 px-3 font-bold hover:bg-white/20">Annuleren</button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="relative -mt-14 flex items-end gap-3.5 px-4 pb-3.5">
            <div className="h-[6.25rem] w-[4.2rem] shrink-0 overflow-hidden rounded-xl bg-[#15354f] shadow-[0_14px_24px_-8px_rgba(0,0,0,.8)] ring-1 ring-white/15">
              {movie?.poster_path && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`https://image.tmdb.org/t/p/w185${movie.poster_path}`} alt="" className="h-full w-full object-cover" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="chat-title" className="truncate text-2xl font-black leading-tight tracking-[-0.03em] text-white">{title}<span className="sr-only">, gesprek met {friend.name}</span></h2>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] font-medium">
                <FilmAvatar avatarId={friend.avatarId} name={friend.name} seed={friend.id} className="h-6 w-6 text-[10px]" />
                <span className="max-w-32 truncate">{friend.name}</span>
                {friendRating !== null && <strong className={`rounded-lg px-1.5 py-0.5 text-sm font-black ${ratingColors(friendRating)}`}>{formatRating(friendRating)}</strong>}
                <span aria-hidden="true" className="text-sky-100/50">·</span>
                {myRating !== null
                  ? <span className="flex items-center gap-2">Jij <strong className={`rounded-lg px-1.5 py-0.5 text-sm font-black ${ratingColors(myRating)}`}>{formatRating(myRating)}</strong></span>
                  : <span className="text-sky-100/75">{watched ? 'Jij hebt hem gezien' : 'Jij nog niet gezien'}</span>}
              </p>
            </div>
          </div>
        </header>

        <div ref={list} role="log" aria-live="polite" aria-label="Berichten" className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain px-4 py-4">
          <p className="mb-2 flex items-center justify-center gap-1.5 text-xs text-sky-100/75"><Icon name="lock" className="h-3.5 w-3.5" />Tussen jou en {friend.name}{muted ? ' · meldingen uit' : ''}</p>
          {messages === null && !error && <p role="status" className="text-center text-sm text-sky-100/75">Laden…</p>}
          {all.map((message, index) => {
            const previous = all[index - 1];
            const next = all[index + 1];
            const newDay = message.createdAt && (!previous?.createdAt || formatDay(previous.createdAt) !== formatDay(message.createdAt));
            // Tijd alleen onder het laatste bericht van een reeksje van dezelfde persoon.
            const showTime = !next || next.mine !== message.mine || !next.createdAt || Date.parse(next.createdAt) - Date.parse(message.createdAt) > 5 * 60_000;
            return (
              <div key={message.id} className="flex flex-col">
                {newDay && <p className="my-2 text-center text-xs font-semibold text-sky-100/75">{formatDay(message.createdAt)}</p>}
                <ChatBubble
                  message={message}
                  friendName={friend.name}
                  reactions={reactions?.[message.id] ?? []}
                  canReact={reactions !== null && !blocked && message.id > 0}
                  pickerOpen={pickerFor === message.id}
                  onOpenPicker={() => setPickerFor((current) => current === message.id ? null : message.id)}
                  onReact={(emoji) => void react(message.id, emoji)}
                />
                {showTime && <span className={`mb-1.5 mt-1 px-1 text-[0.6875rem] text-sky-100/75 ${message.mine ? 'self-end' : 'self-start'}`}>{message.createdAt ? formatClock(message.createdAt) : 'Versturen…'}</span>}
              </div>
            );
          })}
        </div>

        <footer className="shrink-0 space-y-2.5 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2">
          {error && <p role="alert" className="rounded-xl bg-rose-500/20 px-3 py-2 text-sm text-rose-100">{error}</p>}
          {blocked ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#10283e] px-4 py-3 text-sm">
              <span>Je hebt {friend.name} geblokkeerd.</span>
              <button type="button" className={chip} onClick={() => void change('fm_set_blocked', { p_person: friend.id, p_blocked: false })}>Opheffen</button>
            </div>
          ) : (
            <>
              {empty && friendRating !== null ? (
                <div className="flex flex-wrap gap-2">
                  {QUICK_REPLIES.map((reply) => <button key={reply} type="button" className={chip} onClick={() => void send(reply)}>{reply}</button>)}
                </div>
              ) : movie && !watched && myRating === null && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" aria-pressed={onWatchlist} className={`${chip} ${onWatchlist ? 'border-transparent bg-amber-300/15 text-amber-200' : ''}`} onClick={() => onToggleWatchlist(movie)}><Icon name="bookmark" className="h-4 w-4" />{onWatchlist ? 'Op je watchlist' : 'Op watchlist'}</button>
                  <button type="button" className={chip} onClick={() => onRate(movie)}><Icon name="eye" className="h-4 w-4" />Al gezien</button>
                </div>
              )}
              <form onSubmit={submit} className="flex items-end gap-2 rounded-[1.6rem] bg-[#10283e] p-1.5 pl-4 focus-within:ring-2 focus-within:ring-sky-300/70">
                <textarea
                  ref={input}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); } }}
                  rows={1}
                  maxLength={MAX_MESSAGE_LENGTH}
                  enterKeyHint="send"
                  aria-label={`Bericht aan ${friend.name}`}
                  placeholder={`Bericht aan ${friend.name}…`}
                  className="field-sizing-content max-h-28 min-h-10 min-w-0 flex-1 resize-none bg-transparent py-2 text-base leading-6 text-white outline-none placeholder:text-sky-100/70"
                />
                <button type="submit" disabled={!draft.trim()} aria-label="Versturen" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-500 text-white transition hover:bg-rose-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:bg-white/10 disabled:text-sky-100/70"><Icon name="send" /></button>
              </form>
            </>
          )}
        </footer>
      </section>
    </div>
  );
}
