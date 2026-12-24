'use client';

import { buildFilmProfile, decadeLabel, type GenreCredits } from '../lib/filmmatch/filmProfile';
import { DAILY_FIVE_ENABLED, type DailyFiveState } from '../lib/filmmatch/dailyFive';
import { DailyFiveDots } from './DailyFive';
import Icon from './Icon';
import type { Movie } from './types';

interface TasteProfileProps {
  watched: Movie[];
  ratingsByMovieId: Record<number, number>;
  watchedCredits?: Record<number, GenreCredits>;
  dailyFive: DailyFiveState | null;
  onOpenDailyFive: () => void;
  card: string;
}

// Bovenaan het tabblad Mijn smaak: je dagelijkse vijf (als die aanstaat) en je filmtype.
export default function TasteProfile({ watched, ratingsByMovieId, watchedCredits, dailyFive, onOpenDailyFive, card }: TasteProfileProps) {
  const profile = buildFilmProfile(watched, ratingsByMovieId, watchedCredits);
  const remaining = dailyFive ? dailyFive.movies.filter((movie) => !dailyFive.done[movie.id]).length : 0;

  return (
    <>
      {DAILY_FIVE_ENABLED && <section aria-labelledby="taste-today" className={card.replace('space-y-5', 'space-y-3')}>
        <div className="flex items-center gap-3">
          <Icon name="target" className="h-7 w-7 text-rose-300" />
          <h2 id="taste-today" className="min-w-0 flex-1 text-lg font-black tracking-tight">Jouw 5 van vandaag</h2>
          {dailyFive && <DailyFiveDots state={dailyFive} />}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm text-sky-100/80">
            {!dailyFive
              ? 'Open Aanbevolen, dan zetten we je 5 films van vandaag klaar.'
              : remaining === 0
                ? 'Klaar voor vandaag! Morgen staan er 5 nieuwe films klaar.'
                : `Nog ${remaining} ${remaining === 1 ? 'film' : 'films'} te gaan. Elke film maakt je tips beter.`}
          </p>
          {dailyFive && remaining > 0 && (
            <button type="button" onClick={onOpenDailyFive} className="rounded-full bg-rose-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-rose-400">
              {remaining < dailyFive.movies.length ? 'Ga verder' : 'Start'} ›
            </button>
          )}
        </div>
      </section>}

      <section aria-labelledby="taste-type" className={card}>
        <h2 id="taste-type" className="text-lg font-black tracking-tight">Jouw filmtype</h2>
        {profile.type ? (
          <div className="flex items-start gap-4">
            <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500/40 to-sky-500/30 text-4xl">{profile.type.emoji}</span>
            <div className="min-w-0">
              <p className="text-xl font-black text-white">{profile.type.name}</p>
              <p className="mt-1 text-sm leading-relaxed text-sky-100/85">{profile.type.description}</p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-sky-100/80">Geef minstens 3 films een cijfer, dan vertellen we wat voor kijker jij bent.{DAILY_FIVE_ENABLED && ' Je 5 van vandaag zijn een snelle manier om te beginnen.'}</p>
        )}
        {profile.decade && (
          <p className="border-t border-sky-200/15 pt-3 text-sm text-sky-100/85">
            Jouw decennium: <strong className="text-white">{decadeLabel(profile.decade)}</strong>
          </p>
        )}
      </section>
    </>
  );
}
