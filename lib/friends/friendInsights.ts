// Berekeningen voor de pagina "Mijn vrienden": smaakmatch, toppers, aanraders en meningsverschillen.

export interface FriendRatingRow {
  user_id: string;
  movie_id: number;
  rating: number;
  created_at: string | null;
}

export interface FriendInsight {
  friendId: string;
  ratedCount: number;
  // Films die jullie allebei een cijfer gaven.
  sharedCount: number;
  // 0-100: hoe dicht jullie cijfers bij elkaar liggen. Null als er te weinig gedeelde films zijn.
  tasteMatch: number | null;
  latest: { movieId: number; rating: number; createdAt: string | null } | null;
  // Films die deze vriend onlangs een 8 of hoger gaf (nieuwste eerst).
  topRecentIds: number[];
}

export interface Disagreement {
  friendId: string;
  movieId: number;
  mine: number;
  theirs: number;
  difference: number;
}

export interface FriendPick {
  movieId: number;
  fans: Array<{ friendId: string; rating: number }>;
  bestRating: number;
}

// Pas vanaf zoveel gedeelde films zegt een smaakmatch iets.
export const MIN_SHARED_FOR_MATCH = 3;
// Vanaf dit cijfer noemen we een film een aanrader of topper.
export const RECOMMEND_FROM = 8;
// Vanaf zoveel punten verschil zijn jullie het "oneens".
export const DISAGREE_FROM = 3;

function newestFirst(rows: FriendRatingRow[]): FriendRatingRow[] {
  return [...rows].sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || '') || 0);
}

// Gemiddeld 1 punt verschil = 88%, 2 punten = 75%, 4 punten = 50%.
export function tasteMatch(pairs: ReadonlyArray<readonly [number, number]>): number | null {
  if (pairs.length < MIN_SHARED_FOR_MATCH) return null;
  const averageDifference = pairs.reduce((sum, [mine, theirs]) => sum + Math.abs(mine - theirs), 0) / pairs.length;
  return Math.round(Math.max(0, Math.min(100, 100 - averageDifference * 12.5)));
}

export function buildFriendInsights(
  rows: FriendRatingRow[], myRatings: Readonly<Record<number, number>>, friendIds: readonly string[]
): Map<string, FriendInsight> {
  const insights = new Map<string, FriendInsight>();
  friendIds.forEach((friendId) => {
    const own = newestFirst(rows.filter((row) => row.user_id === friendId && Number.isFinite(row.rating)));
    const pairs = own
      .filter((row) => typeof myRatings[row.movie_id] === 'number')
      .map((row) => [myRatings[row.movie_id], row.rating] as const);
    const latest = own[0];
    insights.set(friendId, {
      friendId,
      ratedCount: own.length,
      sharedCount: pairs.length,
      tasteMatch: tasteMatch(pairs),
      latest: latest ? { movieId: latest.movie_id, rating: latest.rating, createdAt: latest.created_at } : null,
      topRecentIds: own.filter((row) => row.rating >= RECOMMEND_FROM).slice(0, 4).map((row) => row.movie_id),
    });
  });
  return insights;
}

export function buildDisagreements(rows: FriendRatingRow[], myRatings: Readonly<Record<number, number>>, limit = 6): Disagreement[] {
  const perFriend = new Map<string, number>();
  return rows
    .filter((row) => typeof myRatings[row.movie_id] === 'number')
    .map((row) => ({
      friendId: row.user_id,
      movieId: row.movie_id,
      mine: myRatings[row.movie_id],
      theirs: row.rating,
      difference: Math.abs(myRatings[row.movie_id] - row.rating),
    }))
    .filter((item) => item.difference >= DISAGREE_FROM)
    .sort((a, b) => b.difference - a.difference)
    .filter((item) => {
      // Maximaal 3 per vriend, zodat één vriend niet de hele lijst vult.
      const count = perFriend.get(item.friendId) ?? 0;
      perFriend.set(item.friendId, count + 1);
      return count < 3;
    })
    .slice(0, limit);
}

export interface SharedFavorite {
  friendId: string;
  movieId: number;
  mine: number;
  theirs: number;
}

// "Jullie allebei fan": films die jij én een vriend een 8 of hoger gaven (hoogste samen eerst).
export function buildSharedFavorites(rows: FriendRatingRow[], myRatings: Readonly<Record<number, number>>, limit = 8): SharedFavorite[] {
  return rows
    .filter((row) => row.rating >= RECOMMEND_FROM && (myRatings[row.movie_id] ?? 0) >= RECOMMEND_FROM)
    .map((row) => ({ friendId: row.user_id, movieId: row.movie_id, mine: myRatings[row.movie_id], theirs: row.rating }))
    .sort((a, b) => (b.mine + b.theirs) - (a.mine + a.theirs))
    .slice(0, limit);
}

// Hoe vaak jullie bijna hetzelfde cijfer gaven (maximaal 1 punt verschil), als uitleg bij de smaakmatch.
export function countCloseRatings(rows: FriendRatingRow[], myRatings: Readonly<Record<number, number>>, friendId: string): number {
  return rows.filter((row) => row.user_id === friendId && typeof myRatings[row.movie_id] === 'number' && Math.abs(myRatings[row.movie_id] - row.rating) <= 1).length;
}

export function buildFriendPicks(
  rows: FriendRatingRow[], myRatings: Readonly<Record<number, number>>, excludedIds: ReadonlySet<number>, limit = 30
): FriendPick[] {
  const picks = new Map<number, FriendPick>();
  rows.forEach((row) => {
    if (row.rating < RECOMMEND_FROM || typeof myRatings[row.movie_id] === 'number' || excludedIds.has(row.movie_id)) return;
    const pick = picks.get(row.movie_id) ?? { movieId: row.movie_id, fans: [], bestRating: 0 };
    if (!pick.fans.some((fan) => fan.friendId === row.user_id)) pick.fans.push({ friendId: row.user_id, rating: row.rating });
    pick.bestRating = Math.max(pick.bestRating, row.rating);
    picks.set(row.movie_id, pick);
  });
  return [...picks.values()]
    .map((pick) => ({ ...pick, fans: [...pick.fans].sort((a, b) => b.rating - a.rating) }))
    .sort((a, b) => b.fans.length - a.fans.length || b.bestRating - a.bestRating)
    .slice(0, limit);
}
 