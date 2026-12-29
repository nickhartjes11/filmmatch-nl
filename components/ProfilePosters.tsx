'use client';

import Image from 'next/image';
import type { Movie } from './types';

// Rij kleine posters in het profiel; tik om de film te openen.
export default function ProfilePosters({ films, onSelect, ratings }: { films: Movie[]; onSelect: (id: number) => void; ratings?: ReadonlyMap<number, number> }) {
  return (
    <div className="flex items-start gap-3 overflow-x-auto p-1">
      {films.map((film) => (
        <button key={film.id} type="button" onClick={() => onSelect(film.id)} title={film.title} className="group w-24 shrink-0 text-left focus-visible:outline-2 focus-visible:outline-sky-300 sm:w-28">
          <span className="relative block aspect-[2/3] overflow-hidden rounded-xl border border-sky-200/20 bg-[#102d46]">
            {film.poster_path && <Image src={film.poster_path.startsWith('/') ? `https://image.tmdb.org/t/p/w342${film.poster_path}` : film.poster_path} alt="" fill unoptimized sizes="112px" className="object-cover transition motion-safe:group-hover:scale-105" />}
          </span>
          <span className="mt-1.5 block line-clamp-2 text-xs font-semibold">{film.title}</span>
          {ratings?.has(film.id) && <span className="mt-0.5 block text-xs font-bold tabular-nums text-amber-200">{ratings.get(film.id)!.toFixed(1).replace('.', ',')}</span>}
        </button>
      ))}
    </div>
  );
}
