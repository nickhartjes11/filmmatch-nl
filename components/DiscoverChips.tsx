'use client';

import { useEffect, useRef } from 'react';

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
          className={'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ' + (option === selected ? 'border-rose-400 bg-rose-500 text-white' : 'border-sky-200/25 bg-[#15354f] text-sky-100 hover:bg-sky-200/15')}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
