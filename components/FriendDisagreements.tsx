'use client';

import { useMemo } from 'react';
import type { FriendActivityItem, Movie } from './types';
import { buildDisagreements } from '../lib/friends/friendInsights';
import { avatarGradient, formatRating, useFriendRatings, useMovieMetadata } from '../lib/friends/useFriendData';

// "Hier zijn jullie het oneens over": films waar jouw cijfer en dat van een vriend ver uit elkaar liggen.
interface FriendDisagreementsProps {
  friends: Array<{ id: string; display_name: string }>;
  myRatings: Record<number, number>;
  allMovies: Movie[];
  // Alleen deze vriend tonen (filter op Vriendenactiviteit).
  activeFriendId?: string;
  onOpen: (item: FriendActivityItem, movie: Movie | null) => void;
}

const POSTER_BASE = 'https://image.tmdb.org/t/p/w185';

export default function FriendDisagreements({ friends, myRatings, allMovies, activeFriendId, onOpen }: FriendDisagreementsProps) {
  const friendIds = useMemo(() => friends.map((friend) => friend.id), [friends]);
  const { rows } = useFriendRatings(friendIds);
  const disagreements = useMemo(() => {
    const filtered = activeFriendId ? rows.filter((row) => row.user_id === activeFriendId) : rows;
    return buildDisagreements(filtered, myRatings, 6);
  }, [rows, myRatings, activeFriendId]);
  const getMovie = useMovieMetadata(disagreements.map((item) => item.movieId), allMovies);

  if (!disagreements.length) return null;
  const nameOf = (id: string) => friends.find((friend) => friend.id === id)?.display_name.trim() || 'Vriend';

  return (
    <section aria-labelledby="oneens-titel" className="space-y-3 rounded-2xl border border-amber-300/25 bg-gradient-to-br from-[#3a2a1c]/60 to-[#17354f] p-4 sm:p-5">
      <div>
        <h2 id="oneens-titel" className="text-lg font-bold tracking-tight text-white">
          Hier zijn jullie het oneens over <span aria-hidden="true">🤔</span>
        </h2>
        <p className="text-xs text-sky-100/75">Leuk om eens over te praten. Of om samen opnieuw te kijken.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {disagreements.map((item) => {
          const movie = getMovie(item.movieId) ?? null;
          const name = nameOf(item.friendId);
          const title = movie?.title || 'Film';
          const activity: FriendActivityItem = {
            id: -item.movieId,
            friendId: item.friendId,
            name,
            initial: name.charAt(0).toUpperCase(),
            avatarGradient: avatarGradient(item.friendId),
            recentFilm: title,
            movieId: item.movieId,
            poster_path: movie?.poster_path || '',
            rating: item.theirs,
            minutesAgo: 0,
          };
          return (
            <li key={`${item.friendId}-${item.movieId}`}>
              <button
                type="button"
                onClick={() => onOpen(activity, movie)}
                className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-[#10283e]/70 p-2.5 text-left transition hover:bg-[#1d4262] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
              >
                {movie?.poster_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`${POSTER_BASE}/${movie.poster_path.replace(/^\/+/, "")}`} alt="" loading="lazy" className="h-20 w-14 shrink-0 rounded-md object-cover" />
                ) : (
                  <span aria-hidden="true" className="flex h-20 w-14 shrink-0 items-center justify-center rounded-md bg-sky-900/60 text-xl">🎬</span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-white">{title}</span>
                  <span className="mt-2 flex items-center gap-3 text-sm">
                    <span><span className="block text-[11px] text-sky-100/70">Jij</span><strong className="text-lg text-white">{formatRating(item.mine)}</strong></span>
                    <span aria-hidden="true" className="text-amber-300">⚡</span>
                    <span className="min-w-0"><span className="block truncate text-[11px] text-sky-100/70">{name}</span><strong className="text-lg text-white">{formatRating(item.theirs)}</strong></span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
 