// Emoji's bij het cijfer van een vriend (zie supabase/rating-reactions.sql).
import { reactionFor, type ReactionId } from '../chat/chat.ts';

export interface RatingReaction {
  ownerId: string;
  movieId: number;
  userId: string;
  emoji: ReactionId;
  createdAt: string;
}

export interface RatingReactionRow {
  owner_id: string;
  movie_id: number | string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export function toRatingReactions(rows: readonly RatingReactionRow[]): RatingReaction[] {
  return rows.flatMap((row) => {
    const reaction = reactionFor(row.emoji);
    return reaction ? [{ ownerId: row.owner_id, movieId: Number(row.movie_id), userId: row.user_id, emoji: reaction.id, createdAt: row.created_at }] : [];
  });
}

export const reactionsOn = (all: readonly RatingReaction[], ownerId: string, movieId: number) =>
  all.filter((reaction) => reaction.ownerId === ownerId && reaction.movieId === movieId);

// Jouw emoji zetten, vervangen of (met null) weghalen.
export function withRatingReaction(all: readonly RatingReaction[], target: { ownerId: string; movieId: number; userId: string }, emoji: ReactionId | null, now = new Date()): RatingReaction[] {
  const others = all.filter((reaction) => reaction.ownerId !== target.ownerId || reaction.movieId !== target.movieId || reaction.userId !== target.userId);
  return emoji ? [{ ...target, emoji, createdAt: now.toISOString() }, ...others] : others;
}

export interface ReceivedReactions { movieId: number; reactions: RatingReaction[] }

// Emoji's die jij de laatste dagen kreeg, per film bij elkaar. Nieuwste eerst.
export function recentlyReceived(all: readonly RatingReaction[], myId: string, days: number, max: number, now = Date.now()): ReceivedReactions[] {
  const films = new Map<number, RatingReaction[]>();
  all.filter((reaction) => reaction.ownerId === myId && Date.parse(reaction.createdAt) > now - days * 86_400_000)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .forEach((reaction) => films.set(reaction.movieId, [...(films.get(reaction.movieId) ?? []), reaction]));
  return [...films].slice(0, max).map(([movieId, reactions]) => ({ movieId, reactions }));
}

// "Milan", "Milan en Noor" of "Milan en 2 anderen".
export function joinNames(names: readonly string[]): string {
  if (names.length < 3) return names.join(' en ');
  return `${names[0]} en ${names.length - 1} anderen`;
}
