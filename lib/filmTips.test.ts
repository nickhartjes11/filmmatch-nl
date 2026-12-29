import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHRISTMAS_TIPS, CINEMA_TIPS, STREAMING_TIP_COUNT, WEEKLY_TIPS, cinemaTips, pickTips, spareTips, tipWeek, weekTips, type TipCandidate } from './filmTips.ts';

const candidate = (tmdbId: number, extra: Partial<TipCandidate> = {}): TipCandidate =>
  ({ tip: { tmdbId, headline: '', reason: '' }, onMyServices: true, seen: false, score: 50, ...extra });
const ids = (list: TipCandidate[], count = 4) => pickTips(list, count).map((tip) => tip.tmdbId);

test('films die je al zag, worden nooit getipt', () => {
  assert.deepEqual(ids([candidate(1, { seen: true, score: 99 }), candidate(2), candidate(3, { seen: true })]), [2]);
  assert.deepEqual(ids([candidate(1, { seen: true })]), []);
});

test('eerst jouw diensten, dan de beste match, dan de volgorde van de lijst', () => {
  assert.deepEqual(ids([candidate(1, { onMyServices: false, score: 99 }), candidate(2, { score: 60 }), candidate(3, { score: 80 }), candidate(4, { score: 60 })]), [3, 2, 4, 1]);
  assert.equal(ids(Array.from({ length: 9 }, (_, index) => candidate(index + 1)), STREAMING_TIP_COUNT).length, 4);
});

test('vooraan twee nieuwe films op jouw diensten, ook als oudere beter scoren', () => {
  const old = [1, 2, 3].map((id) => candidate(id, { score: 90 }));
  const recent = [4, 5, 6].map((id) => candidate(id, { score: id, recent: true }));
  assert.deepEqual(ids([...old, ...recent]), [6, 5, 1, 2]);
  assert.deepEqual(ids([...old, candidate(7, { recent: true, onMyServices: false })]), [1, 2, 3, 7]);
});

test('de lijsten passen in één vraag aan de films-API en hebben geen dubbele films', () => {
  for (const list of [...WEEKLY_TIPS.map((_, week) => [...weekTips(week), ...spareTips(week)]), CINEMA_TIPS, CHRISTMAS_TIPS]) {
    assert.ok(list.length > 0 && list.length <= 25);
    assert.equal(new Set(list.map((tip) => tip.tmdbId)).size, list.length);
    assert.ok(list.every((tip) => tip.headline && tip.reason));
  }
});

test('elke zondag om middernacht (Nederlandse tijd) begint een nieuwe week', () => {
  const saturday = tipWeek(new Date('2027-01-02T22:59:00Z'));
  const sunday = tipWeek(new Date('2027-01-02T23:01:00Z'));
  assert.equal(sunday, saturday + 1);
  assert.equal(tipWeek(new Date('2027-01-09T22:59:00Z')), sunday);
  // Zomertijd: middernacht is dan 22.00 uur UTC.
  assert.equal(tipWeek(new Date('2027-07-03T22:01:00Z')), tipWeek(new Date('2027-07-03T21:59:00Z')) + 1);
});

test('zes weken achter elkaar geen enkele film dubbel', () => {
  const all = Array.from({ length: 6 }, (_, week) => weekTips(2970 + week)).flat().map((tip) => tip.tmdbId);
  assert.equal(all.length, 72);
  assert.equal(new Set(all).size, 72);
});

test('de bioscooptip wisselt per week', () => {
  assert.notEqual(cinemaTips(1)[0], cinemaTips(2)[0]);
  assert.equal(cinemaTips(1).length, CINEMA_TIPS.length);
});

test('reservefilms vullen alleen aan', () => {
  assert.deepEqual(ids([candidate(1, { spare: true, recent: true, score: 99 }), candidate(2, { score: 10 }), candidate(3, { onMyServices: false, score: 80 })]), [2, 1, 3]);
});
