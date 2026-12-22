'use client';

import { useEffect, useState } from 'react';
import type { Movie } from '../../components/types';
import {
  activeSkippedIds, dayKey, pickDailyFive, readDailyFiveState, readSkipped, remainingCount,
  storeDailyFiveState, storeSkipped, type DailyFiveAction, type DailyFiveState,
} from './dailyFive';

interface UseDailyFiveOptions {
  userId: string | null;
  // De films waaruit gekozen wordt (aanbevelingen en catalogus van Aanbevolen).
  candidates: readonly Movie[];
  // Pas kiezen als de aanbevelingen geladen zijn.
  candidatesReady: boolean;
  // Films die je al kent: gezien, op je watchlist, beoordeeld of afgewezen.
  judgedIds: readonly number[];
  platforms: readonly string[];
  // Hoeveel films je per genre al beoordeelde: genres waar we weinig van weten krijgen voorrang.
  genreCounts: ReadonlyMap<string, number>;
}

export function useDailyFive({ userId, candidates, candidatesReady, judgedIds, platforms, genreCounts }: UseDailyFiveOptions) {
  const [state, setState] = useState<DailyFiveState | null>(null);
  const [skipped, setSkipped] = useState<Record<string, string>>({});
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const today = dayKey();

  // Opgeslagen voortgang pas na het laden uitlezen (localStorage bestaat niet op de server).
  useEffect(() => {
    if (!userId) return;
    const stored = readDailyFiveState(userId);
    /* eslint-disable react-hooks/set-state-in-effect -- opgeslagen voortgang uit localStorage overnemen */
    setState(stored);
    setSkipped(readSkipped(userId));
    setLoadedFor(userId);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [userId]);

  // Nieuwe dag (of nog niets): vijf films kiezen zodra de aanbevelingen er zijn.
  const needsPick = Boolean(userId) && loadedFor === userId && state?.date !== today;
  useEffect(() => {
    if (!needsPick || !userId || !candidatesReady || candidates.length === 0) return;
    const excludeIds = new Set([...judgedIds, ...activeSkippedIds(skipped)]);
    const { movies, newIds } = pickDailyFive({ candidates, excludeIds, platforms, genreCounts, seed: `${userId}:${today}` });
    if (!movies.length) return;
    const next: DailyFiveState = { date: today, movies, newIds, done: {}, scores: {}, bannerDismissed: false };
    storeDailyFiveState(userId, next);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- de keuze van vandaag vastleggen zodra er films zijn
    setState(next);
  }, [needsPick, userId, candidatesReady, candidates, judgedIds, platforms, genreCounts, skipped, today]);

  const current = state?.date === today ? state : null;

  const update = (change: (value: DailyFiveState) => DailyFiveState) => {
    if (!userId || !current) return;
    const next = change(current);
    storeDailyFiveState(userId, next);
    setState(next);
  };

  const markDone = (movie: Movie, action: DailyFiveAction, rating?: number) => {
    update((value) => ({
      ...value,
      done: { ...value.done, [movie.id]: action },
      scores: rating === undefined ? value.scores : { ...value.scores, [movie.id]: rating },
    }));
    if (action === 'skip' && userId) {
      const next = { ...skipped, [movie.id]: today };
      storeSkipped(userId, next);
      setSkipped(next);
    }
  };

  // Toch niet: de film staat weer open.
  const undo = (movie: Movie) => update((value) => ({
    ...value,
    done: Object.fromEntries(Object.entries(value.done).filter(([id]) => Number(id) !== movie.id)),
  }));

  const dismissBanner = () => update((value) => ({ ...value, bannerDismissed: true }));

  return {
    state: current,
    remaining: remainingCount(current),
    total: current?.movies.length ?? 0,
    markDone,
    undo,
    dismissBanner,
  };
}
