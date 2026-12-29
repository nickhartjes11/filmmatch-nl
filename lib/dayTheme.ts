// Rij op Aanbevolen die elke dag een ander thema heeft (Nederlandse tijd).
export interface DayTheme {
  id: string;
  title: string;
  // Films met minstens één van deze genres...
  genres: string[];
  // ...maar zonder deze genres, want die passen niet bij de sfeer.
  avoid: string[];
  minImdb: number;
}

// Op volgorde van Date.getDay(): zondag is 0.
export const DAY_THEMES: readonly DayTheme[] = [
  { id: 'zondag', title: 'Zondag op de bank: voor het hele gezin', genres: ['Familie'], avoid: ['Horror', 'Thriller', 'Oorlog'], minImdb: 6.5 },
  { id: 'maandag', title: 'Rustig de week in: feelgood en komedie', genres: ['Komedie'], avoid: ['Horror', 'Thriller', 'Misdaad', 'Oorlog', 'Actie'], minImdb: 6.5 },
  { id: 'dinsdag', title: 'Spannende dinsdag: thrillers en misdaad', genres: ['Thriller', 'Misdaad'], avoid: ['Komedie', 'Animatie', 'Familie', 'Horror'], minImdb: 6.5 },
  { id: 'woensdag', title: 'Even weg van alles: avontuur en fantasy', genres: ['Avontuur', 'Fantasy'], avoid: ['Horror', 'Oorlog'], minImdb: 6.5 },
  { id: 'donderdag', title: 'Verhalen die blijven hangen: sterk drama', genres: ['Drama'], avoid: ['Komedie', 'Actie', 'Horror', 'Animatie', 'Fantasy'], minImdb: 7 },
  { id: 'vrijdag', title: 'Vrijdagavond, popcorn erbij: actie', genres: ['Actie'], avoid: ['Horror', 'Animatie'], minImdb: 6.5 },
  { id: 'zaterdag', title: 'Filmavond voor twee: romantiek', genres: ['Romantiek'], avoid: ['Horror', 'Animatie', 'Familie', 'Oorlog'], minImdb: 6.5 },
];

export function getDayTheme(now: Date = new Date()): DayTheme {
  // sv-SE geeft de datum als 2026-12-29; die lezen we als UTC, zodat de weekdag overal gelijk is.
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(now);
  return DAY_THEMES[new Date(today + 'T00:00:00Z').getUTCDay()];
}

// Een hoog cijfer van een handjevol mensen zegt weinig.
const MIN_IMDB_VOTES = 1000;

// Sommige films hebben de TMDB-spelling "Fantasie" in plaats van "Fantasy".
const normalizeGenre = (genre: string) => (genre === 'Fantasie' ? 'Fantasy' : genre);

interface ThemeFilm {
  genres?: readonly string[] | null;
  rating?: string | number | null;
  rating_source?: string | null;
  imdb_votes?: number | null;
}

export function fitsDayTheme(movie: ThemeFilm, theme: DayTheme): boolean {
  const genres = (movie.genres ?? []).map(normalizeGenre);
  if (!genres.some((genre) => theme.genres.includes(genre))) return false;
  if (genres.some((genre) => theme.avoid.includes(genre))) return false;
  // Is het aantal stemmen onbekend, dan telt alleen het cijfer.
  if (typeof movie.imdb_votes === 'number' && movie.imdb_votes < MIN_IMDB_VOTES) return false;
  return movie.rating_source === 'IMDb' && Number(movie.rating) >= theme.minImdb;
}
