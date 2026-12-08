import type { Movie } from '../../components/types';

// "Jouw 5 van vandaag": elke dag vijf films van je eigen streamingdiensten om snel te beoordelen.
// Drie bekende films (die je waarschijnlijk al gezien hebt) en twee goede matches die je misschien nog niet kent.

export const DAILY_FIVE_SIZE = 5;
const KNOWN_COUNT = 3;
// Overgeslagen films komen een maand niet terug.
export const SKIP_DAYS = 30;

export type DailyFiveAction = 'love' | 'dislike' | 'watchlist' | 'skip';

export interface DailyFiveState {
  date: string;
  movies: Movie[];
  done: Record<number, DailyFiveAction>;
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

// Sleutel voor een filmreeks op basis van de titel: "Spider-Man: Far From Home" → "spider-man",
// "Toy Story 3" → "toy story", "The Batman" → "batman".
export function seriesKey(title: string): string {
  return title
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/:| - | – /)[0]
    .replace(/\b(part|deel|chapter|hoofdstuk)\b.*$/, '')
    .replace(/\b(\d+|ii|iii|iv|v|vi)\s*$/, '')
    .replace(/^(the|de|het|a|an|een)\s+/, '')
    .replace(/[^a-z0-9\- ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Twee films uit dezelfde reeks? Via de collectie van TMDB als die bekend is, anders via de titel.
// "The Amazing Spider-Man" en "Spider-Man: Homecoming" horen bij elkaar: de ene titel bevat de andere als geheel woord.
export function sameSeries(a: Movie, b: Movie): boolean {
  if (a.collection_movie_ids?.includes(b.id) || b.collection_movie_ids?.includes(a.id)) return true;
  const keyA = seriesKey(a.title);
  const keyB = seriesKey(b.title);
  if (!keyA || !keyB) return false;
  if (keyA === keyB) return true;
  const [shorter, longer] = keyA.length <= keyB.length ? [keyA, keyB] : [keyB, keyA];
  if (shorter.length < 5) return false;
  return new RegExp(`(^|[ ])${shorter.replace(/[-]/g, '\\-')}($|[ ])`).test(longer);
}

// Kies willekeurig uit de lijst, maar nooit twee films uit dezelfde reeks.
function pickSome(items: readonly Movie[], count: number, random: () => number, picked: Movie[]): Movie[] {
  const pool = [...items];
  const chosen: Movie[] = [];
  while (chosen.length < count && pool.length) {
    const [movie] = pool.splice(Math.floor(random() * pool.length), 1);
    if ([...picked, ...chosen].some((other) => other.id === movie.id || sameSeries(other, movie))) continue;
    chosen.push(movie);
  }
  picked.push(...chosen);
  return chosen;
}

export interface PickDailyFiveOptions {
  candidates: readonly Movie[];
  excludeIds: ReadonlySet<number>;
  platforms: readonly string[];
  seed: string;
}

export function pickDailyFive({ candidates, excludeIds, platforms, seed }: PickDailyFiveOptions): Movie[] {
  const seen = new Set<number>();
  const eligible = candidates.filter((movie) => {
    if (seen.has(movie.id) || excludeIds.has(movie.id) || !movie.poster_path) return false;
    seen.add(movie.id);
    return Boolean(movie.providers?.some((provider) => platforms.includes(provider.provider_name)));
  });
  const random = seededRandom(seed);
  const picked: Movie[] = [];

  // Bekend: de films met de meeste stemmen op IMDb.
  const byVotes = [...eligible].sort((a, b) => (b.imdb_votes ?? 0) - (a.imdb_votes ?? 0));
  const known = pickSome(byVotes.slice(0, 30), KNOWN_COUNT, random, picked);

  // Nieuw voor jou: de beste matches die nog niet gekozen zijn.
  const byMatch = eligible.filter((movie) => !picked.includes(movie)).sort((a, b) => (b.match_percentage ?? 0) - (a.match_percentage ?? 0));
  const fresh = pickSome(byMatch.slice(0, 15), DAILY_FIVE_SIZE - known.length, random, picked);

  // Te weinig van één soort? Aanvullen met wat er over is (ook dan maximaal één per reeks).
  if (picked.length < DAILY_FIVE_SIZE) pickSome(byMatch, DAILY_FIVE_SIZE - picked.length, () => 0, picked);
  const extra = picked.filter((movie) => !known.includes(movie) && !fresh.includes(movie));

  // Afwisselen, zodat je niet eerst drie bekende en dan twee onbekende krijgt.
  const order = [known[0], fresh[0], known[1], fresh[1], known[2], ...extra];
  return order.filter((movie): movie is Movie => Boolean(movie)).slice(0, DAILY_FIVE_SIZE);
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
