import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_PLATFORM_NAMES } from './catalog.ts';
import { serviceLink } from './openService.ts';

test('alle diensten uit FilmMatch zijn te openen via een veilig adres', () => {
  assert.equal(ALL_PLATFORM_NAMES.length, 5);
  for (const name of ALL_PLATFORM_NAMES) assert.match(serviceLink(name)?.url ?? '', /^https:\/\//);
});

test('Netflix en Prime Video zoeken meteen op de titel, ook met vreemde tekens', () => {
  assert.deepEqual(serviceLink('Netflix', 'Fast & Furious?'), { url: 'https://www.netflix.com/search?q=Fast%20%26%20Furious%3F', needsTitle: false, direct: false });
  assert.deepEqual(serviceLink('Prime Video', 'Amélie'), { url: 'https://www.primevideo.com/search?phrase=Am%C3%A9lie', needsTitle: false, direct: false });
});

test('bij de andere diensten vul je de titel zelf in', () => {
  for (const name of ['Disney+', 'HBO Max', 'Videoland']) {
    assert.equal(serviceLink(name, 'Whiplash')?.needsTitle, true);
    assert.equal(serviceLink(name)?.needsTitle, false);
  }
});

test('met een Netflix-nummer ga je direct naar de film', () => {
  assert.deepEqual(serviceLink('Netflix', 'Whiplash', '70299275'), { url: 'https://www.netflix.com/title/70299275', needsTitle: false, direct: true });
  assert.equal(serviceLink('Disney+', 'Coco', 'entity-1')?.url, 'https://www.disneyplus.com/browse/entity-1');
  assert.equal(serviceLink('HBO Max', 'Whiplash', '123')?.url, 'https://play.hbomax.com/movies');
});

test('Videoland opent op een adres waar de app naar luistert', () => {
  assert.deepEqual(serviceLink('Videoland', 'The Holiday', 'the-holiday-p_1047'), { url: 'https://v2.videoland.com/the-holiday-p_1047', needsTitle: false, direct: true });
  assert.equal(serviceLink('Videoland', 'Parasite')?.url, 'https://v2.videoland.com/');
});

test('een complete link werkt ook, maar alleen naar de dienst zelf', () => {
  assert.deepEqual(serviceLink('HBO Max', 'Dune', 'https://play.hbomax.com/movie/abc'), { url: 'https://play.hbomax.com/movie/abc', needsTitle: false, direct: true });
  assert.deepEqual(serviceLink('HBO Max', 'Dune', 'https://elders.nl/movie/abc'), { url: 'https://play.hbomax.com/movies', needsTitle: true, direct: false });
});

test('een onbekende dienst heeft geen adres', () => {
  assert.equal(serviceLink('Onbekend', 'Whiplash'), null);
  assert.equal(serviceLink('constructor'), null);
});
