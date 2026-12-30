// Kop boven de films van een acteur of regisseur: foto, geboortedatum en korte biografie.
import { pageTitle } from './ui';
import { calculateAge, type PersonSearchResult } from '../lib/filmmatch/catalog';

export default function PersonHeader({ person }: { person: PersonSearchResult }) {
  const age = calculateAge(person.birthday);
  return (
    <section className="flex items-start gap-4 sm:gap-6">
      {person.profile_path ? (
        <div className="h-32 w-24 shrink-0 overflow-hidden rounded-xl bg-white/5 sm:h-44 sm:w-32">
          {/* eslint-disable-next-line @next/next/no-img-element -- TMDB-foto, zelfde als elders op de site */}
          <img src={`https://image.tmdb.org/t/p/w342${person.profile_path}`} alt={person.name} className="h-full w-full object-cover" />
        </div>
      ) : (
        <div className="flex h-32 w-24 shrink-0 items-center justify-center rounded-xl bg-white/5 text-4xl text-sky-100/60 sm:h-44 sm:w-32">
          {person.name.charAt(0)}
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-sm font-semibold text-sky-100/85">
          {person.known_for_department === 'Directing' ? 'Regisseur' : 'Acteur / actrice'}
        </p>
        <h1 className={pageTitle}>{person.name}</h1>
        <div className="flex flex-wrap gap-x-3 text-sm text-sky-100/85">
          {person.birthday && (
            <span>Geboren {new Date(`${person.birthday}T00:00:00`).toLocaleDateString('nl-NL')} {age !== null && `· ${age} jaar`}</span>
          )}
          {person.place_of_birth && <span>{person.place_of_birth}</span>}
        </div>
        {person.biography && <p className="max-w-4xl text-sm text-sky-100/85">{person.biography.slice(0, 420)}…</p>}
      </div>
    </section>
  );
}
