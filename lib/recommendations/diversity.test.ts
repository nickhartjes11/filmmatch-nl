import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { diversifyRanking, pickDiverseSeeds } from './diversity.ts';

describe('pickDiverseSeeds', () => {
  test('kiest om de beurt uit een ander hoofdgenre', () => {
    const seeds = pickDiverseSeeds([
      { id: 1, genres: ['Familie'] },
      { id: 2, genres: ['Familie'] },
      { id: 3, genres: ['Familie'] },
      { id: 4, genres: ['Thriller'] },
      { id: 5, genres: ['Drama'] },
    ], 3);
    assert.deepEqual(seeds, [1, 4, 5]);
  });

  test('respecteert het maximum en dubbele ids', () => {
    assert.deepEqual(pickDiverseSeeds([{ id: 1 }, { id: 1 }, { id: 2 }], 5), [1, 2]);
    assert.deepEqual(pickDiverseSeeds([{ id: 1 }, { id: 2 }, { id: 3 }], 2), [1, 2]);
  });
});

describe('diversifyRanking', () => {
  test('verandert niets aan de scores en verliest geen films', () => {
    const movies = [
      { id: 1, match_percentage: 90 },
      { id: 2, match_percentage: 80 },
      { id: 3, match_percentage: 70 },
    ];
    const result = diversifyRanking(movies);
    assert.deepEqual(result.map((m) => m.id), [1, 2, 3]);
    assert.deepEqual(result.map((m) => m.match_percentage), [90, 80, 70]);
  });

  test('een tweede deel uit dezelfde reeks zakt onder een andere film', () => {
    const result = diversifyRanking([
      { id: 1, match_percentage: 90, collection_movie_ids: [2] },
      { id: 2, match_percentage: 89, collection_movie_ids: [1] },
      { id: 3, match_percentage: 80 },
    ]);
    assert.deepEqual(result.map((m) => m.id), [1, 3, 2]);
  });

  test('niet steeds dezelfde favoriet als aanbeveler bovenaan', () => {
    const recommendedBy = new Map([[1, [100]], [2, [100]], [3, [100]], [4, [200]]]);
    const result = diversifyRanking([
      { id: 1, match_percentage: 90 },
      { id: 2, match_percentage: 89 },
      { id: 3, match_percentage: 88 },
      { id: 4, match_percentage: 84 },
    ], recommendedBy);
    assert.ok(result.findIndex((m) => m.id === 4) < 3);
  });
});
