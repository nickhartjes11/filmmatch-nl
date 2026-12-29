'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import styles from './Effects.module.css';

// Vaste, onregelmatige verdeling: elk stukje popcorn vliegt een andere kant op.
const POPCORN = Array.from({ length: 34 }, (_, index) => ({
  '--x': `${((index * 61.8) % 100) - 50}vw`,
  '--up': `-${42 + ((index * 19) % 46)}vh`,
  '--spin': `${((index * 97) % 720) - 360}deg`,
  '--size': `${22 + ((index * 7) % 20)}px`,
  '--delay': `${(index % 9) * 45}ms`,
}) as CSSProperties);

function Popcorn() {
  return (
    <div aria-hidden="true" className={styles.popcorn}>
      {POPCORN.map((style, index) => (
        <span key={index} className={styles.kernel} style={style}>
          <svg viewBox="0 0 40 40">
            <g fill="#fff4d6" stroke="#e2b65c" strokeWidth="1.5"><circle cx="14" cy="15" r="9" /><circle cx="26" cy="14" r="9.5" /><circle cx="28" cy="25" r="8.5" /><circle cx="15" cy="26" r="9" /></g>
            <circle cx="21" cy="20" r="7" fill="#fffaf0" /><path d="M18 22q3 3 6-1" fill="none" stroke="#d99a35" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </span>
      ))}
    </div>
  );
}

// Na het geven van een cijfer: een bioscoopkaartje dat afscheurt, en popcorn bij een 10. Verdwijnt vanzelf
// en houdt niets tegen: je kunt er gewoon doorheen klikken.
export default function RatingMoment({ title, rating, onDone }: { title: string; rating: number; onDone: () => void }) {
  const doneRef = useRef(onDone);
  useEffect(() => { doneRef.current = onDone; });
  useEffect(() => {
    const timer = setTimeout(() => doneRef.current(), 2600);
    return () => clearTimeout(timer);
  }, []);
  const score = rating.toFixed(1).replace('.', ',').replace(',0', '');
  const date = new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className={styles.ratingMoment}>
      {rating === 10 && <Popcorn />}
      <p role="status" className="sr-only">{`${title} staat bij Gezien met een ${score}.`}</p>
      <div aria-hidden="true" className={styles.ticket}>
        <div className={styles.ticketMain}>
          <span className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#a8243f]">FilmMatch bioscoop</span>
          <strong className="line-clamp-2 text-lg font-black leading-tight">{title}</strong>
          <span className="text-xs font-semibold text-[#6b5733]">{date}</span>
        </div>
        <div className={styles.ticketStub}>
          <span className="text-[10px] font-extrabold uppercase tracking-[.12em]">Cijfer</span>
          <strong className="text-4xl font-black leading-none tabular-nums">{score}</strong>
        </div>
      </div>
    </div>
  );
}
