'use client';

import Image from 'next/image';
import { useEffect, type CSSProperties } from 'react';
import type { Movie } from './types';
import { formatRating } from '../lib/friends/useFriendData';

interface MovieRatingDialogProps {
  movie: Movie;
  rating: number | null;
  alreadyWatched: boolean;
  saving: boolean;
  error: string;
  onRatingChange: (rating: number) => void;
  onCancel: () => void;
  onConfirm: () => void;
  onRemoveWatched?: () => void;
}

// Zelfde kleuren als de cijfers op de vriendenpagina, met een woord erbij.
function describeRating(rating: number): { color: string; label: string } {
  if (rating < 3) return { color: '#fb7185', label: 'Vreselijk' };
  if (rating < 5.5) return { color: '#fb7185', label: 'Viel tegen' };
  if (rating < 7) return { color: '#fcd34d', label: 'Gaat wel' };
  if (rating < 8) return { color: '#fcd34d', label: 'Goed' };
  if (rating < 9.5) return { color: '#34d399', label: 'Heel goed' };
  return { color: '#34d399', label: 'Topper!' };
}

export default function MovieRatingDialog({
  movie,
  rating,
  alreadyWatched,
  saving,
  error,
  onRatingChange,
  onCancel,
  onConfirm,
  onRemoveWatched,
}: MovieRatingDialogProps) {
  const sliderValue = rating ?? 1;
  const verdict = rating === null ? null : describeRating(rating);
  const sliderStyle = { '--rating-part': rating === null ? 0 : (rating - 1) / 9, '--rating-color': verdict?.color ?? '#fff' } as CSSProperties;
  const posterSrc = movie.poster_path?.startsWith('/') ? `https://image.tmdb.org/t/p/w342${movie.poster_path}` : movie.poster_path;

  const backdropSrc = movie.backdrop_path ? `https://image.tmdb.org/t/p/w780${movie.backdrop_path}` : null;

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onCancel();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [saving, onCancel]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#071b2f]/80 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="movie-rating-title"
        className="relative isolate max-h-[calc(100dvh-2rem)] w-full max-w-[26rem] overflow-y-auto rounded-[1.75rem] bg-[#1d4263] text-sky-50 shadow-[0_40px_80px_-20px_rgba(0,0,0,.8)] ring-1 ring-inset ring-white/10"
      >
        {backdropSrc && (
          <div className="fm-rating-photo relative -z-10 aspect-[2/1] w-full">
            <Image src={backdropSrc} alt="" fill unoptimized sizes="416px" className="object-cover object-[center_25%]" />
          </div>
        )}
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          aria-label="Sluiten"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-[#0b1d30]/70 text-white transition hover:bg-[#0b1d30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-50"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>

        <div className="px-6 pb-6">
          <div className={`flex items-end gap-4 ${backdropSrc ? '-mt-14' : 'pr-10 pt-6'}`}>
            {posterSrc && (
              <div className="relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-xl bg-[#15354f] shadow-[0_16px_28px_-8px_rgba(0,0,0,.75)] ring-1 ring-white/15">
                <Image src={posterSrc} alt="" fill unoptimized sizes="80px" className="object-cover" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h2 id="movie-rating-title" className="line-clamp-2 text-xl font-black leading-tight tracking-[-0.02em] text-white">{movie.title}</h2>
              <p className="mt-1 text-sm text-sky-100/85">{alreadyWatched ? 'Pas je cijfer aan' : 'Wat vond je ervan?'}</p>
            </div>
          </div>

          <div className="mt-6 text-center">
            <output htmlFor="movie-rating-slider" aria-live="polite" className="block">
              <span
                key={rating ?? 'leeg'}
                className="fm-rating-number block text-7xl font-black leading-none tracking-[-0.05em] tabular-nums"
                style={{ color: verdict?.color ?? 'rgba(224, 242, 254, .35)' }}
              >
                {rating === null ? '–' : formatRating(rating)}
              </span>
              <span className="mt-2 block text-base font-bold text-white">{verdict?.label ?? 'Sleep of tik op de balk'}</span>
            </output>
          </div>

          <div className="mt-5">
            <label htmlFor="movie-rating-slider" className="sr-only">Jouw cijfer</label>
            <input
              id="movie-rating-slider"
              type="range"
              min={1}
              max={10}
              step={0.5}
              value={sliderValue}
              disabled={saving}
              onChange={(event) => onRatingChange(Number(event.target.value))}
              onPointerUp={(event) => { if (!saving && rating === null) onRatingChange(Number(event.currentTarget.value)); }}
              aria-valuetext={rating === null ? 'Nog geen cijfer gekozen' : `${formatRating(rating)} van de 10`}
              style={sliderStyle}
              className="fm-rating-slider block h-11 w-full cursor-pointer appearance-none rounded-full bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:cursor-wait"
            />
            {/* Elk getal staat precies onder de plek van de knop op de balk. Aantikken mag ook; met het toetsenbord gebruik je de balk zelf. */}
            <div aria-hidden="true" className="-mt-1 flex justify-between px-4 text-xs font-semibold tabular-nums">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((step) => (
                <span key={step} className="flex w-0 justify-center">
                  <button
                    type="button"
                    tabIndex={-1}
                    disabled={saving}
                    onClick={() => onRatingChange(step)}
                    className={`h-9 w-7 shrink-0 transition-colors hover:text-white ${rating !== null && Math.floor(rating) === step ? 'text-white' : 'text-sky-100/60'}`}
                  >
                    {step}
                  </button>
                </span>
              ))}
            </div>
          </div>

          {error && <p role="alert" className="mt-4 rounded-xl bg-rose-300/10 px-3 py-2 text-sm text-rose-100">{error}</p>}

          <button
            type="button"
            onClick={onConfirm}
            disabled={saving || rating === null}
            className="mt-4 min-h-12 w-full rounded-full bg-rose-500 px-6 text-[0.9375rem] font-bold text-white shadow-[0_14px_30px_-10px_rgba(244,63,94,.75)] transition hover:bg-rose-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-sky-100/70 disabled:shadow-none"
          >
            {saving ? 'Opslaan…' : rating === null ? 'Kies eerst een cijfer' : alreadyWatched ? 'Cijfer opslaan' : 'Opslaan als gezien'}
          </button>
          {alreadyWatched && onRemoveWatched && (
            <button
              type="button"
              onClick={onRemoveWatched}
              disabled={saving}
              className="mt-2 min-h-10 w-full rounded-full text-sm font-semibold text-sky-100/80 transition hover:text-rose-200 disabled:opacity-50"
            >
              Verwijder uit gezien
            </button>
          )}
        </div>
      </section>
      <style jsx>{`
        .fm-rating-photo { --fade: linear-gradient(to bottom, #000 45%, transparent 100%); -webkit-mask-image: var(--fade); mask-image: var(--fade); }
        /* De knop is 32px breed: zo eindigt de kleur precies onder het midden van de knop. */
        .fm-rating-slider { --fill: calc(16px + var(--rating-part) * (100% - 32px)); --track: linear-gradient(to right, var(--rating-color) var(--fill), rgba(255, 255, 255, .14) var(--fill)); }
        .fm-rating-slider::-webkit-slider-runnable-track { height: 14px; border-radius: 999px; background: var(--track); }
        .fm-rating-slider::-webkit-slider-thumb { appearance: none; width: 32px; height: 32px; margin-top: -9px; border: 0; border-radius: 50%; background: #fff; box-shadow: 0 4px 14px rgba(0, 0, 0, .45); }
        .fm-rating-slider::-moz-range-track { height: 14px; border-radius: 999px; background: var(--track); }
        .fm-rating-slider::-moz-range-thumb { width: 32px; height: 32px; border: 0; border-radius: 50%; background: #fff; box-shadow: 0 4px 14px rgba(0, 0, 0, .45); }
        @media (prefers-reduced-motion: no-preference) {
          .fm-rating-number { animation: fm-rating-pop 180ms ease-out; }
          .fm-rating-slider::-webkit-slider-thumb { transition: transform 150ms ease-out; }
          .fm-rating-slider:active::-webkit-slider-thumb { transform: scale(1.12); }
        }
        @keyframes fm-rating-pop { from { transform: scale(.9); } to { transform: scale(1); } }
      `}</style>
    </div>
  );
}
