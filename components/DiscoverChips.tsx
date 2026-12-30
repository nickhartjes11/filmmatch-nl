'use client';

import { useEffect, useRef } from 'react';
import { chosen } from './ui';

interface DiscoverChipsProps {
  options: readonly string[];
  selected: string;
  onSelect: (option: string) => void;
}

// Knopjes boven de rij "Ontdek meer": één tik wisselt de rij.
export default function DiscoverChips({ options, selected, onSelect }: DiscoverChipsProps) {
  const listRef = useRef<HTMLDivElement>(null);

  // Tijdens het laden wordt de rij opnieuw opgebouwd: houd het gekozen knopje dan in beeld.
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (list && active) list.scrollLeft = active.offsetLeft - list.offsetLeft - (list.clientWidth - active.offsetWidth) / 2;
  }, [selected]);

  return (
    <div ref={listRef} role="group" aria-label="Kies wat je wilt ontdekken" className="-mx-1 flex w-full gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === selected}
          onClick={() => onSelect(option)}
          className={'shrink-0 rounded-full px-4 py-2 text-[0.8125rem] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ' + (option === selected ? chosen : 'bg-white/10 text-sky-100 hover:bg-white/20')}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
