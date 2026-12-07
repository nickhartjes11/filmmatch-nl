'use client';

import Image from 'next/image';
import { buildFilmProfile, formatScore, type FilmDifference, type GenreCredits } from '../lib/filmmatch/filmProfile';
import type { DailyFiveState } from '../lib/filmmatch/dailyFive';
import { DailyFiveDots } from './DailyFive';
import type { Movie, MovieRating } from './types';

interface TasteProfileProps {
  watched: Movie[];
  movieRatings: MovieRating[];
  ratingsByMovieId: Record<number, number>;
  watchedCredits?: Record<number, GenreCredits>;
  dailyFive: DailyFiveState | null;
  onOpenDailyFive: () => void;
  onOpenWatched: () => void;
  onSelectMovie: (movieId: number) => void;
  card: string;
}

const posterUrl = (path: string) => (path.startsWith('/') ? `https://image.tmdb.org/t/p/w185${path}` : path);

// Eén film met jouw cijfer naast dat van IMDb (guilty pleasure of overschat).
function DifferenceFilm({ label, emoji, item, onSelect }: { label: string; emoji: string; item: FilmDifference; onSelect: (id: number) => void }) {
  return (
    <button type="button" onClick={() => onSelect(item.movie.id)} className="flex w-full items-center gap-3 rounded-xl bg-[#102d46] p-2.5 text-left transition hover:bg-[#15395a]">
      <span className="relative block aspect-[2/3] w-11 shrink-0 overflow-hidden rounded-lg bg-[#173553]">
        {item.movie.poster_path && <Image src={posterUrl(item.movie.poster_path)} alt="" fill unoptimized sizes="44px" className="object-cover" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-sky-100/70"><span aria-hidden="true">{emoji} </span>{label}</span>
        <strong className="block truncate text-white">{item.movie.title}</strong>
        <span className="text-xs text-sky-100/80">
          Jij <strong className="text-amber-200">{formatScore(item.own)}</strong> · IMDb {formatScore(item.imdb)}
        </span>
      </span>
    </button>
  );
}

// Tabblad Filmprofiel: je dagelijkse vijf, je filmtype en wat jou anders maakt.
export default function TasteProfile({ watched, movieRatings, ratingsByMovieId, watchedCredits, dailyFive, onOpenDailyFive, onOpenWatched, onSelectMovie, card }: TasteProfileProps) {
  const profile = buildFilmProfile(watched, ratingsByMovieId, watchedCredits);
  const remaining = dailyFive ? dailyFive.movies.filter((movie) => !dailyFive.done[movie.id]).length : 0;
  // Gezien telt ook films die je een cijfer gaf (bijv. bij je registratie), zodat het klopt met Beoordeeld.
  const seenCount = new Set([...watched.map((movie) => movie.id), ...movieRatings.map((item) => item.movie_id)]).size;
  const versus = profile.versusImdb;
  const hasDifferences = Boolean(versus || profile.guiltyPleasure || profile.overrated || profile.highestGenre || profile.standout);
  const average = movieRatings.length
    ? (movieRatings.reduce((sum, item) => sum + item.rating, 0) / movieRatings.length).toFixed(1).replace('.', ',')
    : '—';

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section aria-labelledby="taste-today" className={card.replace('space-y-5', 'space-y-3') + ' lg:col-span-2'}>
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="text-3xl leading-none">🎯</span>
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
      </section>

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
          <p className="text-sm text-sky-100/80">Geef minstens 3 films een cijfer, dan vertellen we wat voor kijker jij bent. Je 5 van vandaag zijn een snelle manier om te beginnen.</p>
        )}
        <div className="grid grid-cols-3 gap-2 text-center">
          <button type="button" onClick={onOpenWatched} className="rounded-xl bg-[#102d46] px-2 py-3 transition hover:bg-[#15395a]">
            <p className="text-[11px] text-sky-100/70">Gezien</p>
            <p className="text-xl font-black tabular-nums text-white">{seenCount}</p>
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

      <section aria-labelledby="taste-different" className={card}>
        <h2 id="taste-different" className="text-lg font-black tracking-tight">Wat jou anders maakt</h2>
        {hasDifferences ? (
          <div className="space-y-3">
            {versus && (
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="text-2xl leading-none">{versus.difference <= -0.3 ? '🧐' : versus.difference >= 0.3 ? '😊' : '⚖️'}</span>
                <p className="text-sm leading-relaxed text-sky-100/85">
                  <strong className="block text-base text-white">
                    {versus.difference <= -0.3 ? 'Je bent strenger dan gemiddeld' : versus.difference >= 0.3 ? 'Je bent milder dan gemiddeld' : 'Je zit op één lijn met IMDb'}
                  </strong>
                  {Math.abs(versus.difference) >= 0.05
                    ? <>Je geeft films gemiddeld <strong className="text-white">{formatScore(Math.abs(versus.difference))} {versus.difference < 0 ? 'lager' : 'hoger'}</strong> dan IMDb</>
                    : <>Je cijfers liggen gemiddeld precies op die van IMDb</>}
                  {' '}(over {versus.films} films).
                </p>
              </div>
            )}
            {profile.guiltyPleasure && <DifferenceFilm label="Guilty pleasure" emoji="💖" item={profile.guiltyPleasure} onSelect={onSelectMovie} />}
            {profile.overrated && <DifferenceFilm label="Overschat volgens jou" emoji="🙄" item={profile.overrated} onSelect={onSelectMovie} />}
            {profile.highestGenre && (
              <ul className="space-y-1.5 border-t border-sky-200/15 pt-3 text-sm text-sky-100/85">
                {profile.highestGenre && (
                  <li>⬆️ Hoogste cijfers: <strong className="text-white">{profile.highestGenre.name.toLowerCase()}</strong>, gemiddeld <strong className="text-amber-200">{formatScore(profile.highestGenre.average)}</strong> <span className="text-sky-100/60">({profile.highestGenre.films} films)</span></li>
                )}
                {profile.lowestGenre && (
                  <li>⬇️ Laagste cijfers: <strong className="text-white">{profile.lowestGenre.name.toLowerCase()}</strong>, gemiddeld <strong className="text-amber-200">{formatScore(profile.lowestGenre.average)}</strong> <span className="text-sky-100/60">({profile.lowestGenre.films} films)</span></li>
                )}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-sm text-sky-100/80">Beoordeel nog een paar films, dan laten we zien hoe jouw smaak afwijkt van die van anderen. Je 5 van vandaag helpen daarbij.</p>
        )}
      </section>
    </div>
  );
}
