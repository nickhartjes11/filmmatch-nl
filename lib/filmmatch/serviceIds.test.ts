import assert from 'node:assert/strict';
import test from 'node:test';
import { readServiceIds, SERVICE_IDS, serviceIdQuery } from './serviceIds.ts';

const row = (imdb: string, external: string) => ({ imdb: { value: imdb }, external: { value: external } });

test('vraagt alleen naar geldige IMDb-nummers', () => {
  const query = serviceIdQuery('P1874', ['tt2582802', 'tt1" } DROP', '']);
  assert.match(query, /VALUES \?imdb \{ "tt2582802" \}/);
  assert.match(query, /wdt:P1874/);
});

test('leest nummers en slaat vreemde of dubbele over', () => {
  const ids = readServiceIds({ results: { bindings: [
    row('tt1', '70299275'), row('tt1', '70299275'),
    row('tt2', '111111'), row('tt2', '222222'),
    row('tt3', '../login'),
  ] } }, SERVICE_IDS.Netflix.pattern);
  assert.deepEqual([...ids], [['tt1', '70299275']]);
});

test('een leeg antwoord geeft geen nummers', () => {
  assert.equal(readServiceIds({}, SERVICE_IDS.Netflix.pattern).size, 0);
});
