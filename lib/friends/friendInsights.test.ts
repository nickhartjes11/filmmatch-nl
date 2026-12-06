import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFriendInsights, buildFriendPicks, countCloseRatings, tasteMatch, type FriendRatingRow } from './friendInsights.ts';

const row = (user_id: string, movie_id: number, rating: number, created_at: string | null = null): FriendRatingRow => ({ user_id, movie_id, rating, created_at });

describe('tasteMatch', () => {
  test('te weinig gedeelde films geeft null', () => {
    assert.equal(tasteMatch([[8, 8], [7, 7]]), null);
  });

  test('gemiddeld 0, 1, 2 en 8 punten verschil', () => {
    assert.equal(tasteMatch([[8, 8], [7, 7], [6, 6]]), 100);
    assert.equal(tasteMatch([[8, 7], [7, 8], [6, 5]]), 88);
    assert.equal(tasteMatch([[8, 6], [7, 9], [6, 4]]), 75);
    assert.equal(tasteMatch([[10, 2], [2, 10], [9, 1]]), 0);
  });
});

describe('buildFriendInsights', () => {
  test('telt gedeelde films en geeft de nieuwste beoordeling', () => {
    const rows = [
      row('a', 1, 9, '2026-01-01'),
      row('a', 2, 8, '2026-03-01'),
      row('a', 3, 4, '2026-02-01'),
      row('a', 4, 7, '2026-01-15'),
      row('b', 1, 2, '2026-01-01'),
    ];
    const insight = buildFriendInsights(rows, { 1: 9, 2: 8, 3: 4 }, ['a', 'b', 'c']);
    const a = insight.get('a')!;
    assert.equal(a.ratedCount, 4);
    assert.equal(a.sharedCount, 3);
    assert.equal(a.tasteMatch, 100);
    assert.deepEqual(a.latest, { movieId: 2, rating: 8, createdAt: '2026-03-01' });
    assert.deepEqual(a.topRecentIds, [2, 1]);
    assert.equal(insight.get('b')!.tasteMatch, null);
    assert.equal(insight.get('c')!.latest, null);
  });
});

describe('countCloseRatings', () => {
  test('maximaal 1 punt verschil telt als dichtbij', () => {
    const rows = [row('a', 1, 8), row('a', 2, 5), row('a', 3, 9), row('b', 1, 8)];
    assert.equal(countCloseRatings(rows, { 1: 7, 2: 8, 3: 9 }, 'a'), 2);
  });
});

describe('buildFriendPicks', () => {
  test('alleen 8+ van vrienden, niet al door mij beoordeeld en niet uitgesloten', () => {
    const rows = [row('a', 1, 9), row('b', 1, 8), row('a', 2, 10), row('a', 3, 7), row('a', 4, 9), row('a', 5, 9)];
    const picks = buildFriendPicks(rows, { 4: 6 }, new Set([5]));
    assert.deepEqual(picks.map((p) => p.movieId), [1, 2]);
    assert.deepEqual(picks[0].fans, [{ friendId: 'a', rating: 9 }, { friendId: 'b', rating: 8 }]);
    assert.equal(picks[0].bestRating, 9);
  });
});
