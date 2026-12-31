'use client';

import Image from 'next/image';
import { useState } from 'react';
import { hiddenRecommendationsKey, readHiddenRecommendations } from '../lib/filmmatch/hiddenRecommendations';
import { useMovieMetadataState } from '../lib/friends/useFriendData';
import type { Movie } from './types';
import { sectionTitle, softButton } from './ui';

const FIRST_SHOWN = 6;

interface DismissedMoviesProps {
  // Films met "Niks voor mij", laatst weggeklikte achteraan.
  movieIds: readonly number[];
  // Al gezien of op je watchlist: die zijn niet meer weggeklikt.
  excludedIds: readonly number[];
  knownMovies: readonly Movie[];
  userId: string | null;
  // Geeft false terug als het bewaren niet lukte.
  onRestore: (movie: Movie) => Promise<boolean>;
}

// In je profiel: alles wat je wegklikte, met een knop om het terug te zetten.
export default function DismissedMovies({ movieIds, excludedIds, knownMovies, userId, onRestore }: DismissedMoviesProps) {
  // Wat je vroeger met het kruisje verborg, staat alleen op dit apparaat.
  const [oldIds, setOldIds] = useState<number[]>(() => readHiddenRecommendations(userId));
  const [showAll, setShowAll] = useState(false);
  const [restored, setRestored] = useState('');
  const excluded = new Set(excludedIds);
  const ids = [...new Set([...[...movieIds].reverse(), ...[...oldIds].reverse()])].filter((id) => !excluded.has(id));
  const { getMovie, loading } = useMovieMetadataState(ids, knownMovies);

  const restore = async (id: number, title: string) => {
    if (oldIds.includes(id) && userId) {
      const left = oldIds.filter((item) => item !== id);
      setOldIds(left);
      try { localStorage.setItem(hiddenRecommendationsKey(userId), JSON.stringify(left)); } catch { /* volgende keer opnieuw */ }
    }
    const saved = !movieIds.includes(id) || await onRestore(getMovie(id) ?? { id, title, overview: '' } as Movie);
    setRestored(saved ? title : '');
  };

  return (
    <section aria-labelledby="profile-dismissed" className="min-w-0 space-y-2">
      <h2 id="profile-dismissed" className={sectionTitle}>Weggeklikte films</h2>
      <p className="text-sm text-sky-100/80">
        {ids.length ? 'Deze films krijg je niet als tip. Toch zin in? Zet ze terug.' : 'Tik je bij een film op ✕, dan vind je hem hier terug.'}
      </p>
      <p role="status" className="sr-only">{restored && `${restored} is teruggezet.`}</p>
      {ids.length > 0 && (
        <ul className="divide-y divide-white/10">
          {(showAll ? ids : ids.slice(0, FIRST_SHOWN)).map((id) => {
            const movie = getMovie(id);
            const title = movie?.title || (loading ? 'Film laden…' : 'Onbekende film');
            const year = movie?.release_date?.split('-')[0];
            return (
              <li key={id} className="flex items-center gap-3.5 py-3">
                <span className="relative block h-16 w-11 shrink-0 overflow-hidden rounded-lg bg-[#10283e]">
                  {movie?.poster_path && <Image src={movie.poster_path.startsWith('/') ? `https://image.tmdb.org/t/p/w185${movie.poster_path}` : movie.poster_path} alt="" fill unoptimized sizes="44px" className="object-cover" />}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="line-clamp-2 break-words">{title}</strong>
                  {year && <span className="text-sm text-sky-100/75">{year}</span>}
                </span>
                <button type="button" onClick={() => void restore(id, title)} aria-label={`${title} terugzetten`} className={`${softButton} min-h-11 shrink-0`}>Terugzetten</button>
              </li>
            );
          })}
        </ul>
      )}
      {ids.length > FIRST_SHOWN && (
        <button type="button" aria-expanded={showAll} onClick={() => setShowAll((open) => !open)} className={`${softButton} min-h-11`}>
          {showAll ? 'Toon minder' : `Toon alle ${ids.length}`}
        </button>
      )}
    </section>
  );
}
