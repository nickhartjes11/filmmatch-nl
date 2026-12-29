import assert from 'node:assert/strict';
import test from 'node:test';
import { diversifyRanking } from './diversity.ts';
import { isLittleKnown, obscurityPenalty } from './popularity.ts';

test('hoe minder stemmen, hoe verder een film zakt', () => {
  assert.equal(obscurityPenalty({ imdb_votes: 200_000 }), 0);
  assert.equal(obscurityPenalty({ imdb_votes: 0 }), 30);
  assert.ok(obscurityPenalty({ imdb_votes: 17_000 }) > obscurityPenalty({ imdb_votes: 35_000 }));
});

test('een film met een onbekend aantal stemmen zakt niet', () => {
  assert.equal(obscurityPenalty({ imdb_votes: null }), 0);
  assert.equal(isLittleKnown({}), false);
});

test('voor Nederlandse films ligt de lat lager', () => {
  assert.equal(isLittleKnown({ imdb_votes: 6_000, original_language: 'ta' }), true);
  assert.equal(isLittleKnown({ imdb_votes: 6_000, original_language: 'nl' }), false);
});

test('een onbekende film met een hogere match komt achter bekende films', () => {
  const films = [
    { id: 1, match_percentage: 84, imdb_votes: 17_000, genres: ['Misdaad'] },
    { id: 2, match_percentage: 78, imdb_votes: 900_000, genres: ['Drama'] },
  ];
  assert.deepEqual(diversifyRanking(films, undefined, obscurityPenalty).map(({ id }) => id), [2, 1]);
});
