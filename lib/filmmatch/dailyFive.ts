import type { Movie } from '../../components/types';

// "Jouw 5 van vandaag": elke dag vijf films van je eigen streamingdiensten om snel te beoordelen.
// Drie bekende films (die je waarschijnlijk al gezien hebt) en twee goede matches die je misschien nog niet kent.

// Jouw 5 van vandaag staat voorlopig uit (december 2026: werd amper gebruikt). Zet op true om hem overal terug te krijgen.
export const DAILY_FIVE_ENABLED: boolean = false;

export const DAILY_FIVE_SIZE = 5;
const KNOWN_COUNT = 3;
// Vanaf zoveel IMDb-stemmen is de kans groot dat je een film kent.
const KNOWN_MIN_VOTES = 50_000;
// Overgeslagen films komen een maand niet terug.
export const SKIP_DAYS = 30;

// love/dislike: gezien, met cijfer. reject: niet gezien en ook geen zin in.
export type DailyFiveAction = 'love' | 'dislike' | 'watchlist' | 'reject' | 'skip';

export interface DailyFiveState {
  date: string;
  movies: Movie[];
  done: Record<number, DailyFiveAction>;
  // De films uit stap 2 ("Iets voor jou?"). Ontbreekt bij een keuze van vóór deze versie.
  newIds?: number[];
  // Cijfers die je vandaag gaf.
  scores?: Record<number, number>;
  // Melding bovenaan Aanbevolen weggeklikt (alleen voor vandaag).
  bannerDismissed: boolean;
}

export function dayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Kleine voorspelbare "willekeur": dezelfde gebruiker krijgt op dezelfde dag dezelfde films.
function seededRandom(seedText: string): () => number {
  let seed = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) seed = Math.imul(seed ^ seedText.charCodeAt(i), 16777619);
  return () => {
    seed = Math.imul(seed ^ (seed >>> 15), seed | 1);
    seed ^= seed + Math.imul(seed ^ (seed >>> 7), seed | 61);
    return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296;
  };
}

// Zelfde genre, andere spelling (TMDB en de catalogus verschillen soms).
const GENRE_ALIASES: Record<string, string> = { fantasie: 'fantasy', 'science fiction': 'sciencefiction' };
function genreKeys(genres: readonly string[] | undefined): string[] {
  return [...new Set((genres ?? []).map((genre) => {
    const key = genre.trim().toLowerCase();
    return GENRE_ALIASES[key] ?? key;
  }))];
}

// Hoeveel beoordeelde films we per genre kennen. Genres die je liever niet ziet, krijgen nooit voorrang.
export function countJudgedGenres(judged: readonly { genres?: readonly string[] }[], dislikedGenres: readonly string[] = []): Map<string, number> {
  const counts = new Map<string, number>();
  judged.forEach((movie) => genreKeys(movie.genres).forEach((genre) => counts.set(genre, (counts.get(genre) ?? 0) + 1)));
  genreKeys(dislikedGenres).forEach((genre) => counts.set(genre, Infinity));
  return counts;
}

// Kies films die van elkaar verschillen; `bonus` (0 tot 1) geeft sommige films extra kans.
function pickVaried(pool: readonly Movie[], count: number, random: () => number, chosen: readonly Movie[], bonus: (movie: Movie) => number = () => 0): Movie[] {
  const left = pool.map((movie) => ({ movie, luck: random() }));
  const picked: Movie[] = [];
  while (picked.length < count && left.length) {
    const others = [...chosen, ...picked];
    const usedGenres = new Set(others.flatMap((movie) => genreKeys(movie.genres)));
    const value = ({ movie, luck }: { movie: Movie; luck: number }) => {
      const genres = genreKeys(movie.genres);
      const overlap = genres.length ? genres.filter((genre) => usedGenres.has(genre)).length / genres.length : 0;
      const sameSeries = others.some((other) => other.collection_movie_ids?.includes(movie.id) || movie.collection_movie_ids?.includes(other.id));
      return luck + bonus(movie) - 2 * overlap - (sameSeries ? 5 : 0);
    };
    const best = left.reduce((top, item) => (value(item) > value(top) ? item : top));
    left.splice(left.indexOf(best), 1);
    picked.push(best.movie);
  }
  return picked;
}

export interface PickDailyFiveOptions {
  candidates: readonly Movie[];
  excludeIds: ReadonlySet<number>;
  platforms: readonly string[];
  seed: string;
  genreCounts?: ReadonlyMap<string, number>;
}

export interface DailyFivePick {
  movies: Movie[];
  newIds: number[];
}

export function pickDailyFive({ candidates, excludeIds, platforms, seed, genreCounts = new Map() }: PickDailyFiveOptions): DailyFivePick {
  const seen = new Set<number>();
  const eligible = candidates.filter((movie) => {
    if (seen.has(movie.id) || excludeIds.has(movie.id) || !movie.poster_path) return false;
    seen.add(movie.id);
    return Boolean(movie.providers?.some((provider) => platforms.includes(provider.provider_name)));
  });
  const random = seededRandom(seed);

  // Stap 1, "Ken je deze?": bekende films (meeste stemmen op IMDb), met voorrang voor genres waar we weinig van je weten.
  const unknownGenres = (movie: Movie) => {
    const genres = genreKeys(movie.genres);
    return genres.length ? genres.reduce((sum, genre) => sum + 1 / (1 + (genreCounts.get(genre) ?? 0)), 0) / genres.length : 0;
  };
  const byVotes = [...eligible].sort((a, b) => (b.imdb_votes ?? 0) - (a.imdb_votes ?? 0));
  const popular = byVotes.filter((movie) => (movie.imdb_votes ?? 0) >= KNOWN_MIN_VOTES).slice(0, 40);
  // Te weinig bekende films geladen? Dan de films met de meeste stemmen, zonder variatie af te dwingen.
  const known = pickVaried(popular.length >= KNOWN_COUNT ? popular : byVotes.slice(0, KNOWN_COUNT), KNOWN_COUNT, random, [], unknownGenres);

  // Stap 2, "Iets voor jou?": je beste matches.
  const knownIds = new Set(known.map((movie) => movie.id));
  const byMatch = eligible.filter((movie) => !knownIds.has(movie.id)).sort((a, b) => (b.match_percentage ?? 0) - (a.match_percentage ?? 0));
  const fresh = pickVaried(byMatch.slice(0, 15), DAILY_FIVE_SIZE - known.length, random, known);

  return { movies: [...known, ...fresh], newIds: fresh.map((movie) => movie.id) };
}

// Afsluiter: één zin over wat we vandaag van je leerden. Alleen dingen die echt uit je antwoorden blijken.
export function describeLearning(state: DailyFiveState): string {
  const answered = (action: DailyFiveAction) => state.movies.filter((movie) => state.done[movie.id] === action);
  const loved = answered('love');
  const disliked = answered('dislike');
  const rejected = answered('reject');
  const wanted = answered('watchlist');
  const score = (movie: Movie) => state.scores?.[movie.id] ?? 0;
  const grade = (movie: Movie) => String(score(movie)).replace('.', ',');

  const surprise = loved.filter((movie) => score(movie) >= 7.5 && (movie.match_percentage ?? 100) < 60).sort((a, b) => score(b) - score(a))[0];
  if (surprise) return `Verrassing! We dachten dat ${surprise.title} minder bij je paste (${surprise.match_percentage}% match), maar je gaf een ${grade(surprise)}.`;
  const letdown = disliked.find((movie) => (movie.match_percentage ?? 0) >= 70);
  if (letdown) return `${letdown.title} viel tegen, terwijl we ${letdown.match_percentage}% match dachten. Daar houden we nu rekening mee.`;

  const top = [...loved].sort((a, b) => score(b) - score(a))[0];
  if (top) return top.genres?.length
    ? `Je gaf ${top.title} een ${grade(top)}. We letten nu extra op ${top.genres.slice(0, 2).map((genre) => genre.toLowerCase()).join(' en ')}.`
    : `Je gaf ${top.title} een ${grade(top)}. Dat nemen we mee in je tips.`;
  if (disliked.length || rejected.length) return 'We weten nu beter wat je níét wilt zien. Films die daarop lijken, zakken in je tips.';
  if (wanted.length) return wanted.length === 1 ? `${wanted[0].title} staat op je watchlist.` : `Er staan ${wanted.length} nieuwe films op je watchlist.`;
  return 'Je kende er vandaag nog geen. Morgen proberen we andere films.';
}

export function remainingCount(state: DailyFiveState | null): number {
  if (!state) return 0;
  return state.movies.filter((movie) => !state.done[movie.id]).length;
}

// Overgeslagen films: id → dag waarop overgeslagen.
export function activeSkippedIds(skipped: Readonly<Record<string, string>>, today = new Date()): Set<number> {
  const limit = new Date(today);
  limit.setDate(limit.getDate() - SKIP_DAYS);
  const since = dayKey(limit);
  return new Set(Object.entries(skipped).filter(([, day]) => day > since).map(([id]) => Number(id)));
}

// Opslag op het apparaat, per gebruiker.
const stateKey = (userId: string) => `filmmatch:daily-five:${userId}`;
const skippedKey = (userId: string) => `filmmatch:daily-five-skipped:${userId}`;

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* geen opslag beschikbaar */ }
}

export function readDailyFiveState(userId: string): DailyFiveState | null {
  const state = readJson<DailyFiveState>(stateKey(userId));
  return state && typeof state.date === 'string' && Array.isArray(state.movies) && state.done && typeof state.done === 'object' ? state : null;
}

export function storeDailyFiveState(userId: string, state: DailyFiveState) {
  writeJson(stateKey(userId), state);
}

export function readSkipped(userId: string): Record<string, string> {
  const skipped = readJson<Record<string, string>>(skippedKey(userId));
  return skipped && typeof skipped === 'object' ? skipped : {};
}

export function storeSkipped(userId: string, skipped: Record<string, string>) {
  writeJson(skippedKey(userId), skipped);
}
