'use client';

import { useEffect, useState } from 'react';
import { loadFilmColor, type FilmColor } from './filmColor';

// De kleur van deze poster, of null zolang die er niet is.
export function useFilmColor(posterPath?: string | null): FilmColor | null {
  const [loaded, setLoaded] = useState<{ path: string; color: FilmColor | null } | null>(null);
  useEffect(() => {
    if (!posterPath?.startsWith('/')) return;
    let active = true;
    void loadFilmColor(posterPath).then((color) => { if (active) setLoaded({ path: posterPath, color }); });
    return () => { active = false; };
  }, [posterPath]);
  return loaded && loaded.path === posterPath ? loaded.color : null;
}
