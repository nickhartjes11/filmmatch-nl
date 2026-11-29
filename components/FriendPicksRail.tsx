'use client';

import { useMemo, useRef } from 'react';
import { MovieCard } from './MovieGrid';
import type { Movie } from './types';
import { buildFriendPicks } from '../lib/friends/friendInsights';
import { formatRating, useFriendRatings, useMovieMetadata } from '../lib/friends/useFriendData';
import { calculateMatchScore, type MatchPreferences } from '../lib/recommendations/matchScore';

// "Favorieten van je vrienden" op Aanbevolen: films die vrienden een 8 of hoger gaven en die jij nog niet zag.
interface FriendPicksRailProps {
  friends: Array<{ id: string; display_name: string }>;
  myRatings: Record<number, number>;
  watchedIds: number[];
  watchlistIds: number[];
  allMovies: Movie[];
  matchPreferences?: MatchPreferences;
  onSelectMovie: (movie: Movie) => void;
  onToggleWatchlist: (movie: Movie) => void;
  onToggleWatched: (movie: Movie) => void;
  onEditRating?: (movie: Movie) => void;
}

const MIN_PICKS = 3;

export default function FriendPicksRail({
  friends,
  myRatings,
  watchedIds,
  watchlistIds,
  allMovies,
  matchPreferences,
  onSelectMovie,
  onToggleWatchlist,
  onToggleWatched,
  onEditRating,
}: FriendPicksRailProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const friendIds = useMemo(() => friends.map((friend) => friend.id), [friends]);
  const { rows, avatars } = useFriendRatings(friendIds);
  const picks = useMemo(() => buildFriendPicks(rows, myRatings, new Set(watchedIds), 25), [rows, myRatings, watchedIds]);
  const getMovie = useMovieMetadata(picks.map((pick) => pick.movieId), allMovies);

  const firstNameOf = (id: string) => (friends.find((friend) => friend.id === id)?.display_name.trim() || 'Vriend').split(/\s+/)[0];

  const items = picks
    .map((pick) => {
      const known = getMovie(pick.movieId);
      if (!known?.poster_path) return null;
      const movie: Movie = matchPreferences && known.genres?.length
        ? { ...known, match_percentage: calculateMatchScore({ ...known, genres: known.genres }, matchPreferences) }
        : known;
      const [fan, ...others] = pick.fans;
      const note = { name: firstNameOf(fan.friendId), avatarId: (avatars[fan.friendId] ?? null) as string | null, seed: fan.friendId, rating: formatRating(fan.rating), others: others.length };
      return { movie, note, fans: pick.fans.length };
    })
    .filter((item): item is { movie: Movie; note: { name: string; avatarId: string | null; seed: string; rating: string; others: number }; fans: number } => item !== null)
    // Meer fans eerst, daarna de beste matchscore.
    .sort((a, b) => b.fans - a.fans || (b.movie.match_percentage ?? 0) - (a.movie.match_percentage ?? 0));

  if (items.length < MIN_PICKS) return null;

  const scrollRail = (direction: -1 | 1) => {
    railRef.current?.scrollBy({ left: direction * railRef.current.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <section className="space-y-3" aria-label="Favorieten van je vrienden">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold tracking-tight text-slate-100 md:text-xl">
            Favorieten van je vrienden <span aria-hidden="true">❤️</span>
          </h2>
        </div>
        <div className="hidden shrink-0 gap-2 md:flex">
          <button type="button" onClick={() => scrollRail(-1)} aria-label="Vorige films: Favorieten van je vrienden" className="flex h-9 w-9 items-center justify-center rounded-full border border-blue-200/15 bg-[#2c5779] text-sm text-blue-100 transition hover:border-blue-400/50 hover:bg-blue-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">←</button>
          <button type="button" onClick={() => scrollRail(1)} aria-label="Volgende films: Favorieten van je vrienden" className="flex h-9 w-9 items-center justify-center rounded-full border border-blue-200/15 bg-[#2c5779] text-sm text-blue-100 transition hover:border-blue-400/50 hover:bg-blue-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">→</button>
        </div>
      </div>
      <div
        ref={railRef}
        tabIndex={0}
        role="region"
        aria-label="Filmrij: Favorieten van je vrienden"
        className="flex snap-x snap-proximity gap-3 overflow-x-auto overscroll-x-contain px-1 pb-4 pt-2 sm:gap-4 [scrollbar-color:rgba(96,165,250,0.3)_transparent] [scrollbar-width:thin]"
      >
        {items.map(({ movie, note }) => (
          <MovieCard
            key={movie.id}
            movie={movie}
            railCard
            friendNote={note}
            watchlistIds={watchlistIds}
            watchedIds={watchedIds}
            ratings={myRatings}
            onSelectMovie={onSelectMovie}
            onEditRating={onEditRating}
            onToggleWatchlist={onToggleWatchlist}
            onToggleWatched={onToggleWatched}
            showMatchScore={typeof movie.match_percentage === 'number'}
          />
        ))}
      </div>
    </section>
  );
}
 