'use client';

import { useEffect, useRef } from 'react';

// Na "Niks voor mij": kort laten weten dat het gelukt is, met de kans om het terug te draaien. Verdwijnt vanzelf.
export default function DismissedToast({ title, failed, onUndo, onDone }: { title: string; failed: boolean; onUndo: () => void; onDone: () => void }) {
  const doneRef = useRef(onDone);
  useEffect(() => { doneRef.current = onDone; });
  useEffect(() => {
    const timer = setTimeout(() => doneRef.current(), 7000);
    return () => clearTimeout(timer);
  }, [failed]);

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 flex justify-center">
      <div role="status" className="pointer-events-auto flex max-w-md items-center gap-4 rounded-2xl bg-[#0b1d30] px-5 py-3 text-sm text-sky-50 shadow-[0_18px_40px_-12px_rgba(0,0,0,.8)] ring-1 ring-white/15">
        <span className="min-w-0">
          {failed ? 'Bewaren lukte niet. Probeer het zo nog eens.' : <><strong className="text-white">{title}</strong> krijg je niet meer als tip.</>}
        </span>
        {!failed && <button type="button" onClick={onUndo} className="shrink-0 rounded-full py-1 font-bold text-rose-300 underline underline-offset-4 hover:text-rose-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300">Ongedaan maken</button>}
      </div>
    </div>
  );
}
