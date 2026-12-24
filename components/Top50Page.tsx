'use client';

import { useEffect, useState } from 'react';
import HeroSpotlight from './HeroSpotlight';
import Icon from './Icon';
import type { Movie } from './types';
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
// Tot en met deze plek staat de lijst op een breed scherm naast de top 3.
const BESIDE_UNTIL = 8;
const formatRating = (rating: number) => rating.toFixed(1).replace('.', ',');
const poster = (movie: Movie | undefined, size: 'w185' | 'w500') => movie?.poster_path ? `https://image.tmdb.org/t/p/${size}${movie.poster_path}` : null;

// De ranglijst van alle gebruikers samen: de eerste drie groot, de rest als genummerde lijst.
export default function Top50Page({
  ranking, allMovies, watchedIds, watchlistIds, myRatings, matchPreferences, selectedPlatforms,
  onToggleWatchlist, onToggleWatched, onSelectPerson,
}: Top50PageProps) {
  const getMovie = useMovieMetadata(ranking.map((item) => item.movieId), allMovies);
  const [openMovie, setOpenMovie] = useState<Movie | null>(null);
  // Pas naar boven als de film getekend is, anders houdt de browser de aangeklikte plek in beeld.
  useEffect(() => {
    if (!openMovie) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [openMovie]);

  const isSeen = (id: number) => watchedIds.includes(id) || myRatings[id] !== undefined;
  const seenCount = ranking.filter((item) => isSeen(item.movieId)).length;
  const open = (movie: Movie) => setOpenMovie({
    ...movie,
    match_percentage: calculateMatchScore({ ...movie, genres: movie.genres || [] }, matchPreferences),
  });
  const votesText = (votes: number) => `${votes} stemmen`;

  const watchlistButton = (movie: Movie) => {
    const saved = watchlistIds.includes(movie.id);
    return (
      <button
        type="button"
        onClick={() => onToggleWatchlist(movie)}
        aria-pressed={saved}
        aria-label={saved ? `Verwijder ${movie.title} uit watchlist` : `Zet ${movie.title} op je watchlist`}
        className={`relative z-[2] flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${saved ? 'bg-rose-500 text-white' : 'bg-white/[.07] text-sky-50 hover:bg-white/15'}`}
      >
        <Icon name="bookmark" filled={saved} className="h-[18px] w-[18px]" />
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
    const image = poster(movie, 'w185');
    return (
      <li key={item.movieId} className="relative flex break-inside-avoid items-center gap-3 rounded-xl py-2 pr-1 transition hover:bg-white/[.05] sm:gap-4">
        {movie && <button type="button" onClick={() => open(movie)} aria-label={`Open ${movie.title}, nummer ${position}`} className="absolute inset-0 z-[1] rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300" />}
        <span aria-hidden="true" className="w-8 shrink-0 text-right text-xl font-black tabular-nums tracking-[-0.04em] text-sky-100/60 sm:w-10 sm:text-2xl">{position}</span>
        <span className="h-[72px] w-12 shrink-0 overflow-hidden rounded-lg bg-[#244967]">
          {/* eslint-disable-next-line @next/next/no-img-element -- poster van TMDB, net als op de andere kaarten */}
          {image && <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />}
        </span>
        <span className="min-w-0 flex-1">
          <strong className="line-clamp-2 text-[0.9375rem] font-bold leading-snug text-white">{movie?.title ?? 'Laden…'}</strong>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-sky-100/75">
            <span>{movie?.release_date?.slice(0, 4)}</span>
            {isSeen(item.movieId) && seenMark}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <strong className="block text-lg font-black leading-tight tabular-nums text-amber-300">{formatRating(item.average)}</strong>
          <span className="block text-[11px] text-sky-100/70">{votesText(item.votes)}</span>
        </span>
        {movie ? watchlistButton(movie) : <span className="h-10 w-10 shrink-0" />}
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
          onSelectMovie={() => setOpenMovie(null)}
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

      {/* Op een breed scherm staan de volgende vijf naast de top 3, en de rest in twee kolommen eronder. */}
      <div className="space-y-8 xl:grid xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] xl:items-start xl:gap-12 xl:space-y-0">
      <ol className="grid grid-cols-3 gap-3 sm:gap-6 xl:gap-5" aria-label="De eerste drie">
        {ranking.slice(0, 3).map((item, index) => {
          const movie = getMovie(item.movieId);
          const image = poster(movie, 'w500');
          return (
            <li key={item.movieId} className="group relative min-w-0">
              {movie && <button type="button" onClick={() => open(movie)} aria-label={`Open ${movie.title}, nummer ${index + 1}`} className="absolute inset-0 z-[1] rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300" />}
              <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-[#244967] shadow-[0_16px_28px_-16px_rgba(0,0,0,.75)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- poster van TMDB, net als op de andere kaarten */}
                {image && <img src={image} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] motion-reduce:transform-none" />}
                <span aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0b1d30]/95 via-[#0b1d30]/55 to-transparent px-3 pb-1 pt-12 text-5xl font-black leading-none tracking-[-0.06em] text-white sm:px-4 sm:pb-2 sm:text-7xl">{index + 1}</span>
              </div>
              <h2 className="mt-2.5 line-clamp-2 text-sm font-bold leading-snug text-white sm:text-lg">{movie?.title ?? 'Laden…'}</h2>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-xs text-sky-100/75 sm:text-sm">
                <strong className="text-base font-black tabular-nums text-amber-300 sm:text-xl">{formatRating(item.average)}</strong>
                <span>{votesText(item.votes)}</span>
              </p>
              {isSeen(item.movieId) && <p className="mt-0.5 text-xs">{seenMark}</p>}
            </li>
          );
        })}
      </ol>

      {ranking.length > 3 && <ol start={4} aria-label="Nummer 4 tot en met 8">{ranking.slice(3, BESIDE_UNTIL).map((item, index) => row(item, index + 4))}</ol>}
      </div>

      {ranking.length > BESIDE_UNTIL && (
        <ol start={BESIDE_UNTIL + 1} aria-label={`Nummer ${BESIDE_UNTIL + 1} en verder`} className="max-xl:-mt-8 xl:columns-2 xl:gap-x-12">
          {ranking.slice(BESIDE_UNTIL).map((item, index) => row(item, index + BESIDE_UNTIL + 1))}
        </ol>
      )}

      <p className="text-sm text-sky-100/75">
        {ranking.length < LIST_SIZE && `Nog ${LIST_SIZE - ranking.length} ${LIST_SIZE - ranking.length === 1 ? 'plek' : 'plekken'} vrij: geef films een cijfer en help de lijst vol te maken. `}
        Films met meer stemmen wegen zwaarder. Je ziet alleen gemiddelden, nooit wie welk cijfer gaf.
      </p>
    </div>
  );
}
