// Eén set lijnicoontjes voor de hele app, in plaats van emoji's (die er op elk toestel anders uitzien).
// De popcorn van het logo blijft een emoji.
const PATHS = {
  home: <><path d="M4 11.2 12 4l8 7.2" /><path d="M6 9.6V20h12V9.6" /><path d="M10 20v-5.5h4V20" /></>,
  bookmark: <path d="M6.5 4h11v16.5L12 16.6l-5.5 3.9z" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  friends: <><circle cx="9" cy="8.5" r="3.5" /><path d="M2.8 19.5c.5-3.6 2.9-5.5 6.2-5.5s5.7 1.9 6.2 5.5" /><path d="M15.5 5.3a3.5 3.5 0 0 1 0 6.4" /><path d="M17.6 14.4c2 .8 3.2 2.5 3.6 5.1" /></>,
  eye: <><path d="M2.5 12C4.6 8 8 6 12 6s7.4 2 9.5 6c-2.1 4-5.5 6-9.5 6s-7.4-2-9.5-6z" /><circle cx="12" cy="12" r="2.8" /></>,
  film: <><rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="M8 5v14M16 5v14M3.5 9.7H8M3.5 14.3H8M16 9.7h4.5M16 14.3h4.5" /></>,
  settings: <><path d="M4 7.5h9M17.5 7.5H20M4 16.5h2.5M11 16.5h9" /><circle cx="15.2" cy="7.5" r="2.3" /><circle cx="8.8" cy="16.5" r="2.3" /></>,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.7 9.6a2.4 2.4 0 1 1 3.5 2.1c-.8.4-1.2.9-1.2 1.8" /><path d="M12 16.5v.01" /></>,
  screen: <><rect x="3" y="5" width="18" height="11.5" rx="2" /><path d="M8.5 20h7" /><path d="m10.5 8.5 3.8 2.25-3.8 2.25z" /></>,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><path d="M12 12v.01" /></>,
  bell: <><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10z" /><path d="M10 19.5a2.2 2.2 0 0 0 4 0" /></>,
  chat: <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z" />,
  refresh: <><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9" /><path d="M19.5 4.5V9H15" /></>,
  trophy: <><path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0z" /><path d="M7.5 5.5H4V7a3.5 3.5 0 0 0 3.7 3.5M16.5 5.5H20V7a3.5 3.5 0 0 1-3.7 3.5" /><path d="M12 14v3.5M8.5 20h7M10 17.5h4V20h-4z" /></>,
  back: <path d="m14.5 5-7 7 7 7" />,
  send: <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />,
  dots: <path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth="3" />,
  lock: <><rect x="5.5" y="10.5" width="13" height="9" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  mail: <><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4.5 7.5 7.5 5.5 7.5-5.5" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" />,
  external: <><path d="M13.5 5H19v5.5" /><path d="M19 5 11 13" /><path d="M17 14v4.5H5.5V7H10" /></>,
  down: <path d="m6 9.5 6 6 6-6" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  check: <path d="M19.5 6.5 9.5 17l-5-5" />,
  edit: <><path d="M4.5 19.5 5.6 15 15.8 4.8a1.9 1.9 0 0 1 2.7 0l.7.7a1.9 1.9 0 0 1 0 2.7L9 18.4z" /><path d="m14 6.6 3.4 3.4" /></>,
  star: <path d="m12 4 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8z" />,
  trend: <><path d="m4 16.5 5.5-5.5 3.5 3.5 7-7" /><path d="M15 7.5h5v5" /></>,
  phone: <><rect x="7" y="3.5" width="10" height="17" rx="2.2" /><path d="M11 17.5h2" /></>,
} as const;

export type IconName = keyof typeof PATHS;

// `filled` vult het icoontje licht, om de gekozen pagina te laten opvallen.
export default function Icon({ name, className = 'h-5 w-5', filled = false }: { name: IconName; className?: string; filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill={filled ? 'currentColor' : 'none'}
      fillOpacity={filled ? 0.22 : undefined}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
