'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { glowColor } from '../lib/effects/filmColor';
import { useFilmColor } from '../lib/effects/useFilmColor';
import { useDialog } from './useDialog';
import styles from './Effects.module.css';

interface TrailerTheaterProps {
  title: string;
  youtubeKey: string;
  posterPath?: string | null;
  onClose: () => void;
}

// Bioscoopzaal voor een trailer: het licht dimt, de gordijnen gaan open en de kleur van de film gloeit om het scherm.
export default function TrailerTheater({ title, youtubeKey, posterPath, onClose }: TrailerTheaterProps) {
  const roomRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const color = useFilmColor(posterPath);
  const close = () => setClosing(true);
  useDialog(roomRef, close);

  // Eerst het zaallicht weer aan, dan pas weg.
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => closeRef.current(), 320);
    return () => clearTimeout(timer);
  }, [closing]);

  return (
    <div
      ref={roomRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Trailer van ${title}`}
      data-closing={closing}
      className={styles.theater}
      style={{ '--glow': color ? glowColor(color, 0.9) : 'rgba(125, 211, 252, .35)' } as CSSProperties}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <div className={styles.screenArea}>
        <div className="flex items-center justify-between gap-3 pb-3">
          <p className="min-w-0 truncate text-sm font-bold text-white">{title}</p>
          <button type="button" onClick={close} aria-label="Sluit trailer" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-sky-300">✕</button>
        </div>
        <div className={styles.screen}>
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${youtubeKey}?autoplay=1`}
            title={`Trailer van ${title}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 h-full w-full rounded-xl border-0 bg-black"
          />
        </div>
      </div>
      <div aria-hidden="true" className={`${styles.curtain} ${styles.curtainLeft}`} />
      <div aria-hidden="true" className={`${styles.curtain} ${styles.curtainRight}`} />
    </div>
  );
}
