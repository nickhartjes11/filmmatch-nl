// Kop boven de films van een acteur of regisseur: foto, geboortedatum en korte biografie.
import { calculateAge, type PersonSearchResult } from '../lib/filmmatch/catalog';

export default function PersonHeader({ person }: { person: PersonSearchResult }) {
  const age = calculateAge(person.birthday);
  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-slate-900/70 p-5 sm:flex-row sm:items-center">
      {person.profile_path ? (
        <div className="h-32 w-28 shrink-0 overflow-hidden rounded-xl bg-white/5 sm:h-40 sm:w-32">
          {/* eslint-disable-next-line @next/next/no-img-element -- TMDB-foto, zelfde als elders op de site */}
          <img src={`https://image.tmdb.org/t/p/w342${person.profile_path}`} alt={person.name} className="h-full w-full object-cover" />
        </div>
      ) : (
        <div className="flex h-32 w-28 shrink-0 items-center justify-center rounded-xl bg-white/5 text-4xl text-neutral-500 sm:h-40 sm:w-32">
          {person.name.charAt(0)}
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">
          {person.known_for_department === 'Directing' ? 'Regisseur' : 'Acteur / actrice'}
        </p>
        <h2 className="text-2xl font-black text-white sm:text-3xl">{person.name}</h2>
        <div className="flex flex-wrap gap-x-3 text-sm text-neutral-300">
          {person.birthday && (
            <span>Geboren {new Date(`${person.birthday}T00:00:00`).toLocaleDateString('nl-NL')} {age !== null && `· ${age} jaar`}</span>
          )}
          {person.place_of_birth && <span>{person.place_of_birth}</span>}
        </div>
        {person.biography && <p className="max-w-4xl text-sm text-neutral-300">{person.biography.slice(0, 420)}…</p>}
      </div>
    </section>
  );
}
