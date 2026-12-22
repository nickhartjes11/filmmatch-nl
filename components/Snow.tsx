'use client';

import { useSyncExternalStore, type CSSProperties } from 'react';
import { showSnow } from '../lib/christmas';
import styles from './Snow.module.css';

const FLAKE_COUNT = 28;

// Vaste, onregelmatige verdeling: elke vlok krijgt een eigen plek, grootte en snelheid.
const FLAKES = Array.from({ length: FLAKE_COUNT }, (_, index) => {
  const duration = 13 + ((index * 7) % 12);
  return {
    left: `${(index * 61.8 + 4) % 100}%`,
    size: 3 + ((index * 5) % 4),
    opacity: 0.3 + ((index * 3) % 5) * 0.09,
    drift: `${((index * 37) % 80) - 40}px`,
    duration: `${duration}s`,
    // Negatief: bij het openen van de pagina zijn de vlokken al onderweg.
    delay: `-${(index * 4.7) % duration}s`,
  };
});

const subscribe = () => () => {};

export default function Snow() {
  // Pas in de browser beslissen: vaste pagina's zijn al bij het bouwen gemaakt, met de datum van toen.
  const visible = useSyncExternalStore(subscribe, () => showSnow(), () => false);
  if (!visible) return null;

  return (
    <div aria-hidden="true" className={styles.snow}>
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          className={styles.flake}
          style={{
            left: flake.left,
            width: flake.size,
            height: flake.size,
            opacity: flake.opacity,
            animationDuration: flake.duration,
            animationDelay: flake.delay,
            '--drift': flake.drift,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}
