'use client';

import Image from 'next/image';
import type { Movie } from './types';
import { ratingBadge } from './ui';
import { formatRating } from '../lib/friends/useFriendData';

// Rij kleine posters in het profiel; tik om de film te openen.
export default function ProfilePosters({ films, onSelect, ratings }: { films: Movie[]; onSelect: (id: number) => void; ratings?: ReadonlyMap<number, number> }) {
  return (
    <div className="flex items-start gap-3 overflow-x-auto p-1">
      {films.map((film) => (
        <button key={film.id} type="button" onClick={() => onSelect(film.id)} title={film.title} className="group w-24 shrink-0 text-left focus-visible:outline-2 focus-visible:outline-sky-300 sm:w-28">
          <span className="relative block aspect-[2/3] overflow-hidden rounded-xl bg-[#10283e]">
            {film.poster_path && <Image src={film.poster_path.startsWith('/') ? `https://image.tmdb.org/t/p/w342${film.poster_path}` : film.poster_path} alt="" fill unoptimized sizes="112px" className="object-cover transition motion-safe:group-hover:scale-105" />}
            {ratings?.has(film.id) && <span className={`${ratingBadge(ratings.get(film.id)!)} absolute right-1.5 top-1.5 h-7 min-w-7 text-sm`}>{formatRating(ratings.get(film.id)!)}</span>}
          </span>
          <span className="mt-1.5 block line-clamp-2 text-xs font-semibold">{film.title}</span>
        </button>
      ))}
    </div>
  );
}
