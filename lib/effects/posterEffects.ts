import type { PointerEvent } from 'react';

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
