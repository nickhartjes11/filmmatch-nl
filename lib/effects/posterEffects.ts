import type { PointerEvent } from 'react';
import { flushSync } from 'react-dom';

const TILT_DEGREES = 7;

// Poster kantelt mee met de muis; de stijl zelf staat in globals.css (.fm-tilt).
export function tiltPoster(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return;
  const card = event.currentTarget;
  const poster = card.querySelector<HTMLElement>('.fm-tilt');
  if (!poster) return;
  const box = card.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
  const y = Math.min(1, Math.max(0, (event.clientY - box.top) / poster.offsetHeight));
  poster.style.setProperty('--tilt-x', `${(0.5 - y) * 2 * TILT_DEGREES}deg`);
  poster.style.setProperty('--tilt-y', `${(x - 0.5) * 2 * TILT_DEGREES}deg`);
  poster.style.setProperty('--shine-x', `${x * 100}%`);
  poster.style.setProperty('--shine-y', `${y * 100}%`);
}

export function resetTilt(event: PointerEvent<HTMLElement>) {
  const poster = event.currentTarget.querySelector<HTMLElement>('.fm-tilt');
  for (const name of ['--tilt-x', '--tilt-y']) poster?.style.removeProperty(name);
}

const NAME = 'fm-poster';

// Laat de aangeklikte poster uitgroeien tot de film bovenaan de pagina. Kan de browser dat niet,
// of heb je bewegende beelden uitgezet, dan opent de film gewoon direct.
export function growPoster(poster: HTMLElement | null | undefined, open: () => void) {
  if (!poster || typeof document.startViewTransition !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    open();
    return;
  }
  poster.style.viewTransitionName = NAME;
  let target: HTMLElement | null = null;
  const transition = document.startViewTransition(() => {
    poster.style.viewTransitionName = '';
    flushSync(open);
    // Op een telefoon staat er bovenaan een grote foto in plaats van de poster.
    const frame = document.querySelector<HTMLElement>('.fm-hero-poster-frame');
    target = frame?.offsetParent ? frame : document.querySelector<HTMLElement>('.fm-hero');
    if (!target) return;
    target.style.viewTransitionName = NAME;
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'instant' });
  });
  const cleanUp = () => { poster.style.viewTransitionName = ''; if (target) target.style.viewTransitionName = ''; };
  // Een tweede klik breekt de eerste beweging af; dat is geen fout.
  transition.ready.catch(() => {});
  transition.finished.then(cleanUp, cleanUp);
}
