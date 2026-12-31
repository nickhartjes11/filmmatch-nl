'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { MovieCard } from './MovieGrid';
import { sectionTitle } from './ui';
import type { Movie } from './types';
import { buildFriendPicks } from '../lib/friends/friendInsights';
import { useFriendRatings, useMovieMetadata } from '../lib/friends/useFriendData';
import { calculateMatchScore, type MatchPreferences } from '../lib/recommendations/matchScore';
import { isFeatureFilm } from '../lib/featureFilms';
import { ALL_PLATFORM_NAMES } from '../lib/filmmatch/catalog';

// "Favorieten van je vrienden" op Aanbevolen: films die vrienden een 8 of hoger gaven en die jij nog niet zag.
interface FriendPicksRailProps {
  friends: Array<{ id: string; display_name: string }>;
  myRatings: Record<number, number>;
  watchedIds: number[];
  watchlistIds: number[];
  allMovies: Movie[];
  matchPreferences?: MatchPreferences;
  selectedPlatforms: string[];
  onSelectMovie: (movie: Movie) => void;
  onToggleWatchlist: (movie: Movie) => void;
  onToggleWatched: (movie: Movie) => void;
  onEditRating?: (movie: Movie) => void;
  onDismissMovie?: (movie: Movie) => void;
}

const MIN_PICKS = 3;
const MAX_PICKS = 25;

export default function FriendPicksRail({
  friends,
  myRatings,
  watchedIds,
  watchlistIds,
  allMovies,
  matchPreferences,
  selectedPlatforms,
  onSelectMovie,
  onToggleWatchlist,
  onToggleWatched,
  onEditRating,
  onDismissMovie,
}: FriendPicksRailProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const friendIds = useMemo(() => friends.map((friend) => friend.id), [friends]);
  const { rows } = useFriendRatings(friendIds);
  // Ook films die je een ❤️ of ✕ gaf ken je al.
  const picks = useMemo(() => {
    const knownIds = new Set([
      ...watchedIds,
      ...(matchPreferences?.favoriteMovies ?? []).map((movie) => movie.id),
      ...(matchPreferences?.dislikedMovies ?? []).map((movie) => movie.id),
    ]);
    return buildFriendPicks(rows, myRatings, knownIds, MAX_PICKS * 2);
  }, [rows, myRatings, watchedIds, matchPreferences]);
  const getMovie = useMovieMetadata(picks.map((pick) => pick.movieId), allMovies);

  // Geen dienst gekozen: dan tellen ze alle vijf, net als bij de andere rijen. Nooit films die nergens te streamen zijn.
  const platforms = selectedPlatforms.length ? selectedPlatforms : ALL_PLATFORM_NAMES;
  const items = picks
    .map((pick) => {
      const known = getMovie(pick.movieId);
      if (!known?.poster_path || !isFeatureFilm(known)) return null;
      // Net als de andere rijen op Aanbevolen: alleen wat je op jouw diensten kunt kijken. Op Vrienden zie je alles.
      if (!known.providers?.some((provider) => platforms.includes(provider.provider_name))) return null;
      const movie: Movie = matchPreferences && known.genres?.length
        ? { ...known, match_percentage: calculateMatchScore({ ...known, genres: known.genres }, matchPreferences) }
        : known;
      // Geen naam of cijfer op het kaartje: dat zie je pas als je de film opent.
      return { movie, fans: pick.fans.length };
    })
    .filter((item): item is { movie: Movie; fans: number } => item !== null)
    // Meer fans eerst, daarna de beste matchscore.
    .sort((a, b) => b.fans - a.fans || (b.movie.match_percentage ?? 0) - (a.movie.match_percentage ?? 0))
    .slice(0, MAX_PICKS);

  // Films komen in stukjes binnen: houd de rij vooraan tot je zelf schuift.
  const userScrolled = useRef(false);
  const itemKey = items.map(({ movie }) => movie.id).join(',');
  useLayoutEffect(() => {
    if (railRef.current && !userScrolled.current) railRef.current.scrollLeft = 0;
  }, [itemKey]);

  if (items.length < MIN_PICKS) return null;

  const markScrolled = () => { userScrolled.current = true; };
  const scrollRail = (direction: -1 | 1) => {
    markScrolled();
    railRef.current?.scrollBy({ left: direction * railRef.current.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <section className="space-y-3" aria-label="Favorieten van je vrienden">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className={sectionTitle}>
            Favorieten van je vrienden
          </h2>
        </div>
        <div className="hidden shrink-0 gap-2 md:flex">
          <button type="button" onClick={() => scrollRail(-1)} aria-label="Vorige films: Favorieten van je vrienden" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[.07] text-sm text-sky-50 transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">←</button>
          <button type="button" onClick={() => scrollRail(1)} aria-label="Volgende films: Favorieten van je vrienden" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[.07] text-sm text-sky-50 transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">→</button>
        </div>
      </div>
      <div
        ref={railRef}
        onPointerDown={markScrolled}
        onWheel={markScrolled}
        onKeyDown={markScrolled}
        tabIndex={0}
        role="region"
        aria-label="Filmrij: Favorieten van je vrienden"
        className="flex snap-x snap-proximity gap-3 overflow-x-auto overscroll-x-contain -mx-1 px-1 pb-4 pt-2 max-sm:-mx-4 max-sm:scroll-px-4 max-sm:px-4 sm:scroll-px-1 sm:gap-4 [scrollbar-color:rgba(96,165,250,0.3)_transparent] [scrollbar-width:thin]"
      >
        {items.map(({ movie }) => (
          <MovieCard
            key={movie.id}
            movie={movie}
            railCard
            hideProviders={selectedPlatforms.length > 0}
            watchlistIds={watchlistIds}
            watchedIds={watchedIds}
            ratings={myRatings}
            onSelectMovie={onSelectMovie}
            onEditRating={onEditRating}
            onToggleWatchlist={onToggleWatchlist}
            onToggleWatched={onToggleWatched}
            onDismissRecommendation={onDismissMovie}
            showMatchScore={typeof movie.match_percentage === 'number'}
          />
        ))}
      </div>
    </section>
  );
}
 