'use client';

import FilmAvatar, { FILM_AVATARS, findFilmAvatar } from './FilmAvatar';

interface AvatarChoiceProps {
  name: string;
  value: string | null;
  // null: toch geen poppetje (nog een keer op je keuze tikken).
  onChange: (id: string | null) => void;
}

// Een filmpoppetje kiezen tijdens de registratie. Overslaan mag: dan krijg je je eerste letter.
export default function AvatarChoice({ name, value, onChange }: AvatarChoiceProps) {
  const chosen = findFilmAvatar(value);
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="sr-only">Kies je profielfoto</legend>
      <div className="flex items-center gap-3.5">
        <FilmAvatar avatarId={value} name={name} className="h-16 w-16 text-2xl ring-2 ring-white/25" />
        <div className="min-w-0 text-left">
          <p aria-hidden="true" className="text-sm font-medium text-sky-100">Kies je profielfoto</p>
          <p role="status" className="text-xs leading-relaxed text-sky-100/80">{chosen ? `Gekozen: ${chosen.label}` : 'Mag ook later, bij je profiel.'}</p>
        </div>
      </div>
      {/* Telefoon: twee rijen die je opzij veegt. Computer: alles in één keer in beeld. */}
      <div className="-mx-5 grid snap-x scroll-px-5 auto-cols-max grid-flow-col grid-rows-2 gap-2.5 overflow-x-auto px-5 py-1.5 [scrollbar-width:none] sm:mx-0 sm:grid-flow-row sm:grid-cols-8 sm:grid-rows-none sm:justify-items-center sm:gap-2 sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
        {FILM_AVATARS.map((avatar) => {
          const active = avatar.id === chosen?.id;
          return (
            <button
              key={avatar.id}
              type="button"
              aria-pressed={active}
              aria-label={avatar.label}
              title={avatar.label}
              onClick={() => onChange(active ? null : avatar.id)}
              className={`relative snap-start rounded-full transition ${active ? 'ring-[3px] ring-rose-400' : 'hover:scale-105'}`}
            >
              <FilmAvatar avatarId={avatar.id} name={avatar.label} className="h-14 w-14 sm:h-12 sm:w-12" />
              {active && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[11px] font-black text-white">✓</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
