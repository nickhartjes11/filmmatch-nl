'use client';

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import FilmAvatar from './FilmAvatar';
import ProfilePosters from './ProfilePosters';
import { useDialog } from './useDialog';
import styles from './Effects.module.css';
import { STAMP_GROUPS, almostEarned, collectedStamps, countAvailable, countEarned, passportRank, type Stamp, type StampGroup } from '../lib/filmmatch/stamps';

// Inktkleur per bladzijde van het paspoort.
const INK: Record<StampGroup, string> = { basis: '#b4233c', genres: '#1f5c94', tijdreis: '#8a5312', bijzonder: '#26734d' };
// Echte stempels staan nooit helemaal recht.
const TILTS = [-7, 4, -3, 8, -5, 3, 6, -8];

// "1 film", "5 films".
const SINGULAR: Record<string, string> = { films: 'film', cijfers: 'cijfer', vrienden: 'vriend', talen: 'taal', genres: 'genre', tienen: 'tien' };
const withUnit = (count: number, unit: string) => `${count} ${count === 1 ? SINGULAR[unit] ?? unit : unit}`;

// Zoveel stempels staan er open voordat je op "Toon alle" tikt.
const COLLECTED_PREVIEW = 16;

// Ronde stempel met de naam op de rand. Nog niet verdiend: alleen een vage omtrek.
export function StampMark({ stamp, step, tilt = 0, className = '' }: { stamp: Stamp; step: number; tilt?: number; className?: string }) {
  const id = useId();
  const earned = stamp.count >= step;
  const bottom = withUnit(step, stamp.unit);
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={className} style={{ color: earned ? INK[stamp.group] : '#a9c4d8', transform: `rotate(${earned ? tilt : 0}deg)` }}>
      <defs>
        <path id={`${id}-top`} d="M 17 60 A 43 43 0 0 1 103 60" />
        <path id={`${id}-bottom`} d="M 10.5 60 A 49.5 49.5 0 0 0 109.5 60" />
      </defs>
      <g fill="none" stroke="currentColor" opacity={earned ? 1 : 0.55}>
        <circle cx="60" cy="60" r="56" strokeWidth={earned ? 3.5 : 1.5} strokeDasharray={earned ? undefined : '4 4'} />
        {earned && <circle cx="60" cy="60" r="36" strokeWidth="1.5" />}
      </g>
      {earned && <circle cx="60" cy="60" r="36" fill="currentColor" opacity=".1" />}
      <g fill="currentColor" fontWeight="800" fontSize="11.5" letterSpacing="1" textAnchor="middle" opacity={earned ? 1 : 0.8}>
        <text><textPath href={`#${id}-top`} startOffset="50%">{stamp.name.toUpperCase()}</textPath></text>
        <text><textPath href={`#${id}-bottom`} startOffset="50%">{bottom.toUpperCase()}</textPath></text>
      </g>
      <text x="60" y="61" fontSize="34" textAnchor="middle" dominantBaseline="central" opacity={earned ? 1 : 0.3} style={earned ? undefined : { filter: 'grayscale(1)' }}>{stamp.emoji}</text>
    </svg>
  );
}

function Progress({ stamp }: { stamp: Stamp }) {
  if (stamp.next === null) return null;
  return (
    <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded-full bg-sky-100/15">
      <span className="block h-full rounded-full bg-rose-400" style={{ width: `${Math.min(100, (stamp.count / stamp.next) * 100)}%` }} />
    </span>
  );
}

// Tik op een stempel: heb je hem al of hoe verdien je hem, en welke films meetellen.
function StampDialog({ stamp, step, onClose, onSelectMovie }: { stamp: Stamp; step: number; onClose: () => void; onSelectMovie: (id: number) => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const earned = stamp.count >= step;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('keydown', closeOnEscape); previous?.focus(); };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#071b2f]/80 p-4 backdrop-blur-sm" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby={titleId} className="max-h-[88svh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border border-sky-200/25 bg-[#1b3b56] p-5 text-sky-50 shadow-2xl">
        <div className="flex items-start gap-4">
          <span className="shrink-0 rounded-2xl bg-[#f4ead3] p-2"><StampMark stamp={stamp} step={step} tilt={-6} className="h-24 w-24" /></span>
          <div className="min-w-0 flex-1 pt-1">
            <h2 id={titleId} className="text-xl font-black tracking-tight text-white">{stamp.name}</h2>
            {stamp.detail && <p className="text-sm text-sky-100/85">{stamp.detail}</p>}
            <p className="mt-1 text-sm font-semibold text-white">{stamp.goalFor(step)}.</p>
            {earned && <p className="mt-1 text-sm text-sky-100/85">Deze heb je! Je zit nu op {withUnit(stamp.count, stamp.unit)}.</p>}
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Sluiten" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sky-100 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-300">✕</button>
        </div>
        {!earned && stamp.next !== null && (
          <div className="space-y-1.5">
            <Progress stamp={stamp} />
            <p className="text-xs text-sky-100/80">{stamp.count} van {stamp.next}, nog {stamp.next - stamp.count} te gaan</p>
          </div>
        )}
        <ul aria-label="Alle stempels in deze reeks" className="flex flex-wrap gap-2">
          {stamp.steps.map((step) => {
            const done = stamp.count >= step;
            return <li key={step} className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${done ? 'bg-emerald-400 text-emerald-950' : 'border border-sky-200/25 text-sky-100/75'}`}>{step}{done && <><span aria-hidden="true"> ✓</span><span className="sr-only"> verdiend</span></>}</li>;
          })}
        </ul>
        {stamp.films.length > 0 && (
          <div>
            <h3 className="mb-1 text-sm font-bold">Deze films tellen mee</h3>
            <ProfilePosters films={stamp.films.slice(0, 30)} onSelect={onSelectMovie} />
          </div>
        )}
      </section>
    </div>
  );
}

interface StampPassportProps {
  stamps: Stamp[];
  displayName: string;
  avatarId: string | null;
  onSelectMovie: (id: number) => void;
}

export default function StampPassport({ stamps, displayName, avatarId, onSelectMovie }: StampPassportProps) {
  const [selected, setSelected] = useState<{ id: string; step: number } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [close] = useState(() => () => setSelected(null));
  const open = stamps.find((stamp) => stamp.id === selected?.id);
  const collected = collectedStamps(stamps);
  const earned = countEarned(stamps);
  const rank = passportRank(earned);
  const almost = almostEarned(stamps);

  return (
    <div className="space-y-4">
      <section aria-labelledby="passport-title" className="flex flex-col gap-5 rounded-2xl border border-amber-200/30 bg-gradient-to-br from-[#7d1d33] to-[#4c1226] p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <FilmAvatar avatarId={avatarId} name={displayName} className="h-16 w-16 shrink-0 border-2 border-amber-200/50 text-2xl" />
          <div className="min-w-0">
            <h2 id="passport-title" className="text-xs font-bold uppercase tracking-[.2em] text-amber-200">Filmpaspoort</h2>
            <p className="break-words text-xl font-black text-white">{rank.name}</p>
            <p className="text-sm text-amber-50/85">{rank.next ? `Nog ${rank.next.needed} ${rank.next.needed === 1 ? 'stempel' : 'stempels'} tot ${rank.next.name}` : 'Hoger dan dit kan niet!'}</p>
          </div>
        </div>
        <p className="shrink-0 text-amber-50/85"><strong className="text-4xl font-black tabular-nums text-white">{earned}</strong> van {countAvailable(stamps)} stempels</p>
      </section>

      {almost.length > 0 && (
        <section aria-labelledby="passport-almost" className="rounded-2xl border border-sky-200/20 bg-[#1b3b56] p-4 sm:p-5">
          <h2 id="passport-almost" className="mb-3 text-lg font-black tracking-tight">Bijna binnen</h2>
          <ul className="grid gap-2 md:grid-cols-3">
            {almost.map((stamp) => (
              <li key={stamp.id}>
                <button type="button" onClick={() => setSelected({ id: stamp.id, step: stamp.next! })} className="flex w-full items-center gap-3 rounded-xl bg-[#102d46] p-3 text-left transition hover:bg-[#15395a] focus-visible:outline-2 focus-visible:outline-sky-300">
                  <span aria-hidden="true" className="text-2xl leading-none">{stamp.emoji}</span>
                  <span className="min-w-0 flex-1 space-y-1.5">
                    <span className="block text-sm font-bold">{stamp.goal}</span>
                    <Progress stamp={stamp} />
                    <span className="block text-xs text-sky-100/80">Nog {stamp.next! - stamp.count} te gaan</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="passport-collected" className="rounded-2xl bg-[#f4ead3] p-4 text-[#3d3423] shadow-lg shadow-black/20 sm:p-5">
        <h2 id="passport-collected" className="mb-3 border-b border-dashed border-[#b9a981] pb-2 text-lg font-black tracking-tight">Jouw stempels</h2>
        {collected.length ? (
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8 lg:gap-3">
            {(showAll ? collected : collected.slice(0, COLLECTED_PREVIEW)).map(({ stamp, step }, index) => (
              <li key={stamp.id + step}>
                <button type="button" onClick={() => setSelected({ id: stamp.id, step })} aria-label={`${stamp.name}, ${withUnit(step, stamp.unit)}: verdiend`} className="group flex w-full justify-center rounded-xl p-0.5 focus-visible:outline-2 focus-visible:outline-[#1f5c94]">
                  <StampMark stamp={stamp} step={step} tilt={TILTS[index % TILTS.length]} className="h-auto w-full max-w-28 transition group-hover:scale-105 motion-reduce:transform-none" />
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm">Nog leeg. Geef een film die je zag een cijfer, dan krijg je je eerste stempel.</p>}
        {collected.length > COLLECTED_PREVIEW && (
          <button type="button" aria-expanded={showAll} onClick={() => setShowAll((value) => !value)} className="mx-auto mt-4 block min-h-11 rounded-full border border-[#b9a981] px-5 text-sm font-bold transition hover:bg-[#e8dbbb] focus-visible:outline-2 focus-visible:outline-[#1f5c94]">
            {showAll ? 'Toon minder' : `Toon alle ${collected.length} stempels`}
          </button>
        )}
      </section>

      <section aria-labelledby="passport-open" className="space-y-5 rounded-2xl border border-sky-200/20 bg-[#1b3b56] p-4 sm:p-5">
        <h2 id="passport-open" className="text-lg font-black tracking-tight">Nog te verdienen</h2>
        {STAMP_GROUPS.map((group) => {
          const page = stamps.filter((stamp) => stamp.group === group.id && stamp.next !== null);
          if (!page.length) return null;
          return (
            <div key={group.id}>
              <h3 className="mb-2 text-sm font-bold text-sky-100/85">{group.title}</h3>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {page.map((stamp) => (
                  <li key={stamp.id}>
                    <button
                      type="button"
                      onClick={() => setSelected({ id: stamp.id, step: stamp.next! })}
                      aria-label={`${stamp.name}: ${stamp.goal}. Je hebt er ${stamp.count} van ${stamp.next}`}
                      className="group flex h-full w-full flex-col items-center gap-1.5 rounded-xl bg-[#102d46] p-2.5 transition hover:bg-[#15395a] focus-visible:outline-2 focus-visible:outline-sky-300"
                    >
                      <StampMark stamp={stamp} step={stamp.next!} className="h-auto w-full max-w-24" />
                      <span className="w-full max-w-20"><Progress stamp={stamp} /></span>
                      <span className="text-xs font-semibold tabular-nums text-sky-100/85">{stamp.count} / {stamp.next}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
      {open && selected && <StampDialog stamp={open} step={selected.step} onClose={close} onSelectMovie={onSelectMovie} />}
    </div>
  );
}

// Zoveel stempels passen er naast elkaar op de bladzijde; de rest noemen we erbij.
const SHOWN_AT_ONCE = 2;
const FIRST_SLAM_MS = 800;
const SLAM_GAP_MS = 380;

// Nieuwe stempel verdiend: je paspoort gaat open en de stempel komt met een klap op het papier.
export function StampCelebration({ stamps, onOpen, onClose }: { stamps: Stamp[]; onOpen: () => void; onClose: () => void }) {
  const roomRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialog(roomRef, onClose);
  const shown = stamps.slice(0, SHOWN_AT_ONCE);
  const more = stamps.slice(SHOWN_AT_ONCE);

  // Tikje in je hand op telefoons die dat kunnen.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => { navigator.vibrate?.(35); }, FIRST_SLAM_MS + 280);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div ref={roomRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.stampRoom} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={styles.passport}>
        <div className={styles.page}>
          <h2 id={titleId} className="text-2xl font-black tracking-tight">{stamps.length === 1 ? 'Nieuwe stempel!' : `${stamps.length} nieuwe stempels!`}</h2>
          <div className={styles.stamps}>
            {shown.map((stamp, index) => {
              const delay = FIRST_SLAM_MS + index * SLAM_GAP_MS;
              return (
                <div key={stamp.id} className={styles.stampSlot} style={{ '--delay': `${delay}ms`, '--ink-delay': `${delay + 260}ms`, '--ink': INK[stamp.group] } as CSSProperties}>
                  {Array.from({ length: 12 }, (_, dot) => {
                    const angle = (dot / 12) * Math.PI * 2 + (dot % 3) * 0.2;
                    const distance = (shown.length > 1 ? 74 : 92) + ((dot * 17) % 22);
                    return <span key={dot} aria-hidden="true" className={styles.ink} style={{ '--dot': `${3 + ((dot * 5) % 7)}px`, '--to-x': `${Math.round(Math.cos(angle) * distance)}px`, '--to-y': `${Math.round(Math.sin(angle) * distance)}px` } as CSSProperties} />;
                  })}
                  <StampMark stamp={stamp} step={stamp.reached ?? stamp.steps[0]} tilt={index % 2 ? 6 : -8} />
                </div>
              );
            })}
          </div>
          <p className="text-sm font-semibold">{shown.map((stamp) => `${stamp.name}: ${withUnit(stamp.reached ?? stamp.steps[0], stamp.unit)}`).join(' en ')}</p>
          {more.length > 0 && <p className="mt-1 text-sm">En ook: {more.map(({ name }) => name).join(', ')}</p>}
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-full bg-[#7d1d33] px-4 text-sm font-bold text-white transition hover:bg-[#96253f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5c94]">Top!</button>
            <button type="button" onClick={onOpen} className="min-h-11 flex-1 rounded-full border border-[#b9a981] px-4 text-sm font-bold transition hover:bg-[#e8dbbb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5c94]">Bekijk paspoort</button>
          </div>
        </div>
        <div aria-hidden="true" className={styles.cover}><span className="text-5xl">🍿</span><span className="text-sm font-bold uppercase tracking-[.25em]">Filmpaspoort</span></div>
      </div>
    </div>
  );
}
