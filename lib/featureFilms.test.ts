import assert from 'node:assert/strict';
import test from 'node:test';
import { isFeatureFilm } from './featureFilms.ts';

test('documentaires en concerten zijn geen speelfilm', () => {
  assert.equal(isFeatureFilm({ genres: ['Documentaire'] }), false);
  assert.equal(isFeatureFilm({ genres: ['Documentaire', 'Misdaad'] }), false);
  assert.equal(isFeatureFilm({ genres: ['Muziek', 'Documentaire'] }), false);
  assert.equal(isFeatureFilm({ genres: ['Muziek'] }), false);
});

test('speelfilms over muziek blijven staan', () => {
  assert.equal(isFeatureFilm({ genres: ['Drama', 'Muziek', 'Thriller'] }), true);
  assert.equal(isFeatureFilm({ genres: ['Muziek', 'Drama'] }), true);
});

test('zonder bekende genres laten we een film staan', () => {
  assert.equal(isFeatureFilm({ genres: [] }), true);
  assert.equal(isFeatureFilm({}), true);
});
