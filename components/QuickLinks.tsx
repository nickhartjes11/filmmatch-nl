'use client';

import Icon, { type IconName } from './Icon';

// Bovenaan Aanbevolen: In de bioscoop en Top 50. Op telefoons, tablets en kleinere laptops staan die anders alleen
// in het uitklapmenu; vanaf 1560px staan ze al in de balk bovenaan (zelfde grens als in globals.css).
export default function QuickLinks({ onOpenCinema, onOpenTop50 }: { onOpenCinema: () => void; onOpenTop50?: () => void }) {
  const link = (icon: IconName, label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white/10 px-4 text-sm font-bold text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 sm:flex-none sm:px-5">
      <Icon name={icon} className="h-[18px] w-[18px] text-rose-300" />
      {label}
    </button>
  );
  return (
    <nav aria-label="Snel naar" className="flex gap-2.5 min-[1560px]:hidden">
      {link('film', 'In de bioscoop', onOpenCinema)}
      {onOpenTop50 && link('trophy', 'Top 50', onOpenTop50)}
    </nav>
  );
}
