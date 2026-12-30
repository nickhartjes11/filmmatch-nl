'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { serviceLink } from '../lib/filmmatch/openService';
import Icon from './Icon';
import StreamingLogo from './StreamingLogo';
import type { StreamingPlatform } from './types';

// Knopje "Openen" naast de logo's in de bovenbalk. De logo's zelf zetten een dienst aan of uit;
// hier open je de dienst. Op een groot scherm een lijstje eronder, in het telefoonmenu klapt het open.
export default function OpenServices({ platforms }: { platforms: readonly StreamingPlatform[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  return (
    <div
      ref={root}
      className="fm-open-services"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        // Alleen dit lijstje sluiten, niet meteen het hele menu.
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button ref={button} type="button" className="fm-open-toggle" aria-expanded={open} aria-controls={listId} aria-label="Streamingdienst openen" onClick={() => setOpen((value) => !value)}>
        Openen
        <Icon name="down" className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <ul id={listId} hidden={!open} className="fm-open-list">
        {platforms.map((platform) => {
          const link = serviceLink(platform.name);
          return link && (
            <li key={platform.name}>
              <a href={link.url} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
                <StreamingLogo name={platform.name} logoPath={platform.logo_path || undefined} className="h-7 w-7 rounded-lg" />
                <span className="flex-1">{platform.name}</span>
                <Icon name="external" className="h-4 w-4 opacity-70" />
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
