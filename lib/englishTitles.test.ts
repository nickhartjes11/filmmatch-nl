import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { englishTitleFor, withEnglishTitles } from './englishTitles.ts';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const lion = { id: 8587, title: 'De Leeuwenkoning', original_title: 'The Lion King', original_language: 'en', poster_path: '/nl.jpg' };

test('Engelse films krijgen hun Engelse titel, andere talen niet', () => {
  assert.equal(englishTitleFor(lion), 'The Lion King');
  assert.equal(englishTitleFor({ ...lion, title: 'The Lion King' }), null);
  assert.equal(englishTitleFor({ id: 1, title: 'Zwartboek', original_title: 'Zwartboek', original_language: 'nl' }), null);
  assert.equal(englishTitleFor({ id: 129, title: 'De reis van Chihiro', original_title: '千と千尋の神隠し', original_language: 'ja' }), null);
  assert.equal(englishTitleFor({ id: 2, title: 'Iets', original_language: 'en' }), null);
});

test('Vaiana en Zootropolis houden hun naam', () => {
  assert.equal(englishTitleFor({ id: 277834, title: 'Vaiana', original_title: 'Moana', original_language: 'en' }), null);
  assert.equal(englishTitleFor({ id: 269149, title: 'Zootropolis', original_title: 'Zootopia', original_language: 'en' }), null);
});

test('titel en poster worden Engels, en alleen vertaalde films kosten een vraag', async () => {
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => {
    asked.push(url);
    return new Response(JSON.stringify({ title: 'The Lion King', poster_path: '/en.jpg' }));
  }) as typeof fetch;
  const other = { id: 13, title: 'Forrest Gump', original_title: 'Forrest Gump', original_language: 'en', poster_path: '/f.jpg' };
  const [first, second] = await withEnglishTitles([lion, other], 'k');
  assert.equal(first.title, 'The Lion King');
  assert.equal(first.poster_path, '/en.jpg');
  assert.equal(second, other);
  assert.equal(asked.length, 1);
});

test('valt TMDB uit, dan klopt de titel en blijft de poster staan', async () => {
  globalThis.fetch = (async () => { throw new Error('weg'); }) as typeof fetch;
  const [movie] = await withEnglishTitles([lion], 'k');
  assert.equal(movie.title, 'The Lion King');
  assert.equal(movie.poster_path, '/nl.jpg');
});
