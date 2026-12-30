// Eén stijl voor de hele site. Rood is de belangrijkste knop, wit is wat je gekozen hebt, al het andere is rustig.

export const pageTitle = 'text-[1.75rem] font-black leading-tight tracking-[-0.035em] text-white sm:text-4xl';
export const sectionTitle = 'text-xl font-extrabold tracking-[-0.025em] text-white md:text-2xl';

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300';
export const pillButton = `inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition disabled:opacity-50 ${focus}`;
export const softButton = `${pillButton} bg-white/10 text-white hover:bg-white/20`;
export const primaryButton = `${pillButton} bg-rose-500 text-white shadow-[0_10px_24px_-10px_rgba(244,63,94,.8)] hover:bg-rose-400`;
// Rond lijstje om iets uit te klappen of te kiezen (select).
export const selectPill = `rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/20 [&>option]:bg-[#10283e] [&>option]:text-white ${focus}`;

// Wat je gekozen hebt, is overal wit met donkere letters.
export const chosen = 'bg-[#f1f5f9] text-[#173553] hover:bg-white';

// Keuzebalk: een paar knoppen naast elkaar waarvan er één gekozen is.
export const choiceBar = 'inline-flex max-w-full flex-wrap gap-1 rounded-[1.375rem] bg-[#10283e]/70 p-1';
export const choice = (active: boolean) =>
  `rounded-full px-4 py-2 text-[0.8125rem] font-bold transition ${focus} ${active ? chosen : 'text-sky-100 hover:bg-white/10'}`;

// Rustig vlak zonder rand, voor dingen die echt bij elkaar horen.
export const panel = 'rounded-[1.75rem] bg-[#1b4163]/70 shadow-[0_20px_40px_-24px_rgba(0,0,0,.6)]';

// Cijfers als schoolcijfer: onvoldoende rood, 8+ groen, 9,5 en 10 donkergroen, daartussen geel.
export function ratingColors(rating: number) {
  if (rating < 5.5) return 'bg-rose-500 text-white';
  if (rating >= 9.5) return 'bg-emerald-700 text-white';
  if (rating >= 8) return 'bg-emerald-400 text-emerald-950';
  return 'bg-amber-300 text-amber-950';
}
export const ratingBadge = (rating: number) =>
  `inline-flex shrink-0 items-center justify-center rounded-lg px-1.5 font-black tabular-nums ${ratingColors(rating)}`;
