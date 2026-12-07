'use client';

import Link from 'next/link';
import { useId, useState } from 'react';

// ⓘ naast het matchpercentage: korte uitleg die onder de rij openklapt, met een link naar de vragenpagina.
// Staat in een flex-wrap-rij: de uitleg neemt dan een eigen regel in (basis-full).
export default function MatchInfo() {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <>
      <button
        type="button"
        aria-label="Wat betekent het matchpercentage?"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold backdrop-blur-md transition ${open ? 'bg-white/25 text-white' : 'bg-white/10 text-sky-100 hover:bg-white/20 hover:text-white'}`}
      >
        ⓘ
      </button>
      {open && (
        <div id={panelId} role="note" className="order-last basis-full rounded-2xl bg-[#10283e]/85 px-4 py-3 text-sm leading-relaxed text-sky-50 backdrop-blur-md">
          <strong className="text-white">Hoe goed past deze film bij jou?</strong>{' '}
          <span className="text-sky-100/85">
            Het percentage komt uit jouw cijfers, favoriete genres, regisseurs en acteurs, plus het IMDb-cijfer.
            Hoe meer films je beoordeelt, hoe beter het klopt.
          </span>{' '}
          <Link
            href="/hoe-werkt-het#matchpercentage"
            onClick={(event) => {
              // Binnen de app: de vragenpagina openen zonder de app te verlaten (app/page.tsx luistert hiernaar).
              const handled = !window.dispatchEvent(new CustomEvent('filmmatch:open-help', { detail: 'matchpercentage', cancelable: true }));
              if (handled) event.preventDefault();
            }}
            className="whitespace-nowrap font-bold text-rose-200 underline-offset-4 hover:underline">
            Meer uitleg ›
          </Link>
        </div>
      )}
    </>
  );
}
