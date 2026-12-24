'use client';

import { useEffect, useRef, useState } from 'react';
import HeroSpotlight from './HeroSpotlight';
import Icon from './Icon';
import type { Movie } from './types';
import { filmRuntimeLabel } from './filmRuntime';
import { useMovieMetadata } from '../lib/friends/useFriendData';
import { calculateMatchScore, type MatchPreferences } from '../lib/recommendations/matchScore';
import type { TopMovie } from '../lib/top50/useTopMovies';

interface Top50PageProps {
  ranking: TopMovie[];
  allMovies: Movie[];
  watchedIds: number[];
  watchlistIds: number[];
  myRatings: Record<number, number>;
  matchPreferences: MatchPreferences;
  selectedPlatforms: string[];
  onToggleWatchlist: (movie: Movie) => void;
  onToggleWatched: (movie: Movie) => void;
  onSelectPerson: (name: string, department: 'Acting' | 'Directing') => void;
}

const LIST_SIZE = 50;
const formatRating = (rating: number) => rating.toFixed(1).replace('.', ',');
// De ranglijst van alle gebruikers samen: alle films onder elkaar, met een grote poster.
export default function Top50Page({
  ranking, allMovies, watchedIds, watchlistIds, myRatings, matchPreferences, selectedPlatforms,
  onToggleWatchlist, onToggleWatched, onSelectPerson,
}: Top50PageProps) {
  const getMovie = useMovieMetadata(ranking.map((item) => item.movieId), allMovies);
  const [openMovie, setOpenMovie] = useState<Movie | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  // Pas naar boven als de film getekend is, anders houdt de browser de aangeklikte plek in beeld.
  useEffect(() => {
    if (!openMovie) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [openMovie]);

  // Terug naar de film die je had aangeklikt, anders begin je weer bovenaan de lange lijst.
  const closeMovie = () => {
    const id = openMovie?.id;
    setOpenMovie(null);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      listRef.current?.querySelector(`[data-movie-id="${id}"]`)?.scrollIntoView({ block: 'center' });
    }));
  };

  const isSeen = (id: number) => watchedIds.includes(id) || myRatings[id] !== undefined;
  const seenCount = ranking.filter((item) => isSeen(item.movieId)).length;
  const open = (movie: Movie) => setOpenMovie({
    ...movie,
    match_percentage: calculateMatchScore({ ...movie, genres: movie.genres || [] }, matchPreferences),
  });

  const watchlistButton = (movie: Movie) => {
    const saved = watchlistIds.includes(movie.id);
    return (
      <button
        type="button"
        onClick={() => onToggleWatchlist(movie)}
        aria-pressed={saved}
        aria-label={saved ? `Verwijder ${movie.title} uit watchlist` : `Zet ${movie.title} op je watchlist`}
        className={`relative z-[2] inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${saved ? 'bg-rose-500 text-white' : 'bg-white/10 text-sky-50 hover:bg-white/20'}`}
      >
        <Icon name="bookmark" filled={saved} className="h-4 w-4" />
        Watchlist
      </button>
    );
  };
  const seenMark = (
    <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
      Gezien
    </span>
  );

  const row = (item: TopMovie, position: number) => {
    const movie = getMovie(item.movieId);
    const facts = movie ? [movie.release_date?.slice(0, 4), filmRuntimeLabel(movie), movie.genres?.slice(0, 2).join(', ')].filter(Boolean).join(' · ') : '';
    return (
      <li key={item.movieId} data-movie-id={item.movieId} className="group relative flex items-center gap-4 sm:gap-7 xl:gap-12">
        {movie && <button type="button" onClick={() => open(movie)} aria-label={`Open ${movie.title}, nummer ${position}`} className="absolute inset-0 z-[1] rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300" />}
        <span aria-hidden="true" className="hidden w-24 shrink-0 text-center text-7xl font-black tabular-nums leading-none tracking-[-0.06em] text-white sm:block xl:w-40 xl:text-9xl">{position}</span>
        <div className="aspect-[2/3] w-[140px] shrink-0 overflow-hidden rounded-2xl bg-[#244967] shadow-[0_16px_28px_-16px_rgba(0,0,0,.75)] sm:w-[200px] lg:w-[240px] xl:w-[300px]">
          {/* eslint-disable-next-line @next/next/no-img-element -- poster van TMDB, net als op de andere kaarten */}
          {movie?.poster_path && <img src={`https://image.tmdb.org/t/p/w500${movie.poster_path}`} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] motion-reduce:transform-none" />}
        </div>
        <div className="min-w-0 flex-1">
          <span aria-hidden="true" className="mb-2 block text-5xl font-black tabular-nums leading-none tracking-[-0.06em] text-white sm:hidden">{position}</span>
          <h2 className="line-clamp-3 text-lg font-extrabold leading-tight tracking-[-0.02em] text-white sm:text-2xl lg:text-3xl xl:text-4xl">{movie?.title ?? 'Laden…'}</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-sky-100/75 sm:text-sm xl:text-base">{facts}</p>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-xs sm:mt-3 sm:text-sm">
            <strong className="text-2xl font-black tabular-nums text-amber-300 sm:text-3xl xl:hidden">{formatRating(item.average)}</strong>
            {isSeen(item.movieId) && seenMark}
          </p>
          {movie?.overview && <p className="mt-3 hidden max-w-[75ch] text-sm leading-relaxed text-sky-100/85 sm:line-clamp-3 xl:line-clamp-4 xl:text-base xl:leading-relaxed">{movie.overview}</p>}
          {movie && <div className="mt-3 sm:mt-4">{watchlistButton(movie)}</div>}
        </div>
        {/* Op een breed scherm staat het cijfer groot aan de rechterkant. */}
        <strong className="hidden w-44 shrink-0 text-center text-7xl font-black tabular-nums tracking-[-0.05em] text-amber-300 xl:block">{formatRating(item.average)}</strong>
      </li>
    );
  };

  return (
    <div className="space-y-8 pb-6 text-sky-50">
      {openMovie && (
        <HeroSpotlight
          movie={openMovie}
          watchlistIds={watchlistIds}
          watchedIds={watchedIds}
          matchPreferences={matchPreferences}
          selectedPlatforms={selectedPlatforms}
          onToggleWatchlist={onToggleWatchlist}
          onToggleWatched={onToggleWatched}
          onSelectPerson={onSelectPerson}
          onSelectMovie={closeMovie}
          backLabel="Terug naar de Top 50"
        />
      )}

      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="text-3xl font-black tracking-[-0.035em] text-white sm:text-4xl">FilmMatch Top 50</h1>
          <p className="mt-1 text-sm text-sky-100/85 sm:text-base">De favoriete films van alle FilmMatch-gebruikers samen.</p>
        </div>
        <div className="w-full sm:w-64">
          <p className="text-sm text-sky-100/85">Jij zag er <strong className="text-white">{seenCount}</strong> van de {ranking.length}</p>
          <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-emerald-400" style={{ width: `${ranking.length ? (seenCount / ranking.length) * 100 : 0}%` }} />
          </div>
        </div>
      </header>

      <ol ref={listRef} aria-label="Top 50" className="space-y-6 sm:space-y-9">
        {ranking.map((item, index) => row(item, index + 1))}
      </ol>

      <p className="text-sm text-sky-100/75">
        {ranking.length < LIST_SIZE && `Nog ${LIST_SIZE - ranking.length} ${LIST_SIZE - ranking.length === 1 ? 'plek' : 'plekken'} vrij: geef films een cijfer en help de lijst vol te maken. `}
        Films met meer stemmen wegen zwaarder. Je ziet alleen gemiddelden, nooit wie welk cijfer gaf.
      </p>
    </div>
  );
}
