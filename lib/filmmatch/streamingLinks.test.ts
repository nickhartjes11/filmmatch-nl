import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_PLATFORM_NAMES } from './catalog.ts';
import { CATALOGS, readStreamingLinks, readSyncState, requestsAllowed, safeServiceUrl } from './streamingLinks.ts';

test('vraagt alle vijf de diensten op, alleen het gewone abonnement', () => {
  assert.equal(CATALOGS, 'netflix.subscription,prime.subscription,disney.subscription,hbo.subscription,videoland.subscription');
  assert.equal(CATALOGS.split(',').length, ALL_PLATFORM_NAMES.length);
});

test('leest links per film en laat huur, series en andere landen weg', () => {
  const links = readStreamingLinks({ shows: [
    { tmdbId: 'movie/27205', streamingOptions: {
      nl: [
        { type: 'rent', link: 'https://www.primevideo.com/detail/HUUR', service: { id: 'prime' } },
        { type: 'subscription', link: 'https://play.hbomax.com/movie/abc', service: { id: 'hbo' } },
        { type: 'subscription', link: 'https://www.primevideo.com/detail/ABC', service: { id: 'prime' } },
        { type: 'subscription', link: 'https://mubi.com/films/x', service: { id: 'mubi' } },
      ],
      us: [{ type: 'subscription', link: 'https://www.netflix.com/title/1', service: { id: 'netflix' } }],
    } },
    { tmdbId: 'tv/5', streamingOptions: { nl: [{ type: 'subscription', link: 'https://www.netflix.com/title/2', service: { id: 'netflix' } }] } },
    {},
  ] });
  assert.deepEqual(links, [
    { movieId: 27205, service: 'HBO Max', url: 'https://play.hbomax.com/movie/abc' },
    { movieId: 27205, service: 'Prime Video', url: 'https://www.primevideo.com/detail/ABC' },
  ]);
});

test('laat alleen veilige links naar de dienst zelf door', () => {
  assert.equal(safeServiceUrl('Netflix', 'https://netflix.com.kwaad.nl/title/1'), null);
  assert.equal(safeServiceUrl('Netflix', 'https://nepnetflix.com/title/1'), null);
  assert.equal(safeServiceUrl('Netflix', 'http://www.netflix.com/title/1'), null);
  assert.equal(safeServiceUrl('Netflix', 'javascript:alert(1)'), null);
  assert.equal(safeServiceUrl('Netflix', 'https://www.netflix.com/'), null);
  assert.equal(safeServiceUrl('Onbekend', 'https://www.netflix.com/title/1'), null);
});

test('zet een Videoland-link om naar het adres waar de app op reageert', () => {
  assert.equal(safeServiceUrl('Videoland', 'https://www.videoland.com/films/parasite-p_123'), 'https://v2.videoland.com/parasite-p_123');
});

test('blijft binnen de gratis aanvragen per maand', () => {
  assert.equal(requestsAllowed(readSyncState(null, '2026-12')), 100);
  const saved = JSON.stringify({ cursor: '12:Heat', month: '2026-12', used: 940, rounds: 0 });
  assert.equal(requestsAllowed(readSyncState(saved, '2026-12')), 10);
  assert.deepEqual(readSyncState(saved, '2027-01'), { cursor: '12:Heat', month: '2027-01', used: 0, rounds: 0 });
  assert.equal(requestsAllowed({ cursor: null, month: '2027-01', used: 0, rounds: 1 }), 25);
  assert.equal(requestsAllowed({ cursor: null, month: '2027-01', used: 999, rounds: 1 }), 0);
  assert.equal(readSyncState('kapot', '2027-01').cursor, null);
});
