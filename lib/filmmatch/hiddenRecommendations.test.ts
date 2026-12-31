import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { hiddenRecommendationsKey, readHiddenRecommendations } from './hiddenRecommendations.ts';

const stub = (value: string | null) => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => key === hiddenRecommendationsKey('a') ? value : null } });
};
afterEach(() => { Reflect.deleteProperty(globalThis, 'localStorage'); });

test('leest de oude lijst van deze gebruiker', () => {
  stub('[155, 603]');
  assert.deepEqual(readHiddenRecommendations('a'), [155, 603]);
  assert.deepEqual(readHiddenRecommendations('b'), []);
  assert.deepEqual(readHiddenRecommendations(null), []);
});

test('rommel of niets geeft een lege lijst', () => {
  for (const value of [null, 'kapot', '{}', '["x", -1, null]']) { stub(value); assert.deepEqual(readHiddenRecommendations('a'), []); }
});
