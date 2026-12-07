'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { DailyFiveAction, DailyFiveState } from '../lib/filmmatch/dailyFive';
import StreamingLogo from './StreamingLogo';
import type { Movie } from './types';

const posterUrl = (path: string) => (path.startsWith('/') ? `https://image.tmdb.org/t/p/w342${path}` : path);

// Bolletjes voor de voortgang: gevuld = gedaan.
export function DailyFiveDots({ state }: { state: DailyFiveState }) {
  return (
    <span className="flex items-center gap-1.5" aria-label={`${Object.keys(state.done).length} van ${state.movies.length} gedaan`}>
      {state.movies.map((movie) => (
        <span key={movie.id} aria-hidden="true" className={`h-2 w-2 rounded-full ${state.done[movie.id] ? 'bg-rose-400' : 'bg-sky-100/25'}`} />
      ))}
    </span>
  );
}

interface DailyFiveBannerProps {
  remaining: number;
  total: number;
  onStart: () => void;
  onDismiss: () => void;
}

// Kleine melding bovenaan Aanbevolen.
export function DailyFiveBanner({ remaining, total, onStart, onDismiss }: DailyFiveBannerProps) {
  const started = remaining < total;
  return (
    <div role="status" className="flex items-center gap-3 rounded-2xl border border-rose-300/25 bg-gradient-to-r from-rose-500/15 to-sky-500/10 py-2 pl-4 pr-2 text-sm text-sky-50">
      <span aria-hidden="true" className="text-xl leading-none">🎯</span>
      <button type="button" onClick={onStart} className="min-w-0 flex-1 py-1 text-left">
        <strong className="block text-white">Verbeter je FilmMatch</strong>
        <span className="text-sky-100/85">{started ? `Nog ${remaining} van je 5 films van vandaag` : `Je ${total} films van vandaag staan klaar`}</span>
        <span className="ml-2 whitespace-nowrap font-bold text-rose-200">{started ? 'Verder' : 'Start'} ›</span>
      </button>
      <button type="button" onClick={onDismiss} aria-label="Melding voor vandaag verbergen" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sky-100 transition hover:bg-white/10">✕</button>
    </div>
  );
}

interface DailyFiveSheetProps {
  state: DailyFiveState;
  onAction: (movie: Movie, action: DailyFiveAction, rating?: number) => void;
  onClose: () => void;
  // Je eigen diensten: die logo's tonen we bij de film.
  platforms?: readonly string[];
}

// Schuifbalk per hartje, met halve cijfers. Begint in het midden.
const RANGES = {
  love: { min: 6, max: 10, start: 8 },
  dislike: { min: 1, max: 5.5, start: 3 },
} as const;
const formatScore = (score: number) => score.toFixed(1).replace('.', ',');

// Venster dat van onderen omhoog komt, met één film tegelijk.
export function DailyFiveSheet({ state, onAction, onClose, platforms = [] }: DailyFiveSheetProps) {
  const [mood, setMood] = useState<'love' | 'dislike' | null>(null);
  const [score, setScore] = useState<number>(RANGES.love.start);
  const [shownId, setShownId] = useState<number | null>(null);
  const [brokenPoster, setBrokenPoster] = useState<number | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const movie = state.movies.find((item) => !state.done[item.id]) ?? null;
  const index = movie ? state.movies.indexOf(movie) : state.movies.length;

  // Nieuwe film: hartjeskeuze weer leeg.
  if ((movie?.id ?? null) !== shownId) {
    setShownId(movie?.id ?? null);
    setMood(null);
  }

  // Escape sluit het venster; de nieuwste onClose bewaren zonder telkens opnieuw te koppelen.
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const year = movie?.release_date?.slice(0, 4);
  const ownProviders = movie?.providers?.filter((item) => platforms.includes(item.provider_name)) ?? [];
  const providers = (ownProviders.length ? ownProviders : movie?.providers ?? []).slice(0, 3);
  const range = RANGES[mood ?? 'love'];
  const chooseMood = (choice: 'love' | 'dislike') => {
    if (mood === choice) { setMood(null); return; }
    setMood(choice);
    setScore(RANGES[choice].start);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[#071b2f]/80 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="daily-five-title"
        onClick={(event) => event.stopPropagation()}
        className="max-h-[100dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-sky-200/25 bg-[#21445e] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-sky-50 shadow-2xl sm:rounded-3xl"
      >
        <div className="mb-4 flex items-center gap-3">
          <h2 id="daily-five-title" className="flex-1 text-base font-black text-white">🎯 Jouw 5 van vandaag</h2>
          <DailyFiveDots state={state} />
          <button ref={closeButton} type="button" onClick={onClose} aria-label="Sluiten" className="flex h-9 w-9 items-center justify-center rounded-full text-sky-100 transition hover:bg-white/10">✕</button>
        </div>

        {movie ? (
          <div key={movie.id} className="space-y-4">
            <div className="relative mx-auto aspect-[2/3] w-44 overflow-hidden rounded-2xl border border-sky-200/20 bg-[#15354f] shadow-xl sm:w-52">
              {brokenPoster !== movie.id ? (
                <Image src={posterUrl(movie.poster_path)} alt="" fill unoptimized sizes="208px" className="object-cover" onError={() => setBrokenPoster(movie.id)} />
              ) : (
                <span aria-hidden="true" className="flex h-full items-center justify-center text-5xl">🎬</span>
              )}
            </div>
            <div className="text-center">
              <p className="text-lg font-black leading-tight text-white">{movie.title}</p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm text-sky-100/80">
                {year && <span className="font-semibold">{year}</span>}
                {movie.rating && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-bold text-white">
                    {movie.rating_source === 'IMDb'
                      ? <span className="rounded bg-[#f5c518] px-1 text-[10px] font-black text-black">IMDb</span>
                      : <span aria-hidden="true">⭐</span>}
                    {movie.rating}
                  </span>
                )}
                {providers.map((item) => (
                  <StreamingLogo key={item.provider_id} name={item.provider_name} logoPath={item.logo_path} className="h-7 w-7 rounded-lg" />
                ))}
              </div>
              <p className="mt-1 text-[11px] text-sky-100/55">Film {index + 1} van {state.movies.length}</p>
            </div>

            <div className="flex justify-center gap-4">
              {(['love', 'dislike'] as const).map((choice) => (
                <button
                  key={choice}
                  type="button"
                  aria-label={choice === 'love' ? 'Gezien, vond ik goed' : 'Gezien, viel tegen'}
                  aria-pressed={mood === choice}
                  onClick={() => chooseMood(choice)}
                  className={`flex h-16 w-16 items-center justify-center rounded-full border text-3xl transition ${mood === choice ? 'border-rose-300 bg-rose-400/25 scale-105' : 'border-sky-200/25 bg-[#173553] hover:bg-sky-200/10'}`}
                >
                  <span aria-hidden="true">{choice === 'love' ? '❤️' : '💔'}</span>
                </button>
              ))}
            </div>

            {mood && (
              <div className="space-y-3 rounded-2xl bg-[#173553] p-4">
                <div className="flex items-center justify-between">
                  <label htmlFor="daily-five-score" className="text-sm font-semibold text-sky-100">Jouw cijfer</label>
                  <output htmlFor="daily-five-score" aria-live="polite" className="text-2xl font-black tabular-nums text-white">{formatScore(score)}</output>
                </div>
                <input
                  id="daily-five-score"
                  type="range"
                  min={range.min}
                  max={range.max}
                  step={0.5}
                  value={score}
                  onChange={(event) => setScore(Number(event.target.value))}
                  aria-valuetext={`${formatScore(score)} van de 10`}
                  style={{ '--rating-fill': `${((score - range.min) / (range.max - range.min)) * 100}%` } as CSSProperties}
                  className="fm-daily-slider block h-7 w-full cursor-pointer appearance-none bg-transparent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300"
                />
                <div className="flex justify-between text-xs text-sky-100/70">
                  <span>{formatScore(range.min)}</span>
                  <span>{formatScore(range.max)}</span>
                </div>
                <button type="button" onClick={() => onAction(movie, mood, score)} className="w-full rounded-full bg-rose-500 py-2.5 text-sm font-bold text-white transition hover:bg-rose-400">
                  Opslaan ›
                </button>
              </div>
            )}

            <div className="flex items-center justify-center gap-3 border-t border-sky-200/15 pt-4">
              <button type="button" onClick={() => onAction(movie, 'watchlist')} className="rounded-full border border-sky-200/25 px-4 py-2.5 text-sm font-bold text-sky-50 transition hover:bg-sky-200/15">
                🔖 Watchlist
              </button>
              <button type="button" onClick={() => onAction(movie, 'skip')} className="rounded-full px-4 py-2.5 text-sm font-semibold text-sky-100/75 transition hover:bg-white/10 hover:text-white">
                Niet gezien ›
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-6 text-center">
            <p className="text-5xl" aria-hidden="true">🎉</p>
            <p className="text-lg font-black text-white">Klaar voor vandaag!</p>
            <p className="text-sm text-sky-100/80">Je tips zijn weer een stukje beter. Morgen staan er 5 nieuwe films klaar.</p>
            <button type="button" onClick={onClose} className="rounded-full bg-rose-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-rose-400">
              Terug naar je films
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
