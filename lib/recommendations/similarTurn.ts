import { pickDiverseSeeds } from './diversity.ts';

// De rij "Meer zoals …" wisselt van film: elke dag vanzelf, en vaker als je op verversen tikt.

const RECENT_FROM = 7;
const LOVED_FROM = 8;
const MAX_SOURCES = 12;

interface SourceMovie { id: number; title?: string; genres?: readonly string[] }
export interface SimilarTurn { newest: number | null; day: string; turn: number }

// De films waar de rij om de beurt op lijkt: eerst je laatst goed beoordeelde film, dan je andere toppers
// (om de beurt uit een ander genre) en daarna films met een hartje. Nooit een film die je niet kent.
export function buildSimilarSources<A extends SourceMovie, B extends SourceMovie>(
  watched: readonly A[], ratings: Readonly<Record<number, number>>, favorites: readonly B[],
): { newest: number | null; sources: Array<A | B> } {
  const scoreOf = (movie: A) => ratings[movie.id] ?? 0;
  const newest = watched.find((movie) => movie.title && scoreOf(movie) >= RECENT_FROM);
  const loved = watched.filter((movie) => movie.title && movie.id !== newest?.id && scoreOf(movie) >= LOVED_FROM);
  // Een hartje telt niet meer als je de film daarna een laag cijfer gaf.
  const hearts = favorites.filter((movie) => movie.title && (ratings[movie.id] ?? 10) >= RECENT_FROM);
  const byId = new Map<number, A | B>([...hearts, ...loved, ...(newest ? [newest] : [])].map((movie) => [movie.id, movie]));
  const ids = new Set([
    ...(newest ? [newest.id] : []),
    ...pickDiverseSeeds(loved, MAX_SOURCES),
    ...pickDiverseSeeds(hearts, MAX_SOURCES),
  ]);
  return { newest: newest?.id ?? null, sources: [...ids].slice(0, MAX_SOURCES).map((id) => byId.get(id)!) };
}

// Welke film is aan de beurt? Een nieuw goed cijfer komt vooraan; op een nieuwe dag schuift de rij één film door.
export function resolveSimilarTurn(stored: SimilarTurn | null, newest: number | null, day: string): SimilarTurn {
  if (!stored) return { newest, day, turn: 0 };
  // `newest` is even leeg zolang je films nog laden: dan niets terugzetten.
  if (newest !== null && newest !== stored.newest) return { newest, day, turn: 0 };
  return { newest: stored.newest, day, turn: stored.day === day ? stored.turn : stored.turn + 1 };
}

export function parseSimilarTurn(raw: string | null): SimilarTurn | null {
  try {
    const value = JSON.parse(raw ?? 'null');
    return value && typeof value.day === 'string' && Number.isSafeInteger(value.turn) && value.turn >= 0
      ? { newest: Number.isSafeInteger(value.newest) ? value.newest : null, day: value.day, turn: value.turn }
      : null;
  } catch {
    return null;
  }
}
