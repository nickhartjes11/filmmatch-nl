import assert from 'node:assert/strict';
import test from 'node:test';
import { CHRISTMAS_MOVIE_IDS, isChristmasWeek, showSnow } from './christmas.ts';

test('kerstweek loopt van 22 t/m 28 december, in Nederlandse tijd', () => {
  assert.equal(isChristmasWeek(new Date('2026-12-21T22:59:00Z')), false);
  assert.equal(isChristmasWeek(new Date('2026-12-21T23:00:00Z')), true);
  assert.equal(isChristmasWeek(new Date('2026-12-28T22:59:00Z')), true);
  assert.equal(isChristmasWeek(new Date('2026-12-28T23:00:00Z')), false);
});

test('geen dubbele kerstfilms', () => {
  assert.equal(new Set(CHRISTMAS_MOVIE_IDS).size, CHRISTMAS_MOVIE_IDS.length);
});

test('het sneeuwt nooit buiten de kerstweek', () => {
  assert.equal(showSnow(new Date('2026-12-21T12:00:00Z')), false);
  assert.equal(showSnow(new Date('2026-12-29T12:00:00Z')), false);
});
