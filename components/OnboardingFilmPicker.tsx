'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ALTERNATIVE_MOVIES, MIN_TASTE_REACTIONS, canFinishTasteSelection, toOnboardingMovie, type MovieReaction, type OnboardingMovie } from '@/lib/recommendations/onboardingCatalog';

interface Props {
  movies: readonly OnboardingMovie[];
  savedMovies?: readonly OnboardingMovie[];
  likedIds: readonly number[];
  dislikedIds: readonly number[];
  unseenIds: readonly number[];
  onReact: (movie: OnboardingMovie, reaction: MovieReaction | null) => void;
  onMetadata?: (movies: OnboardingMovie[]) => void;
}

// Films beoordelen in rondes van 5: pas als alle films van een ronde een reactie hebben, komt de volgende.
const ROUND_SIZE = 5;

export default function OnboardingFilmPicker({ movies, savedMovies = [], likedIds, dislikedIds, unseenIds, onReact, onMetadata }: Props) {
  const [round, setRound] = useState(0);
  const [refreshAttempt, setRefreshAttempt] = useState(0);
  const [metadata, setMetadata] = useState<Record<number, OnboardingMovie>>({});
  const [brokenImages, setBrokenImages] = useState<Set<number>>(new Set());
  const [error, setError] = useState('');
  const metadataCallback = useRef(onMetadata);
  metadataCallback.current = onMetadata;
  const reacted = new Set([...likedIds, ...dislikedIds, ...unseenIds]);
  const ready = canFinishTasteSelection(likedIds, dislikedIds);
  const allKnown = useMemo(() => new Map([...movies, ...ALTERNATIVE_MOVIES, ...savedMovies, ...Object.values(metadata)].map((movie) => [movie.id, movie])), [movies, savedMovies, metadata]);
  // Na alle startfilms nog niet genoeg om je smaak te kennen? Dan komen er extra films bij.
  const mainDone = movies.every((movie) => reacted.has(movie.id));
  const list = mainDone && !ready ? [...movies, ...ALTERNATIVE_MOVIES.filter((movie) => !movies.some((item) => item.id === movie.id))] : [...movies];
  const roundCount = Math.max(1, Math.ceil(list.length / ROUND_SIZE));
  // De eerste ronde waarin nog een film zonder reactie zit; verder kun je niet.
  const firstOpenRound = (() => {
    const index = list.findIndex((movie) => !reacted.has(movie.id));
    return index === -1 ? roundCount - 1 : Math.floor(index / ROUND_SIZE);
  })();
  const currentRound = Math.min(round, firstOpenRound, roundCount - 1);
  const displayed = list.slice(currentRound * ROUND_SIZE, (currentRound + 1) * ROUND_SIZE).map((movie) => allKnown.get(movie.id) || movie);
  const roundComplete = displayed.every((movie) => reacted.has(movie.id));
  const allDone = list.every((movie) => reacted.has(movie.id));
  // Genoeg om verder te mogen (de rest van de films is optioneel).
  const enough = ready && list.filter((movie) => reacted.has(movie.id)).length >= Math.min(MIN_TASTE_REACTIONS, list.length);
  const idsKey = list.map((movie) => movie.id).join(',');

  // Ronde net af? Dan na een tel automatisch door naar de volgende.
  // (Alleen als je in deze ronde de laatste film beoordeelt, niet als je terugbladert.)
  const previous = useRef({ round: currentRound, complete: roundComplete });
  useEffect(() => {
    const justCompleted = previous.current.round === currentRound && !previous.current.complete && roundComplete;
    previous.current = { round: currentRound, complete: roundComplete };
    if (!justCompleted || currentRound + 1 >= roundCount) return;
    const timer = setTimeout(() => setRound(currentRound + 1), 450);
    return () => clearTimeout(timer);
  }, [roundComplete, currentRound, roundCount]);

  useEffect(() => {
    if (!idsKey) return;
    const controller = new AbortController();
    setError('');
    const ids = idsKey.split(',');
    void (async () => {
      try {
        for (let offset = 0; offset < ids.length; offset += 25) {
          const response = await fetch(`/api/movies?metadataIds=${ids.slice(offset, offset + 25).join(',')}`, { signal: controller.signal });
          if (!response.ok) throw new Error('metadata');
          const data = await response.json();
          const details = (Array.isArray(data.movies) ? data.movies : []).map(toOnboardingMovie).filter((movie: OnboardingMovie | null): movie is OnboardingMovie => movie !== null);
          if (controller.signal.aborted) return;
          setMetadata((current) => ({ ...current, ...Object.fromEntries(details.map((movie: OnboardingMovie) => [movie.id, movie])) }));
          metadataCallback.current?.(details);
        }
      } catch {
        if (!controller.signal.aborted) setError('De filmbeelden konden niet worden geladen. Probeer het opnieuw. Je reacties blijven bewaard.');
      }
    })();
    return () => controller.abort();
  }, [idsKey, refreshAttempt]);

  return (
    <div className="space-y-4">
      <p className="text-center text-sm leading-relaxed text-sky-100">
        Geef elke film een ❤️ of ✕. Niet gezien? Klik op <strong className="text-white">Niet gezien</strong>. Hoe meer films, hoe beter je matchscore.
      </p>

      {/* Voortgang: 5 rondes van 5 films */}
      <div className="flex flex-col items-center gap-2" aria-live="polite">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {Array.from({ length: roundCount }, (_, index) => {
            const done = list.slice(index * ROUND_SIZE, (index + 1) * ROUND_SIZE).every((movie) => reacted.has(movie.id));
            return <span key={index} className={`h-2 rounded-full transition-all ${index === currentRound ? 'w-8 bg-rose-400' : done ? 'w-2 bg-rose-300/70' : 'w-2 bg-sky-100/20'}`} />;
          })}
        </div>
        <p className="text-xs text-sky-100/85">
          {allDone && ready ? <><span aria-hidden="true">🎉 </span>Klaar! Ga verder om je account aan te maken.</>
            : enough ? <><span aria-hidden="true">✅ </span>Genoeg om te beginnen! Ga verder, of beoordeel er nog een paar voor betere tips.</>
            : mainDone && !ready ? <><span aria-hidden="true">🍿 </span>Nog niet genoeg films met ❤️. Hier zijn er nog een paar.</>
            : <>Ronde {currentRound + 1} van {roundCount}</>}
        </p>
      </div>

      {error && <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/20 bg-amber-200/5 px-4 py-3">
        <p className="text-sm text-amber-100">{error}</p>
        <button type="button" onClick={() => { setBrokenImages(new Set()); setRefreshAttempt((attempt) => attempt + 1); }} className="min-h-10 rounded-full border border-sky-200/40 px-4 py-2 text-xs font-semibold text-white">Opnieuw laden</button>
      </div>}

      <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-5">
        {displayed.map((movie) => {
          const reaction: MovieReaction | null = likedIds.includes(movie.id) ? 'like' : dislikedIds.includes(movie.id) ? 'dislike' : unseenIds.includes(movie.id) ? 'unseen' : null;
          return (
            <article key={movie.id} className={`overflow-hidden rounded-xl border-2 bg-[#173b57]/80 transition ${reaction === 'like' ? 'border-rose-400' : reaction === 'dislike' ? 'border-slate-400' : 'border-sky-200/15'}`}>
              <div className="relative aspect-[2/3] overflow-hidden bg-[#133650]">
                {movie.poster_path && !brokenImages.has(movie.id) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`https://image.tmdb.org/t/p/w342${movie.poster_path}`} alt={movie.title} loading="lazy" className={`h-full w-full object-cover transition ${reaction === 'unseen' || reaction === 'dislike' ? 'opacity-45 grayscale' : ''}`} onError={() => setBrokenImages((current) => new Set([...current, movie.id]))} />
                ) : <div className="flex h-full items-center justify-center p-3 text-center text-xs font-semibold text-sky-100">{movie.title}</div>}
                {reaction && <span className={`absolute left-1 top-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white sm:left-1.5 sm:top-1.5 sm:px-2 sm:py-1 sm:text-[11px] ${reaction === 'like' ? 'bg-rose-500' : reaction === 'dislike' ? 'bg-slate-600' : 'bg-[#102f49]/95'}`}>{reaction === 'like' ? '❤️ Leuk' : reaction === 'dislike' ? '✕ Niet mijn smaak' : '👀 Niet gezien'}</span>}
              </div>
              <div className="space-y-1.5 p-1.5 sm:space-y-2 sm:p-2">
                <h3 className="line-clamp-2 min-h-8 text-[11px] font-semibold leading-4 text-white sm:text-xs">{movie.title}</h3>
                <div className="grid grid-cols-2 gap-1 sm:gap-1.5">
                  <button type="button" aria-pressed={reaction === 'like'} aria-label={`Vind ${movie.title} leuk`} title="Leuk" onClick={() => onReact(movie, reaction === 'like' ? null : 'like')} className={`flex min-h-10 items-center justify-center rounded-lg text-lg transition sm:min-h-11 sm:text-xl ${reaction === 'like' ? 'bg-rose-500 text-white shadow-md shadow-rose-950/30' : 'bg-sky-100/10 text-rose-300 hover:bg-rose-500/25'}`}><span aria-hidden="true">{reaction === 'like' ? '❤️' : '♡'}</span></button>
                  <button type="button" aria-pressed={reaction === 'dislike'} aria-label={`${movie.title} is niet mijn smaak`} title="Niet mijn smaak" onClick={() => onReact(movie, reaction === 'dislike' ? null : 'dislike')} className={`flex min-h-10 items-center justify-center rounded-lg text-base font-black transition sm:min-h-11 sm:text-lg ${reaction === 'dislike' ? 'bg-slate-500 text-white' : 'bg-sky-100/10 text-sky-100 hover:bg-slate-500/40'}`}><span aria-hidden="true">✕</span></button>
                </div>
                <button type="button" aria-pressed={reaction === 'unseen'} aria-label={`${movie.title} niet gezien`} onClick={() => onReact(movie, reaction === 'unseen' ? null : 'unseen')} className={`min-h-9 w-full rounded-lg border px-0.5 text-[10px] font-semibold leading-tight transition sm:min-h-10 sm:text-xs ${reaction === 'unseen' ? 'border-sky-200 bg-sky-200/25 text-white' : 'border-sky-200/30 text-sky-100 hover:bg-white/10'}`}><span aria-hidden="true">👀 </span>Niet gezien</button>
              </div>
            </article>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button type="button" disabled={currentRound === 0} onClick={() => setRound(currentRound - 1)} className="min-h-10 rounded-full px-3 py-2 text-xs font-semibold text-sky-100 transition hover:bg-white/10 disabled:invisible">← Vorige 5</button>
        {currentRound + 1 < roundCount && (
          <button type="button" disabled={!roundComplete} onClick={() => setRound(currentRound + 1)} className="min-h-10 rounded-full border border-sky-200/30 px-4 py-2 text-xs font-semibold text-sky-100 transition hover:bg-white/10 disabled:opacity-40">
            {roundComplete ? 'Volgende 5 →' : `Nog ${displayed.filter((movie) => !reacted.has(movie.id)).length} in deze ronde`}
          </button>
        )}
      </div>
    </div>
  );
}
 