'use client';

import { useEffect, useRef, useState } from 'react';
import { REACTIONS, reactionFor, type ReactionId } from '../lib/chat/chat';

export interface NamedReaction { name: string; emoji: ReactionId; mine: boolean }

const symbols = (reactions: readonly NamedReaction[]) => [...new Set(reactions.map((reaction) => reactionFor(reaction.emoji)?.symbol))].slice(0, 3).join('');
const summary = (reactions: readonly NamedReaction[]) => reactions.map((reaction) => `${reaction.mine ? 'Jij' : reaction.name} ${reactionFor(reaction.emoji)?.symbol}`).join(' · ');

// Klein labeltje op een poster: alleen kijken, reageren doe je als de film open is.
export function ReactionLabel({ reactions }: { reactions: readonly NamedReaction[] }) {
  if (!reactions.length) return null;
  return (
    <span className="absolute bottom-1.5 left-1.5 flex h-7 items-center rounded-full bg-[#10283e]/90 px-2 text-sm leading-none">
      <span className="sr-only">Emoji&rsquo;s: </span>{symbols(reactions)}
    </span>
  );
}

// Eén knopje bij het cijfer van een vriend. De emoji's komen pas tevoorschijn als je erop tikt.
// Zet dit in een element met "relative": het keuzebalkje lijnt daarop uit.
export default function RatingReactions({ reactions, friendName, movieTitle, onReact }: {
  reactions: readonly NamedReaction[];
  friendName: string;
  movieTitle: string;
  onReact: (emoji: ReactionId | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const mine = reactions.find((reaction) => reaction.mine)?.emoji ?? null;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <span ref={root} className="inline-flex shrink-0">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label={`Emoji geven aan ${friendName} voor ${movieTitle}${reactions.length ? `. Nu: ${summary(reactions)}` : ''}`}
        className={`flex h-10 min-w-10 shrink-0 items-center whitespace-nowrap justify-center gap-1.5 rounded-full px-2.5 text-lg leading-none transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${mine ? 'bg-white/20 text-white' : 'bg-white/10 text-sky-100 hover:bg-white/20 hover:text-white'}`}
      >
        {reactions.length ? (
          <>
            <span aria-hidden="true">{symbols(reactions)}</span>
            {reactions.length > 1 && <span aria-hidden="true" className="text-[0.8125rem] font-bold">{reactions.length}</span>}
          </>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M8.5 14c.8 1.4 2 2.1 3.5 2.1s2.7-.7 3.5-2.1M9 9.5v.01M15 9.5v.01" /></svg>
        )}
      </button>
      {open && (
        <span role="group" aria-label="Kies een emoji" className="absolute bottom-[calc(100%+.5rem)] right-0 z-20 block w-max rounded-[1.625rem] bg-[#10283e] p-1 shadow-[0_16px_36px_-8px_rgba(0,0,0,.8)] ring-1 ring-white/15 sm:left-0 sm:right-auto">
          <span className="flex">
            {REACTIONS.map((reaction) => (
              <button
                key={reaction.id}
                type="button"
                aria-label={reaction.label}
                aria-pressed={mine === reaction.id}
                onClick={() => { setOpen(false); button.current?.focus(); onReact(mine === reaction.id ? null : reaction.id); }}
                className={`flex h-11 w-11 items-center justify-center rounded-full text-2xl leading-none transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${mine === reaction.id ? 'bg-white/20' : 'hover:bg-white/10'}`}
              >
                <span aria-hidden="true">{reaction.symbol}</span>
              </button>
            ))}
          </span>
          {reactions.length > 0 && <span className="block max-w-[16.5rem] px-3 pb-2 pt-1 text-xs leading-relaxed text-sky-100/85">{summary(reactions)}</span>}
        </span>
      )}
    </span>
  );
}
