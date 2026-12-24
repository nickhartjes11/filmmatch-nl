import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSimilarSources, parseSimilarTurn, resolveSimilarTurn } from './similarTurn.ts';

const film = (id: number, genre = 'Drama') => ({ id, title: `Film ${id}`, genres: [genre] });

test('laatst goed beoordeelde film eerst, daarna toppers uit wisselende genres en hartjes', () => {
  const watched = [film(1), film(2), film(3), film(4, 'Actie'), film(5, 'Drama'), film(6)];
  const { newest, sources } = buildSimilarSources(watched, { 1: 4, 2: 7, 3: 9, 4: 8, 5: 8.5, 6: 7 }, [film(9), film(3), film(1)]);
  assert.equal(newest, 2);
  assert.deepEqual(sources.map((movie) => movie.id), [2, 3, 4, 5, 9]);
});

test('zonder goede cijfers tellen alleen je hartjes', () => {
  assert.deepEqual(buildSimilarSources([film(1)], {}, [film(7)]), { newest: null, sources: [film(7)] });
  assert.deepEqual(buildSimilarSources([], {}, []).sources, []);
});

test('zelfde dag blijft staan, nieuwe dag schuift door, nieuw goed cijfer komt vooraan', () => {
  const stored = { newest: 2, day: '2026-12-24', turn: 3 };
  assert.equal(resolveSimilarTurn(stored, 2, '2026-12-24').turn, 3);
  assert.equal(resolveSimilarTurn(stored, 2, '2026-12-25').turn, 4);
  assert.deepEqual(resolveSimilarTurn(stored, 8, '2026-12-25'), { newest: 8, day: '2026-12-25', turn: 0 });
  assert.deepEqual(resolveSimilarTurn(stored, null, '2026-12-24'), stored);
  assert.equal(resolveSimilarTurn(null, 2, '2026-12-24').turn, 0);
});

test('kapotte opgeslagen gegevens worden genegeerd', () => {
  for (const raw of [null, 'x', '{}', '{"day":"a","turn":-1}', '5']) assert.equal(parseSimilarTurn(raw), null);
  assert.deepEqual(parseSimilarTurn('{"newest":2,"day":"a","turn":1}'), { newest: 2, day: 'a', turn: 1 });
});
