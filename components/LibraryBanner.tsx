// Kop boven Watchlist, Gezien en Bioscoop, met de sorteerknoppen die erbij horen.
import type { LibraryView } from './types';
import type { LibrarySort } from '../lib/filmmatch/catalog';
import { choice, choiceBar, pageTitle } from './ui';

const TITLES = { cinema: 'In de bioscoop', watchlist: 'Jouw watchlist', watched: 'Gezien' } as const;

export function LibraryBanner({ view, cinemaMode, onCinemaModeChange, watchedStats }: {
  view: 'cinema' | 'watchlist' | 'watched';
  cinemaMode: 'now' | 'upcoming';
  onCinemaModeChange: (mode: 'now' | 'upcoming') => void;
  // Alleen gegeven als er films in de lijst staan.
  watchedStats?: string;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className={pageTitle}>{TITLES[view]}</h1>
        {view === 'watched' && watchedStats && <p className="mt-1 text-sm text-sky-100/85 sm:text-base">{watchedStats}</p>}
      </div>
      {view === 'cinema' && (
        <div className={choiceBar} role="group" aria-label="Bioscoopfilms kiezen">
          {([['now', 'Nu te zien'], ['upcoming', 'Binnenkort']] as const).map(([mode, label]) => (
            <button key={mode} type="button" onClick={() => onCinemaModeChange(mode)} aria-pressed={cinemaMode === mode} className={choice(cinemaMode === mode)}>{label}</button>
          ))}
        </div>
      )}
    </header>
  );
}

export function LibrarySortControls({ libraryView, cinemaMode, librarySort, onChange }: {
  libraryView: LibraryView;
  cinemaMode: 'now' | 'upcoming';
  librarySort: LibrarySort;
  onChange: (sort: LibrarySort) => void;
}) {
  const options: Array<[LibrarySort, string]> = [
    ['default', libraryView === 'cinema' ? (cinemaMode === 'upcoming' ? 'Releasedatum' : 'Populair') : 'Recent'],
    // Hoogste cijfer alleen bij Gezien (je eigen cijfers); films in de bioscoop hebben nog te weinig stemmen.
    libraryView === 'watched' ? ['rating', 'Mijn hoogste cijfer'] : ['match', 'Beste match'],
  ];
  return (
    <div className={choiceBar} role="group" aria-label="Films sorteren">
      {options.map(([sort, label]) => (
        <button key={sort} type="button" onClick={() => onChange(sort)} aria-pressed={librarySort === sort} className={`${choice(librarySort === sort)} max-sm:px-3`}>{label}</button>
      ))}
    </div>
  );
}
