'use client';

import { useEffect, useRef, useState } from 'react';
import HeroSpotlight from './HeroSpotlight';
import Icon from './Icon';
import StreamingLogo from './StreamingLogo';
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
        className={`relative z-[2] inline-flex min-h-9 min-w-10 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${saved ? 'bg-rose-500 text-white' : 'bg-white/10 text-sky-50 hover:bg-white/20'}`}
      >
        <Icon name="bookmark" filled={saved} className="h-4 w-4" />
        <span className="max-sm:hidden">Watchlist</span>
      </button>
    );
  };
  const seenMark = (
    <span className="inline-flex min-h-9 items-center gap-1 text-xs font-bold text-emerald-300">
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
      Gezien
    </span>
  );

  // Waar je de film kunt zien: jouw diensten vooraan in kleur, de andere grijs (net als in de bovenbalk).
  const isMine = (name: string) => !selectedPlatforms.length || selectedPlatforms.includes(name);
  const streamingLogos = (movie: Movie) => {
    const providers = [...(movie.providers ?? [])].sort((a, b) => Number(isMine(b.provider_name)) - Number(isMine(a.provider_name)));
    if (!providers.length) return <p className="text-xs text-sky-100/75">Nu niet te streamen</p>;
    return (
      <ul aria-label="Te zien op" className="flex flex-wrap items-center gap-1.5">
        {providers.map((provider) => {
          const mine = isMine(provider.provider_name);
          return (
            <li key={provider.provider_id} title={mine ? provider.provider_name : `${provider.provider_name} (heb je niet)`} className={`flex ${mine ? '' : 'opacity-45 grayscale'}`}>
              <StreamingLogo name={provider.provider_name} logoPath={provider.logo_path} className="h-7 w-7 rounded-lg" />
              {!mine && <span className="sr-only">(heb je niet)</span>}
            </li>
          );
        })}
      </ul>
    );
  };

  const row = (item: TopMovie, position: number) => {
    const movie = getMovie(item.movieId);
    const facts = movie ? [movie.release_date?.slice(0, 4), filmRuntimeLabel(movie), movie.genres?.slice(0, 2).join(', ')].filter(Boolean).join(' · ') : '';
    return (
      <li key={item.movieId} data-movie-id={item.movieId} className="group relative isolate flex items-center gap-4 rounded-2xl sm:gap-6 sm:overflow-hidden sm:bg-[#0f2a41]/45 sm:py-4 sm:pl-3">
        {/* Een scène uit de film, die naar links overloopt in de achtergrond. Op een telefoon is daar geen plek voor. */}
        {movie?.backdrop_path && (
          <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 hidden w-[62%] sm:block">
            {/* eslint-disable-next-line @next/next/no-img-element -- beeld van TMDB, net als de posters */}
            <img src={`https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`} alt="" loading="lazy" className="h-full w-full object-cover object-[center_25%] opacity-30 transition duration-700 [mask-image:linear-gradient(to_right,transparent,black_65%)] motion-reduce:transition-none xl:opacity-75 xl:group-hover:opacity-95" />
            <div className="absolute inset-y-0 right-0 w-64 bg-gradient-to-l from-[#0b1d30]/85 to-transparent" />
          </div>
        )}
        {movie && <button type="button" onClick={() => open(movie)} aria-label={`Open ${movie.title}, nummer ${position}`} className="absolute inset-0 z-[1] rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300" />}
        <span aria-hidden="true" className="hidden w-16 shrink-0 text-center text-5xl font-black tabular-nums leading-none tracking-[-0.05em] text-white sm:block">{position}</span>
        <div className="aspect-[2/3] w-28 shrink-0 overflow-hidden rounded-xl bg-[#244967] shadow-[0_12px_20px_-12px_rgba(0,0,0,.7)] sm:w-36">
          {/* eslint-disable-next-line @next/next/no-img-element -- poster van TMDB, net als op de andere kaarten */}
          {movie?.poster_path && <img src={`https://image.tmdb.org/t/p/w342${movie.poster_path}`} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] motion-reduce:transform-none" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-baseline justify-between sm:hidden">
            <span aria-hidden="true" className="text-2xl font-black tabular-nums leading-none tracking-[-0.05em] text-white">{position}</span>
            <strong className="text-xl font-black tabular-nums leading-none text-amber-300">{formatRating(item.average)}</strong>
          </div>
          <h2 className="line-clamp-2 text-[1.0625rem] font-extrabold leading-tight tracking-[-0.015em] text-white sm:text-2xl">{movie?.title ?? 'Laden…'}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-sky-100/75 sm:text-sm">{facts}</p>
          {movie?.overview && <p className="mt-1.5 hidden max-w-[68ch] text-[0.9375rem] leading-normal text-sky-100/85 sm:line-clamp-3">{movie.overview}</p>}
          {/* Wat je al zag, hoeft niet meer op je watchlist. */}
          {movie && (
            <div className="mt-1.5 flex items-center justify-between gap-3 sm:mt-2 sm:justify-start sm:gap-4">
              {streamingLogos(movie)}
              {isSeen(item.movieId) ? seenMark : watchlistButton(movie)}
            </div>
          )}
        </div>
        <strong className="hidden w-24 shrink-0 text-center text-5xl font-black tabular-nums tracking-[-0.04em] text-amber-300 [text-shadow:0_2px_14px_rgba(0,0,0,.6)] sm:mr-4 sm:block">{formatRating(item.average)}</strong>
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

      <ol ref={listRef} aria-label="Top 50" className="space-y-5">
        {ranking.map((item, index) => row(item, index + 1))}
      </ol>

      <p className="text-sm text-sky-100/75">
        {ranking.length < LIST_SIZE && `Nog ${LIST_SIZE - ranking.length} ${LIST_SIZE - ranking.length === 1 ? 'plek' : 'plekken'} vrij: geef films een cijfer en help de lijst vol te maken. `}
        Films met meer stemmen wegen zwaarder. Je ziet alleen gemiddelden, nooit wie welk cijfer gaf.
      </p>
    </div>
  );
}
