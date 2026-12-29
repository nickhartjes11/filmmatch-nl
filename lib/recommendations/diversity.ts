// Spreiding in aanbevelingen, zodat één favoriete film of één filmreeks de tips niet overneemt.

interface SeedCandidate {
  id: number;
  genres?: readonly string[];
}

// Kies de films waarop de aanbevelingen gebaseerd worden: om de beurt uit een ander genre,
// zodat bijvoorbeeld drie familiefilms uit de eerste ronde de andere favorieten niet wegdrukken.
export function pickDiverseSeeds(ordered: readonly SeedCandidate[], max: number): number[] {
  const groups = new Map<string, SeedCandidate[]>();
  ordered.forEach((movie) => {
    const key = (movie.genres?.[0] ?? '').trim().toLocaleLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), movie]);
  });
  const picked: number[] = [];
  const queues = [...groups.values()];
  while (picked.length < max && queues.some((queue) => queue.length)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next && !picked.includes(next.id)) picked.push(next.id);
      if (picked.length >= max) break;
    }
  }
  return picked;
}

interface RankedMovie {
  id: number;
  match_percentage?: number;
  genres?: readonly string[];
  collection_movie_ids?: readonly number[];
}

// Strafpunten per film die al hoger in de lijst staat en...
const SAME_COLLECTION_PENALTY = 25; // ...uit dezelfde filmreeks komt (Toy Story 4 en 5)
const SAME_SEED_PENALTY = 4; // ...door dezelfde favoriet wordt aangeraden
const SAME_GENRE_PENALTY = 3; // ...hetzelfde hoofdgenre heeft

// Herschik een op matchscore gesorteerde lijst zodat de bovenkant gevarieerd is.
// De getoonde matchscores veranderen niet; alleen de volgorde.
export function diversifyRanking<T extends RankedMovie>(movies: readonly T[], recommendedBy?: ReadonlyMap<number, readonly number[]>, penalty: (movie: T) => number = () => 0): T[] {
  const remaining = [...movies];
  const result: T[] = [];
  const collectionCount = new Map<number, number>();
  const seedCount = new Map<number, number>();
  const genreCount = new Map<string, number>();
  const collectionKey = (movie: T) => (movie.collection_movie_ids?.length ? Math.min(movie.id, ...movie.collection_movie_ids) : null);
  const genreKey = (movie: T) => (movie.genres?.[0] ?? '').trim().toLocaleLowerCase();

  while (remaining.length) {
    let bestIndex = 0;
    let bestValue = -Infinity;
    remaining.forEach((movie, index) => {
      const collection = collectionKey(movie);
      const seeds = recommendedBy?.get(movie.id) ?? [];
      const seedPenalty = seeds.length ? Math.min(...seeds.map((seed) => seedCount.get(seed) ?? 0)) : 0;
      const value = (movie.match_percentage ?? 0) - penalty(movie)
        - (collection !== null ? (collectionCount.get(collection) ?? 0) * SAME_COLLECTION_PENALTY : 0)
        - Math.min(seedPenalty, 5) * SAME_SEED_PENALTY
        - Math.min(genreCount.get(genreKey(movie)) ?? 0, 4) * SAME_GENRE_PENALTY;
      if (value > bestValue) {
        bestValue = value;
        bestIndex = index;
      }
    });
    const [chosen] = remaining.splice(bestIndex, 1);
    result.push(chosen);
    const collection = collectionKey(chosen);
    if (collection !== null) collectionCount.set(collection, (collectionCount.get(collection) ?? 0) + 1);
    (recommendedBy?.get(chosen.id) ?? []).forEach((seed) => seedCount.set(seed, (seedCount.get(seed) ?? 0) + 1));
    const genre = genreKey(chosen);
    if (genre) genreCount.set(genre, (genreCount.get(genre) ?? 0) + 1);
  }
  return result;
}
