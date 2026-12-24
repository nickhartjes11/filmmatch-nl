'use client';

import { buildFilmProfile, decadeLabel, type GenreCredits } from '../lib/filmmatch/filmProfile';
import { DAILY_FIVE_ENABLED, type DailyFiveState } from '../lib/filmmatch/dailyFive';
import { DailyFiveDots } from './DailyFive';
import Icon from './Icon';
import type { Movie, MovieRating } from './types';

interface TasteProfileProps {
  watched: Movie[];
  movieRatings: MovieRating[];
  ratingsByMovieId: Record<number, number>;
  watchedCredits?: Record<number, GenreCredits>;
  dailyFive: DailyFiveState | null;
  onOpenDailyFive: () => void;
  onOpenWatched: () => void;
  card: string;
}

// Tabblad Filmprofiel: je dagelijkse vijf, je filmtype en je smaak-DNA.
export default function TasteProfile({ watched, movieRatings, ratingsByMovieId, watchedCredits, dailyFive, onOpenDailyFive, onOpenWatched, card }: TasteProfileProps) {
  const profile = buildFilmProfile(watched, ratingsByMovieId, watchedCredits);
  const remaining = dailyFive ? dailyFive.movies.filter((movie) => !dailyFive.done[movie.id]).length : 0;
  const maxScore = profile.genres[0]?.score || 1;
  const average = movieRatings.length
    ? (movieRatings.reduce((sum, item) => sum + item.rating, 0) / movieRatings.length).toFixed(1).replace('.', ',')
    : '—';

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {DAILY_FIVE_ENABLED && <section aria-labelledby="taste-today" className={card.replace('space-y-5', 'space-y-3') + ' lg:col-span-2'}>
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
        <div className="grid grid-cols-3 gap-2 text-center">
          <button type="button" onClick={onOpenWatched} className="rounded-xl bg-[#102d46] px-2 py-3 transition hover:bg-[#15395a]">
            <p className="text-[11px] text-sky-100/70">Gezien</p>
            <p className="text-xl font-black tabular-nums text-white">{watched.length}</p>
          </button>
          <div className="rounded-xl bg-[#102d46] px-2 py-3">
            <p className="text-[11px] text-sky-100/70">Beoordeeld</p>
            <p className="text-xl font-black tabular-nums text-white">{movieRatings.length}</p>
          </div>
          <div className="rounded-xl bg-[#102d46] px-2 py-3">
            <p className="text-[11px] text-sky-100/70">Gemiddeld</p>
            <p className="text-xl font-black tabular-nums text-amber-200">{average}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="taste-dna" className={card}>
        <h2 id="taste-dna" className="text-lg font-black tracking-tight">Smaak-DNA</h2>
        {profile.genres.length ? (
          <ul className="space-y-2.5">
            {profile.genres.map((genre) => (
              <li key={genre.name} className="grid grid-cols-[7rem_1fr] items-center gap-3 text-sm">
                <span className="truncate font-semibold">{genre.name}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-[#102d46]" aria-label={`${genre.films} ${genre.films === 1 ? 'film' : 'films'}`}>
                  <span className="block h-full rounded-full bg-gradient-to-r from-rose-500 to-rose-300" style={{ width: `${Math.max(8, (genre.score / maxScore) * 100)}%` }} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-sky-100/80">Nog geen gegevens. Markeer films als gezien om je smaak-DNA te zien.</p>
        )}
        {profile.decade && (
          <p className="border-t border-sky-200/15 pt-3 text-sm text-sky-100/85">
            Jouw decennium: <strong className="text-white">{decadeLabel(profile.decade)}</strong>
          </p>
        )}
      </section>
    </div>
  );
}
