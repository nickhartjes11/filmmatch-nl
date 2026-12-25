'use client';

import { useId, useState } from 'react';
import FilmAvatar from './FilmAvatar';
import type { FriendMovieRating } from '../lib/friends/friendInsights';

const formatScore = (score: number) => String(Math.round(score * 10) / 10).replace('.', ',');
const LABEL = 'inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3.5 text-[0.8125rem] font-medium text-sky-50 backdrop-blur-md';

// Eén rustig label met wat je vrienden van de film vonden. Bij meer vrienden: tik erop en je ziet wie welk cijfer gaf.
export default function FriendScores({ friends, onOpen }: { friends: FriendMovieRating[]; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (!friends.length) return null;

  if (friends.length === 1) {
    const [friend] = friends;
    return (
      <div className="pt-1">
        <span className={LABEL}>
          <FilmAvatar avatarId={friend.avatarId} name={friend.name} seed={friend.id} className="h-6 w-6 shrink-0 text-[10px]" />
          <span>{friend.name} gaf een <strong className="font-black text-rose-300">{formatScore(friend.rating)}</strong></span>
        </span>
      </div>
    );
  }

  const average = friends.reduce((sum, friend) => sum + friend.rating, 0) / friends.length;
  return (
    <div className="pt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
        className={`${LABEL} relative transition-colors before:absolute before:-inset-y-1.5 before:inset-x-0 hover:bg-white/20`}
      >
        <span aria-hidden="true" className="flex shrink-0 -space-x-2 max-[359px]:[&>*:nth-child(3)]:hidden">
          {friends.slice(0, 3).map((friend) => (
            <FilmAvatar key={friend.id} avatarId={friend.avatarId} name={friend.name} seed={friend.id} className="h-6 w-6 shrink-0 text-[10px]" />
          ))}
        </span>
        <span className="whitespace-nowrap">{friends.length} vrienden · gemiddeld <strong className="font-black text-rose-300">{formatScore(average)}</strong></span>
        <svg aria-hidden="true" viewBox="0 0 12 12" className={`h-3 w-3 shrink-0 text-sky-100/70 transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <ul id={panelId} aria-label="Cijfers van je vrienden" tabIndex={friends.length > 5 ? 0 : undefined} className="mt-2 max-h-48 max-w-72 space-y-2 overflow-y-auto rounded-2xl bg-[#10283e]/85 px-4 py-3 text-sm text-sky-50 backdrop-blur-md">
          {friends.map((friend) => (
            <li key={friend.id} className="flex items-center gap-2.5">
              <FilmAvatar avatarId={friend.avatarId} name={friend.name} seed={friend.id} className="h-6 w-6 shrink-0 text-[10px]" />
              <span className="min-w-0 flex-1 truncate">{friend.name}</span>
              <strong className="font-black text-rose-300">{formatScore(friend.rating)}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
