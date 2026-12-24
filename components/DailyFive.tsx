'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { describeLearning, type DailyFiveAction, type DailyFiveState } from '../lib/filmmatch/dailyFive';
import { calculateMatchScore, type MatchPreferences } from '../lib/recommendations/matchScore';
import Icon from './Icon';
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
      <Icon name="target" className="h-6 w-6 text-rose-300" />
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
  // "Niks voor mij" terugdraaien.
  onUndoReject: (movie: Movie) => void;
  onClose: () => void;
  matchPreferences: MatchPreferences;
  // Na de laatste film: een tip op basis van je nieuwste antwoorden.
  tonightTip?: Movie | null;
  onOpenMovie: (movie: Movie) => void;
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
export function DailyFiveSheet({ state, onAction, onUndoReject, onClose, matchPreferences, tonightTip, onOpenMovie, platforms = [] }: DailyFiveSheetProps) {
  const [mood, setMood] = useState<'love' | 'dislike' | null>(null);
  const [alreadySeen, setAlreadySeen] = useState(false);
  const [lastRejected, setLastRejected] = useState<Movie | null>(null);
  const [score, setScore] = useState<number>(RANGES.love.start);
  const [shownId, setShownId] = useState<number | null>(null);
  const [brokenPoster, setBrokenPoster] = useState<number | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const movie = state.movies.find((item) => !state.done[item.id]) ?? null;

  // Nieuwe film: hartjeskeuze weer leeg.
  if ((movie?.id ?? null) !== shownId) {
    setShownId(movie?.id ?? null);
    setMood(null);
    setAlreadySeen(false);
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

  // Stap 1: bekende films beoordelen. Stap 2: nieuwe films, wil je ze zien?
  const newIds = state.newIds ?? [];
  const isNew = Boolean(movie && newIds.includes(movie.id));
  const stepMovies = state.movies.filter((item) => newIds.includes(item.id) === isNew);
  const taste = movie && isNew ? { ...movie, genres: movie.genres ?? [] } : null;
  const match = taste ? calculateMatchScore(taste, matchPreferences) : null;
  const act = (action: DailyFiveAction, rating?: number) => {
    if (!movie) return;
    setLastRejected(action === 'reject' ? movie : null);
    onAction(movie, action, rating);
  };
  const undoReject = lastRejected && state.done[lastRejected.id] === 'reject' && (
    <p role="status" className="flex flex-wrap items-center justify-center gap-x-2 rounded-xl bg-[#173553] px-3 py-2 text-center text-xs text-sky-100/85">
      <span>{lastRejected.title}: niks voor jou.</span>
      <button type="button" onClick={() => { onUndoReject(lastRejected); setLastRejected(null); }} className="py-1 font-bold text-white underline underline-offset-2">Ongedaan maken</button>
    </p>
  );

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
          <h2 id="daily-five-title" className="flex flex-1 items-center gap-2 text-base font-black text-white"><Icon name="target" className="h-5 w-5 text-rose-300" />Jouw 5 van vandaag</h2>
          <DailyFiveDots state={state} />
          <button ref={closeButton} type="button" onClick={onClose} aria-label="Sluiten" className="flex h-9 w-9 items-center justify-center rounded-full text-sky-100 transition hover:bg-white/10">✕</button>
        </div>

        {movie ? (
          <div key={movie.id} className="space-y-4">
            <div className="text-center">
              <p className="text-xl font-black text-white">{isNew ? 'Iets voor jou?' : 'Ken je deze?'}</p>
              <p className="mt-0.5 text-xs text-sky-100/75">{isNew ? 'Nieuwe tip' : 'Bekende film'} {stepMovies.indexOf(movie) + 1} van {stepMovies.length}</p>
            </div>
            <div className={`relative mx-auto aspect-[2/3] ${isNew ? 'w-32 sm:w-40' : 'w-40 sm:w-48'} overflow-hidden rounded-2xl border border-sky-200/20 bg-[#15354f] shadow-xl`}>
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
                    {String(movie.rating).replace('.', ',')}
                  </span>
                )}
                {providers.map((item) => (
                  <StreamingLogo key={item.provider_id} name={item.provider_name} logoPath={item.logo_path} className="h-7 w-7 rounded-lg" />
                ))}
              </div>
              {isNew && (
                <div className="mt-2 space-y-2 text-sm">
                  <p className="text-sky-100/85">
                    <strong className="text-emerald-200">{match}% match</strong>
                    {movie.genres?.length ? ` · ${movie.genres.slice(0, 2).join(', ')}` : ''}
                  </p>
                  {movie.overview && <p className="line-clamp-3 text-left leading-relaxed text-sky-100/80">{movie.overview}</p>}
                </div>
              )}
            </div>

            {isNew && !alreadySeen && (
              <div className="grid grid-cols-2 gap-3">
                <button type="button" onClick={() => act('reject')} className="rounded-full border border-sky-200/25 bg-[#173553] px-3 py-3 text-sm font-bold text-sky-50 transition hover:bg-sky-200/15">Niks voor mij</button>
                <button type="button" onClick={() => act('watchlist')} className="inline-flex items-center justify-center gap-2 rounded-full bg-rose-500 px-3 py-3 text-sm font-bold text-white transition hover:bg-rose-400"><Icon name="bookmark" className="h-4 w-4" />Wil ik zien</button>
              </div>
            )}

            {(!isNew || alreadySeen) && <div className="flex justify-center gap-4">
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
            </div>}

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
                <button type="button" onClick={() => act(mood, score)} className="w-full rounded-full bg-rose-500 py-2.5 text-sm font-bold text-white transition hover:bg-rose-400">
                  Opslaan ›
                </button>
              </div>
            )}

            <div className="flex items-center justify-center gap-3 border-t border-sky-200/15 pt-4">
              {isNew ? (
                <button type="button" onClick={() => { setAlreadySeen(!alreadySeen); setMood(null); }} className="rounded-full px-4 py-2.5 text-sm font-semibold text-sky-100/85 transition hover:bg-white/10 hover:text-white">
                  {alreadySeen ? '‹ Toch niet gezien' : 'Al gezien'}
                </button>
              ) : (
                <button type="button" onClick={() => act('watchlist')} className="inline-flex items-center gap-2 rounded-full border border-sky-200/25 px-4 py-2.5 text-sm font-bold text-sky-50 transition hover:bg-sky-200/15">
                  <Icon name="bookmark" className="h-4 w-4" />Wil ik zien
                </button>
              )}
              <button type="button" onClick={() => act('skip')} className="rounded-full px-4 py-2.5 text-sm font-semibold text-sky-100/85 transition hover:bg-white/10 hover:text-white">
                {isNew ? 'Weet ik niet ›' : 'Niet gezien ›'}
              </button>
            </div>
            {undoReject}
          </div>
        ) : (
          <div className="space-y-4 py-4 text-center">
            <p className="text-5xl" aria-hidden="true">🎉</p>
            <p className="text-lg font-black text-white">Klaar voor vandaag!</p>
            <p className="text-sm leading-relaxed text-sky-100/90">{describeLearning(state)}</p>
            {undoReject}
            {tonightTip && (
              <button type="button" onClick={() => onOpenMovie(tonightTip)} className="flex w-full items-center gap-4 rounded-2xl bg-[#173553] p-3 text-left transition hover:bg-[#1b3f61]">
                <span className="relative block aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-lg bg-[#15354f]">
                  <Image src={posterUrl(tonightTip.poster_path)} alt="" fill unoptimized sizes="64px" className="object-cover" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-rose-200">Tip voor vanavond</span>
                  <strong className="block text-white">{tonightTip.title}</strong>
                  <span className="block text-sm text-sky-100/80">{tonightTip.match_percentage}% match · Bekijk ›</span>
                </span>
              </button>
            )}
            <p className="text-xs text-sky-100/75">Morgen staan er 5 nieuwe films klaar.</p>
            <button type="button" onClick={onClose} className="rounded-full bg-rose-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-rose-400">
              Terug naar je films
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
