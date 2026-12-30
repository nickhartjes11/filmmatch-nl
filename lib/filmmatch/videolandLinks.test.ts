import assert from 'node:assert/strict';
import test from 'node:test';
import { matchVideolandFilms, readVideolandTitles, titleSlugs } from './videolandLinks.ts';

const sitemap = (...pages: string[]) => `<urlset>${pages.map((page) => `<url><loc>https://v2.videoland.com/${page}</loc></url>`).join('')}</urlset>`;

test('leest alleen titelpagina\'s uit de lijst van Videoland', () => {
  const pages = readVideolandTitles(sitemap('the-holiday-p_1047', 'the-holiday-p_1047', 'live', 'serie-p_5/aflevering-c_9')
    + '<loc>https://elders.nl/film-p_1</loc>');
  assert.deepEqual([...pages], [['the-holiday', ['the-holiday-p_1047']]]);
});

test('koppelt titels met leestekens en accenten', () => {
  const pages = readVideolandTitles(sitemap('mr-mrs-smith-p_1', 'top-gun-maverick-p_2', 'amelie-p_3', 'oceans-eleven-p_4'));
  const films = ['Mr. & Mrs. Smith', 'Top Gun: Maverick', 'Amélie', "Ocean's Eleven", 'Parasite'].map((title, id) => ({ id, title }));
  assert.deepEqual([...matchVideolandFilms(films, pages)], [[0, 'mr-mrs-smith-p_1'], [1, 'top-gun-maverick-p_2'], [2, 'amelie-p_3'], [3, 'oceans-eleven-p_4']]);
});

test('koppelt niet bij twijfel', () => {
  const pages = readVideolandTitles(sitemap('sonic-p_1', 'sonic-p_2', 'pinokkio-p_3'));
  const films = [{ id: 1, title: 'Sonic' }, { id: 2, title: 'Pinokkio' }, { id: 3, title: 'Pinokkio' }];
  assert.equal(matchVideolandFilms(films, pages).size, 0);
});

test('een titel in een ander schrift of zonder titel geeft niets', () => {
  assert.deepEqual(titleSlugs('기생충'), []);
  assert.equal(matchVideolandFilms([{ id: 1, title: null }], new Map()).size, 0);
});
