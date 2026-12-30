import assert from 'node:assert/strict';
import test from 'node:test';
import { joinNames, reactionsOn, recentlyReceived, toRatingReactions, withRatingReaction, type RatingReaction } from './ratingReactions.ts';

const now = Date.parse('2026-12-30T12:00:00Z');
const reaction = (ownerId: string, movieId: number, userId: string, daysAgo: number): RatingReaction =>
  ({ ownerId, movieId, userId, emoji: 'wow', createdAt: new Date(now - daysAgo * 86_400_000).toISOString() });

test('zet database-rijen om en slaat onbekende emoji over', () => {
  const row = { owner_id: 'a', movie_id: '5', user_id: 'b', created_at: '2026-12-30T10:00:00Z' };
  assert.deepEqual(toRatingReactions([{ ...row, emoji: 'heart' }, { ...row, emoji: 'onbekend' }]),
    [{ ownerId: 'a', movieId: 5, userId: 'b', emoji: 'heart', createdAt: '2026-12-30T10:00:00Z' }]);
});

test('je hebt per cijfer één emoji, en die van anderen blijven staan', () => {
  const target = { ownerId: 'sanne', movieId: 1, userId: 'ik' };
  const start = [reaction('sanne', 1, 'milan', 0), reaction('sanne', 2, 'ik', 0)];
  const first = withRatingReaction(start, target, 'heart');
  const second = withRatingReaction(first, target, 'laugh');
  assert.deepEqual(reactionsOn(second, 'sanne', 1).map((item) => [item.userId, item.emoji]), [['ik', 'laugh'], ['milan', 'wow']]);
  assert.deepEqual(withRatingReaction(second, target, null), start);
});

test('ontvangen emoji: alleen op jouw cijfers, recent en per film samen', () => {
  const received = recentlyReceived([
    reaction('ik', 1, 'milan', 2), reaction('ik', 2, 'noor', 1), reaction('ik', 1, 'noor', 0),
    reaction('ik', 3, 'noor', 9), reaction('sanne', 4, 'noor', 0),
  ], 'ik', 7, 3, now);
  assert.deepEqual(received.map((item) => [item.movieId, item.reactions.map((r) => r.userId)]), [[1, ['noor', 'milan']], [2, ['noor']]]);
  assert.equal(recentlyReceived([reaction('ik', 1, 'a', 0), reaction('ik', 2, 'a', 1)], 'ik', 7, 1, now).length, 1);
});

test('namen blijven kort', () => {
  assert.equal(joinNames(['Milan']), 'Milan');
  assert.equal(joinNames(['Milan', 'Noor']), 'Milan en Noor');
  assert.equal(joinNames(['Milan', 'Noor', 'Sanne']), 'Milan en 2 anderen');
});
