'use client';

import { useEffect, useState } from 'react';
import { glowColor, loadFilmColor, type FilmColor } from './filmColor';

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

const setGlow = (value: string | null) => {
  const shell = document.querySelector<HTMLElement>('.dashboard-shell');
  if (value) shell?.style.setProperty('--film-glow', value);
  else shell?.style.removeProperty('--film-glow');
};

// Laat de achtergrond van de app zacht meekleuren met deze film. Zonder film: de gewone kleuren.
// Bij een andere film blijft de oude kleur staan tot de nieuwe er is, zodat hij in één keer overvloeit.
export function useFilmGlow(posterPath?: string | null) {
  useEffect(() => {
    if (!posterPath?.startsWith('/')) { setGlow(null); return; }
    let active = true;
    void loadFilmColor(posterPath).then((color) => { if (active) setGlow(color && glowColor(color, 0.55)); });
    return () => { active = false; };
  }, [posterPath]);
  useEffect(() => () => setGlow(null), []);
}
