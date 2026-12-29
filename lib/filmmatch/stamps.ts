import type { Movie } from '../../components/types';
import type { GenreCredits } from './filmProfile';

// Filmpaspoort: stempels die je verdient met films kijken en beoordelen. Alles wordt berekend uit wat je al
// gezien hebt, dus oude films tellen vanzelf mee en er hoeft niets apart te worden opgeslagen.

export type StampGroup = 'basis' | 'genres' | 'tijdreis' | 'bijzonder';

export const STAMP_GROUPS: ReadonlyArray<{ id: StampGroup; title: string }> = [
  { id: 'basis', title: 'De basis' },
  { id: 'genres', title: 'Genres' },
  { id: 'tijdreis', title: 'Tijdreizen' },
  { id: 'bijzonder', title: 'Bijzondere stempels' },
];

interface StampFilm {
  movie: Movie;
  genres: string[];
  year: number;
  runtime: number;
  director: string;
  cast: string[];
  rating: number | null;
}

interface StampContext { films: StampFilm[]; friendCount: number }
// Hoe ver je bent, en welke films daarvoor tellen.
interface StampScore { count: number; films: Movie[]; detail?: string }

interface StampDefinition {
  id: string;
  group: StampGroup;
  // Hooguit 14 tekens: de naam staat rond op de stempel.
  name: string;
  emoji: string;
  // Wat je moet doen, met het aantal ingevuld.
  goal: (target: number) => string;
  // Kort woord achter het aantal op de stempel.
  unit: string;
  // Bij elk aantal verdien je een nieuwe stempel.
  steps: readonly number[];
  score: (context: StampContext) => StampScore;
}

export interface Stamp {
  id: string;
  group: StampGroup;
  name: string;
  emoji: string;
  unit: string;
  steps: readonly number[];
  count: number;
  // Hoeveel stempels van deze reeks je hebt.
  earned: number;
  // Het hoogste aantal dat je haalde, en het volgende (null als de reeks vol is).
  reached: number | null;
  next: number | null;
  // Wat je moet doen voor de volgende stempel, en voor een stempel naar keuze.
  goal: string;
  goalFor: (step: number) => string;
  films: Movie[];
  detail?: string;
}

const key = (value: string) => value.trim().normalize('NFC').toLowerCase();
// TMDB gebruikt voor sommige genres twee namen.
const GENRE_ALIASES: Record<string, string> = { fantasie: 'fantasy', 'science fiction': 'sciencefiction', geschiedenis: 'historisch' };
const genreKey = (genre: string) => GENRE_ALIASES[key(genre)] ?? key(genre);

const plural = (count: number, one = 'film', many = 'films') => `${count} ${count === 1 ? one : many}`;

function filmsWhere(test: (film: StampFilm) => boolean) {
  return ({ films }: StampContext): StampScore => {
    const matching = films.filter(test).map(({ movie }) => movie);
    return { count: matching.length, films: matching };
  };
}

// De maker of acteur van wie je de meeste films zag.
function mostFilmsBy(names: (film: StampFilm) => readonly string[]) {
  return ({ films }: StampContext): StampScore => {
    const people = new Map<string, { name: string; films: Movie[] }>();
    for (const film of films) {
      for (const [id, name] of new Map(names(film).filter((item) => item.trim()).map((item) => [key(item), item.trim()]))) {
        const person = people.get(id) ?? { name, films: [] };
        person.films.push(film.movie);
        people.set(id, person);
      }
    }
    const top = [...people.values()].sort((a, b) => b.films.length - a.films.length || a.name.localeCompare(b.name, 'nl'))[0];
    return top ? { count: top.films.length, films: top.films, detail: top.name } : { count: 0, films: [] };
  };
}

// Hoeveel verschillende (genres, talen) je zag, met per soort de eerste film die telde.
function countDifferent(values: (film: StampFilm) => readonly string[]) {
  return ({ films }: StampContext): StampScore => {
    const seen = new Map<string, Movie>();
    for (const film of films) for (const value of values(film)) if (!seen.has(value)) seen.set(value, film.movie);
    return { count: seen.size, films: [...new Set(seen.values())] };
  };
}

function genreStamp(id: string, name: string, emoji: string, genres: string[], label: string): StampDefinition {
  return {
    id, group: 'genres', name, emoji, unit: 'films', steps: [5, 10, 25, 50, 100],
    goal: (target) => `Kijk ${target} ${label}`,
    score: filmsWhere((film) => film.genres.some((genre) => genres.includes(genre))),
  };
}

export const STAMP_DEFINITIONS: readonly StampDefinition[] = [
  { id: 'kijker', group: 'basis', name: 'Filmkijker', emoji: '🍿', unit: 'films', steps: [1, 10, 25, 50, 100, 250, 500], goal: (n) => `Kijk ${plural(n)}`, score: filmsWhere(() => true) },
  { id: 'jury', group: 'basis', name: 'Filmjury', emoji: '⭐', unit: 'cijfers', steps: [5, 25, 50, 100, 250], goal: (n) => `Geef ${n} films een cijfer`, score: filmsWhere((film) => film.rating !== null) },
  { id: 'vrienden', group: 'basis', name: 'Filmvrienden', emoji: '👋', unit: 'vrienden', steps: [1, 3, 5, 10], goal: (n) => `Voeg ${plural(n, 'vriend', 'vrienden')} toe op FilmMatch`, score: ({ friendCount }) => ({ count: friendCount, films: [] }) },

  genreStamp('thriller', 'Nagelbijter', '😱', ['thriller', 'mysterie'], 'thrillers of mysteries'),
  genreStamp('komedie', 'Lachebek', '😂', ['komedie'], 'komedies'),
  genreStamp('actie', 'Actieheld', '💥', ['actie'], 'actiefilms'),
  genreStamp('drama', 'Zakdoekje', '😢', ['drama'], 'dramafilms'),
  genreStamp('horror', 'Durfal', '👻', ['horror'], 'horrorfilms'),
  genreStamp('romantiek', 'Romanticus', '💘', ['romantiek'], 'romantische films'),
  genreStamp('scifi', 'Ruimtereis', '🚀', ['sciencefiction'], 'sciencefictionfilms'),
  genreStamp('fantasy', 'Tovenaar', '🧙', ['fantasy'], 'fantasyfilms'),
  genreStamp('misdaad', 'Speurneus', '🕵️', ['misdaad'], 'misdaadfilms'),
  genreStamp('avontuur', 'Avonturier', '🧭', ['avontuur'], 'avonturenfilms'),
  genreStamp('animatie', 'Kind in mij', '🎨', ['animatie'], 'animatiefilms'),
  genreStamp('oorlog', 'Frontlinie', '🪖', ['oorlog'], 'oorlogsfilms'),

  { id: 'klassiek', group: 'tijdreis', name: 'Oude doos', emoji: '🎞️', unit: 'films', steps: [1, 5, 10, 25, 50], goal: (n) => `Kijk ${plural(n)} van vóór 1980`, score: filmsWhere(({ year }) => year > 0 && year < 1980) },
  { id: 'tachtig', group: 'tijdreis', name: 'Jaren 80', emoji: '📼', unit: 'films', steps: [3, 10, 25, 50], goal: (n) => `Kijk ${n} films uit de jaren 80`, score: filmsWhere(({ year }) => year >= 1980 && year < 1990) },
  { id: 'negentig', group: 'tijdreis', name: 'Jaren 90', emoji: '💾', unit: 'films', steps: [3, 10, 25, 50], goal: (n) => `Kijk ${n} films uit de jaren 90`, score: filmsWhere(({ year }) => year >= 1990 && year < 2000) },
  { id: 'nul', group: 'tijdreis', name: 'Jaren nul', emoji: '💿', unit: 'films', steps: [5, 15, 40, 80], goal: (n) => `Kijk ${n} films uit 2000 tot en met 2009`, score: filmsWhere(({ year }) => year >= 2000 && year < 2010) },

  { id: 'marathon', group: 'bijzonder', name: 'Zitvlees', emoji: '🛋️', unit: 'films', steps: [1, 5, 10, 25, 50], goal: (n) => `Kijk ${plural(n)} van 2,5 uur of langer`, score: filmsWhere(({ runtime }) => runtime >= 150) },
  { id: 'kort', group: 'bijzonder', name: 'Kort en goed', emoji: '⏱️', unit: 'films', steps: [1, 5, 10, 25, 50], goal: (n) => `Kijk ${plural(n)} van hooguit anderhalf uur`, score: filmsWhere(({ runtime }) => runtime > 0 && runtime <= 90) },
  { id: 'wereld', group: 'bijzonder', name: 'Wereldburger', emoji: '🌍', unit: 'talen', steps: [2, 4, 6, 8, 12], goal: (n) => `Kijk films in ${n} verschillende talen`, score: countDifferent(({ movie }) => (movie.original_language ? [movie.original_language] : [])) },
  { id: 'nederlands', group: 'bijzonder', name: 'Oranje boven', emoji: '🌷', unit: 'films', steps: [1, 5, 10, 25], goal: (n) => `Kijk ${n === 1 ? '1 Nederlandse film' : `${n} Nederlandse films`}`, score: filmsWhere(({ movie }) => movie.original_language === 'nl') },
  { id: 'allesproever', group: 'bijzonder', name: 'Alleskijker', emoji: '🌈', unit: 'genres', steps: [5, 8, 12, 15], goal: (n) => `Kijk films uit ${n} verschillende genres`, score: countDifferent(({ genres }) => genres) },
  { id: 'regisseur', group: 'bijzonder', name: 'Trouwe fan', emoji: '🎬', unit: 'films', steps: [3, 5, 8, 12], goal: (n) => `Kijk ${n} films van dezelfde regisseur`, score: mostFilmsBy(({ director }) => [director]) },
  { id: 'acteur', group: 'bijzonder', name: 'Handtekening', emoji: '🤩', unit: 'films', steps: [3, 5, 10, 20], goal: (n) => `Kijk ${n} films met dezelfde acteur`, score: mostFilmsBy(({ cast }) => cast) },
  { id: 'tien', group: 'bijzonder', name: 'Dikke tien', emoji: '💯', unit: 'tienen', steps: [1, 5, 10, 25], goal: (n) => `Geef ${plural(n)} een 10`, score: filmsWhere(({ rating }) => rating === 10) },
  { id: 'streng', group: 'bijzonder', name: 'Zuurpruim', emoji: '🍋', unit: 'films', steps: [1, 5, 10, 25], goal: (n) => `Geef ${plural(n)} een 4 of lager`, score: filmsWhere(({ rating }) => rating !== null && rating <= 4) },
];

function runtimeMinutes(movie: Movie): number {
  if (movie.runtime_minutes) return movie.runtime_minutes;
  const text = movie.runtime?.trim() ?? '';
  const hours = text.match(/^(\d+)\s*(?:h|u|uur)\s*(?:(\d+)\s*(?:m|min|minuten)?)?$/i);
  if (hours) return Number(hours[1]) * 60 + Number(hours[2] ?? 0);
  return Number(text.match(/^(\d+)\s*(?:m|min|minuten)?$/i)?.[1] ?? 0);
}

export function buildStamps(
  watched: readonly Movie[],
  ratingsByMovieId: Readonly<Record<number, number>>,
  credits: Readonly<Record<number, GenreCredits & { cast?: readonly string[] }>> = {},
  friendCount = 0,
): Stamp[] {
  const films = [...new Map(watched.map((movie) => [movie.id, movie])).values()].map((movie): StampFilm => {
    const extra = credits[movie.id];
    return {
      movie,
      genres: [...new Set((extra?.genres?.length ? extra.genres : movie.genres ?? []).filter((genre) => genre.trim()).map(genreKey))],
      year: Number(movie.release_date?.slice(0, 4)) || 0,
      runtime: runtimeMinutes(movie),
      director: extra?.director || movie.director || '',
      cast: [...(extra?.cast?.length ? extra.cast : movie.cast ?? [])],
      rating: ratingsByMovieId[movie.id] ?? null,
    };
  });
  return STAMP_DEFINITIONS.map(({ score, goal, ...definition }) => {
    const result = score({ films, friendCount });
    const earned = definition.steps.filter((step) => result.count >= step).length;
    const next = definition.steps[earned] ?? null;
    return { ...definition, ...result, earned, next, reached: definition.steps[earned - 1] ?? null, goalFor: goal, goal: goal(next ?? definition.steps[definition.steps.length - 1]) };
  });
}

export const countEarned = (stamps: readonly Stamp[]) => stamps.reduce((sum, stamp) => sum + stamp.earned, 0);
export const countAvailable = (stamps: readonly Stamp[]) => stamps.reduce((sum, stamp) => sum + stamp.steps.length, 0);

// Alle stempels die je hebt, elk los: wie 27 thrillers zag, heeft er drie (5, 10 en 25). De hoogste eerst.
export function collectedStamps(stamps: readonly Stamp[]): Array<{ stamp: Stamp; step: number }> {
  return stamps
    .flatMap((stamp) => stamp.steps.slice(0, stamp.earned).map((step, level) => ({ stamp, step, level })))
    .sort((a, b) => b.level - a.level)
    .map(({ stamp, step }) => ({ stamp, step }));
}

// De stempels waar je het dichtst bij bent. Alleen waar je al aan begonnen bent.
export function almostEarned(stamps: readonly Stamp[], limit = 3): Stamp[] {
  return stamps
    .filter((stamp) => stamp.next !== null && stamp.count > 0)
    .sort((a, b) => (a.next! - a.count) - (b.next! - b.count) || b.count / b.next! - a.count / a.next!)
    .slice(0, limit);
}

// Stempels die je er net bij kreeg.
export function newlyEarned(before: readonly Stamp[], after: readonly Stamp[]): Stamp[] {
  const old = new Map(before.map((stamp) => [stamp.id, stamp.earned]));
  return after.filter((stamp) => stamp.earned > (old.get(stamp.id) ?? 0));
}

// Titel op het paspoort: hoe meer stempels, hoe hoger.
const RANKS: ReadonlyArray<[number, string]> = [[0, 'Nieuwkomer'], [1, 'Dagjesmens'], [10, 'Filmreiziger'], [25, 'Doorgewinterde reiziger'], [50, 'Wereldreiziger'], [80, 'Filmlegende']];
export function passportRank(earned: number): { name: string; next: { name: string; needed: number } | null } {
  const index = RANKS.findLastIndex(([minimum]) => earned >= minimum);
  const next = RANKS[index + 1];
  return { name: RANKS[index][1], next: next ? { name: next[1], needed: next[0] - earned } : null };
}
