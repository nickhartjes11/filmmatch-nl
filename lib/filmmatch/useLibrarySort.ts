'use client';

import { useEffect, useState } from 'react';
import type { LibraryView } from '../../components/types';
import type { LibrarySort } from './catalog';

const LIBRARY_SORT_STORAGE_PREFIX = 'filmmatch:sort:';
const LIBRARY_SORT_DEFAULTS: Record<Exclude<LibraryView, 'discover'>, LibrarySort> = { watchlist: 'match', watched: 'default', cinema: 'match' };
// Opslagsleutel per pagina. Bioscoop heeft een nieuwe sleutel, zodat iedereen opnieuw op "Beste match" begint.
const librarySortKey = (view: string) => LIBRARY_SORT_STORAGE_PREFIX + (view === 'cinema' ? 'cinema-v2' : view);

// Onthoud per pagina hoe er gesorteerd werd; watchlist en bioscoop beginnen op "Beste match".
export function useLibrarySort(libraryView: LibraryView) {
  const [librarySort, setLibrarySort] = useState<LibrarySort>('default');
  useEffect(() => {
    if (libraryView === 'discover') return;
    let stored: string | null = null;
    try { stored = localStorage.getItem(librarySortKey(libraryView)); } catch { /* geen opslag beschikbaar */ }
    // Gezien heeft geen "Beste match": je hebt die films al gezien.
    const allowed = libraryView === 'watched' ? ['default', 'rating'] : ['default', 'rating', 'match'];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opgeslagen keuze pas na het laden uitlezen (localStorage bestaat niet op de server)
    setLibrarySort(stored && allowed.includes(stored) ? stored as LibrarySort : LIBRARY_SORT_DEFAULTS[libraryView]);
  }, [libraryView]);

  const chooseLibrarySort = (sort: LibrarySort) => {
    setLibrarySort(sort);
    try { localStorage.setItem(librarySortKey(libraryView), sort); } catch { /* geen opslag beschikbaar */ }
  };

  return { librarySort, chooseLibrarySort };
}
