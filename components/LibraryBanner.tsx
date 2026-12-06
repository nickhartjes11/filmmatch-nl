// Kop boven Watchlist, Gezien en Bioscoop, met de sorteerknoppen die erbij horen.
import type { LibraryView } from './types';
import type { LibrarySort } from '../lib/filmmatch/catalog';
import LibraryBannerArt from './LibraryBannerArt';

const BANNER_IMAGES = { cinema: '/cinema-banner.png', watchlist: '/watchlist-banner.png', watched: '/gezien-banner.png' } as const;
const TITLES = { cinema: 'In de bioscoop', watchlist: 'Jouw watchlist', watched: 'Gezien' } as const;

export function LibraryBanner({ view, cinemaMode, onCinemaModeChange, watchedStats, onPickForTonight }: {
  view: 'cinema' | 'watchlist' | 'watched';
  cinemaMode: 'now' | 'upcoming';
  onCinemaModeChange: (mode: 'now' | 'upcoming') => void;
  // Alleen gegeven als er films in de lijst staan.
  watchedStats?: string;
  onPickForTonight?: () => void;
}) {
  const image = BANNER_IMAGES[view];
  return (
    <header className="relative isolate flex min-h-24 items-center overflow-hidden rounded-2xl border border-sky-200/20 bg-[#10283e] px-5 py-4 sm:min-h-28 sm:px-8">
      {view === 'cinema' ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- decoratieve achtergrond */}
          <img src={image} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover object-[65%_50%]" />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-[#10283e] via-[#10283e]/55 to-transparent" />
        </>
      ) : <LibraryBannerArt src={image} />}
      <div>
        <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">{TITLES[view]}</h1>
        {view === 'cinema' && (
          <div className="mt-3 inline-flex rounded-full border border-white/15 bg-[#0f2a41]/80 p-1 backdrop-blur-md" role="group" aria-label="Bioscoopfilms kiezen">
            {([['now', 'Nu te zien'], ['upcoming', 'Binnenkort']] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => onCinemaModeChange(mode)}
                aria-pressed={cinemaMode === mode}
                className={`rounded-full px-4 py-1.5 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${cinemaMode === mode ? 'bg-rose-500 text-white shadow-md' : 'text-sky-100 hover:text-white'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {view === 'watched' && watchedStats && <p className="mt-1 text-sm text-sky-100/85">{watchedStats}</p>}
        {view === 'watchlist' && onPickForTonight && (
          <>
            <p className="mt-1 text-sm text-sky-100/85">Twijfel je wat je vanavond kijkt? Laat FilmMatch kiezen.</p>
            <button
              type="button"
              onClick={onPickForTonight}
              className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full bg-rose-500 px-4 text-sm font-bold text-white shadow-lg shadow-rose-950/25 transition hover:bg-rose-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200"
            >
              <span aria-hidden="true">🎲</span> Kies er een voor vanavond
            </button>
          </>
        )}
      </div>
    </header>
  );
}

const sortButton = (active: boolean) =>
  `rounded-full px-3 py-2 text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${active ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`;

export function LibrarySortControls({ libraryView, cinemaMode, librarySort, onChange }: {
  libraryView: LibraryView;
  cinemaMode: 'now' | 'upcoming';
  librarySort: LibrarySort;
  onChange: (sort: LibrarySort) => void;
}) {
  return (
    <div className="flex max-w-full flex-wrap items-center gap-1" role="group" aria-label="Films sorteren">
      <button type="button" onClick={() => onChange('default')} aria-pressed={librarySort === 'default'} className={sortButton(librarySort === 'default')}>
        {libraryView === 'cinema' ? (cinemaMode === 'upcoming' ? 'Releasedatum' : 'Populair') : 'Recent'}
      </button>
      <button type="button" onClick={() => onChange('rating')} aria-pressed={librarySort === 'rating'} className={sortButton(librarySort === 'rating')}>
        {libraryView === 'watched' ? 'Mijn hoogste cijfer' : 'Hoogste cijfer'}
      </button>
      {libraryView !== 'watched' && (
        <button type="button" onClick={() => onChange('match')} aria-pressed={librarySort === 'match'} className={sortButton(librarySort === 'match')}>
          Beste match
        </button>
      )}
    </div>
  );
}
