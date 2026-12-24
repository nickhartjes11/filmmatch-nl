'use client';

import { useCallback, useRef, type PointerEvent } from 'react';
import { REACTIONS, reactionFor, type ChatMessage, type MessageReaction, type ReactionId } from '../lib/chat/chat';

const LONG_PRESS_MS = 450;
const DOUBLE_TAP_MS = 320;
// Zoveel mag je vinger bewegen; daarboven ben je aan het scrollen.
const MOVE_LIMIT = 10;

// Na ingedrukt houden kan het gesprek opschuiven, en ligt je vinger bij het loslaten op iets anders.
// Dat loslaten mag nergens als tik tellen.
function ignoreNextClick() {
  const ignore = (event: MouseEvent) => { event.stopPropagation(); event.preventDefault(); };
  const release = () => {
    document.removeEventListener('pointerup', release);
    document.removeEventListener('pointercancel', release);
    setTimeout(() => document.removeEventListener('click', ignore, true), 80);
  };
  document.addEventListener('click', ignore, true);
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', release);
}

interface ChatBubbleProps {
  message: ChatMessage;
  friendName: string;
  reactions: MessageReaction[];
  // Uit bij een blokkade, bij een bericht dat nog verstuurd wordt en zolang de database dit niet kent.
  canReact: boolean;
  pickerOpen: boolean;
  onOpenPicker: () => void;
  onReact: (reaction: ReactionId | null) => void;
}

// Eén bericht. Ingedrukt houden (of het knopje op de computer) opent de emoji's, dubbeltikken geeft een hartje.
export default function ChatBubble({ message, friendName, reactions, canReact, pickerOpen, onOpenPicker, onReact }: ChatBubbleProps) {
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const longPressed = useRef(false);
  const lastTap = useRef(0);
  const mine = reactions.find((reaction) => reaction.mine)?.emoji ?? null;

  const cancelPress = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  const startPress = (event: PointerEvent) => {
    longPressed.current = false;
    if (!canReact || event.pointerType === 'mouse') return;
    cancelPress();
    press.current = {
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => { press.current = null; longPressed.current = true; ignoreNextClick(); onOpenPicker(); }, LONG_PRESS_MS),
    };
  };
  const movePress = (event: PointerEvent) => {
    if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > MOVE_LIMIT) cancelPress();
  };
  const tap = (time: number) => {
    if (!canReact || longPressed.current) return;
    if (time - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      onReact(mine === 'heart' ? null : 'heart');
    } else lastTap.current = time;
  };
  const showPicker = useCallback((element: HTMLDivElement | null) => { element?.scrollIntoView({ block: 'nearest' }); }, []);

  return (
    <div className={`group/bubble relative max-w-[84%] ${message.mine ? 'self-end' : 'self-start'} ${reactions.length ? 'mb-5' : ''}`}>
      <p
        onPointerDown={startPress}
        onPointerMove={movePress}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        onContextMenu={(event) => { if (longPressed.current || press.current) event.preventDefault(); }}
        onClick={(event) => tap(event.timeStamp)}
        className={`touch-manipulation whitespace-pre-wrap break-words px-4 py-2.5 text-[0.9375rem] leading-snug [overflow-wrap:anywhere] ${canReact ? 'pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]' : ''} ${message.mine ? 'rounded-[1.25rem_1.25rem_.35rem_1.25rem] bg-[#e11d48] text-white' : 'rounded-[1.25rem_1.25rem_1.25rem_.35rem] bg-[#2a5578]'} ${message.createdAt ? '' : 'opacity-60'}`}
      >
        <span className="sr-only">{message.mine ? 'Jij: ' : `${friendName}: `}</span>{message.body}
      </p>

      {canReact && (
        <button
          type="button"
          data-reaction-toggle
          onClick={onOpenPicker}
          aria-label="Reageer met een emoji"
          aria-expanded={pickerOpen}
          className={`absolute top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-[#10283e] text-sky-100 opacity-0 transition hover:text-white focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 group-hover/bubble:opacity-100 pointer-coarse:pointer-events-none pointer-coarse:group-hover/bubble:opacity-0 ${message.mine ? '-left-10' : '-right-10'}`}
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M8.5 14c.8 1.4 2 2.1 3.5 2.1s2.7-.7 3.5-2.1M9 9.5v.01M15 9.5v.01" /></svg>
        </button>
      )}

      {reactions.length > 0 && (
        <button
          type="button"
          data-reaction-toggle
          disabled={!canReact}
          onClick={() => { if (mine) onReact(null); else onOpenPicker(); }}
          aria-label={`${reactions.map((reaction) => `${reaction.mine ? 'Jij' : friendName}: ${reactionFor(reaction.emoji)?.label ?? ''}`).join(', ')}.${mine ? ' Tik om je emoji weg te halen' : ''}`}
          className={`absolute -bottom-[1.2rem] flex h-[1.625rem] items-center gap-0.5 rounded-full bg-[#10283e] px-2 text-sm leading-none ring-2 ring-[#1a4061] before:absolute before:-inset-x-2 before:-bottom-2.5 before:top-0 before:content-[''] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${message.mine ? 'right-2' : 'left-2'}`}
        >
          {reactions.map((reaction) => <span key={reaction.mine ? 'ik' : 'vriend'} aria-hidden="true">{reactionFor(reaction.emoji)?.symbol}</span>)}
        </button>
      )}

      {pickerOpen && (
        <div
          ref={showPicker}
          data-reaction-picker
          role="group"
          aria-label="Kies een emoji"
          className={`absolute bottom-[calc(100%+.375rem)] z-10 flex scroll-my-3 gap-0.5 rounded-full bg-[#10283e] p-1 shadow-[0_16px_36px_-8px_rgba(0,0,0,.8)] ring-1 ring-white/15 ${message.mine ? 'right-0' : 'left-0'}`}
        >
          {REACTIONS.map((reaction) => (
            <button
              key={reaction.id}
              type="button"
              aria-label={reaction.label}
              aria-pressed={mine === reaction.id}
              onClick={() => onReact(mine === reaction.id ? null : reaction.id)}
              className={`flex h-11 w-11 items-center justify-center rounded-full text-2xl leading-none transition hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${mine === reaction.id ? 'bg-white/20' : 'hover:bg-white/10'}`}
            >
              <span aria-hidden="true">{reaction.symbol}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
