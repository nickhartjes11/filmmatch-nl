// Standard theatrical runtimes for the curated monthly tips, used only
// when the movie metadata does not include a usable runtime.
const MONTHLY_RUNTIME_MINUTES: Record<number, number> = {
  671: 152,
  299534: 181,
  438631: 155,
  693134: 167,
  771: 103,
};

export function formatFilmRuntime(runtime: unknown, movieId: number): string | null {
  let minutes: number | undefined;
  if (typeof runtime === 'number' && Number.isFinite(runtime) && runtime > 0) {
    minutes = runtime;
  } else if (typeof runtime === 'string') {
    const value = runtime.trim();
    const plain = value.match(/^(\d+)\s*(?:m|min|mins|minuten|minutes)?$/i);
    const hours = value.match(/^(\d+)\s*(?:h|u|uur)\s*(?:(\d+)\s*(?:m|min|minuten)?)?$/i);
    if (plain) minutes = Number(plain[1]);
    else if (hours) minutes = Number(hours[1]) * 60 + Number(hours[2] || 0);
  }
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) {
    minutes = MONTHLY_RUNTIME_MINUTES[movieId];
  }
  return minutes ? `${Math.round(minutes)} min` : null;
}

// Speelduur van een film, ongeacht of die als runtime ("120m") of runtime_minutes (120) binnenkomt.
export function filmRuntimeLabel(movie: { id: number; runtime?: unknown; runtime_minutes?: number | null }): string | null {
  return formatFilmRuntime(movie.runtime_minutes || movie.runtime, movie.id);
}

// TMDB gebruikt een paar eigen taalcodes.
const TMDB_LANGUAGE_CODES: Record<string, string> = { cn: 'yue', sh: 'sr' };
let languageNames: Intl.DisplayNames | null | undefined;

// Oorspronkelijke taal van een film in het Nederlands, bijvoorbeeld "en" → "Engels".
export function formatFilmLanguage(code: unknown): string | null {
  if (typeof code !== 'string') return null;
  const value = code.trim().toLowerCase();
  if (!value || value === 'xx') return null; // xx: geen gesproken taal
  if (languageNames === undefined) {
    try { languageNames = new Intl.DisplayNames(['nl'], { type: 'language' }); } catch { languageNames = null; }
  }
  try {
    const name = languageNames?.of(TMDB_LANGUAGE_CODES[value] ?? value);
    if (!name || name.toLowerCase() === value) return value.toUpperCase();
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return value.toUpperCase();
  }
}
