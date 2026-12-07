import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Movie } from '../../components/types';
import { activeSkippedIds, dayKey, pickDailyFive, remainingCount } from './dailyFive.ts';
import { buildFilmProfile } from './filmProfile.ts';

const netflix = { provider_id: 8, provider_name: 'Netflix', logo_path: '/n.png' };
const disney = { provider_id: 337, provider_name: 'Disney+', logo_path: '/d.png' };
const film = (id: number, extra: Partial<Movie> = {}): Movie => ({
  id, title: `Film ${id}`, overview: '', poster_path: `/p${id}.jpg`, release_date: '2010-01-01', genres: [], providers: [netflix], ...extra,
} as Movie);

describe('pickDailyFive', () => {
  const candidates = Array.from({ length: 40 }, (_, i) => film(i + 1, { imdb_votes: (40 - i) * 1000, match_percentage: i * 2 }));

  test('vijf films, alleen van jouw diensten, zonder wat je al kent', () => {
    const other = film(100, { providers: [disney], imdb_votes: 10_000_000 });
    const picked = pickDailyFive({ candidates: [other, ...candidates], excludeIds: new Set([1, 2]), platforms: ['Netflix'], seed: 'a:2026-12-07' });
    assert.equal(picked.length, 5);
    assert.equal(new Set(picked.map((m) => m.id)).size, 5);
    assert.ok(picked.every((m) => m.id !== 100 && m.id !== 1 && m.id !== 2));
  });

  test('zelfde dag, zelfde films; andere dag, andere films', () => {
    const options = { candidates, excludeIds: new Set<number>(), platforms: ['Netflix'] };
    const a = pickDailyFive({ ...options, seed: 'u:2026-12-07' }).map((m) => m.id);
    assert.deepEqual(pickDailyFive({ ...options, seed: 'u:2026-12-07' }).map((m) => m.id), a);
    assert.notDeepEqual(pickDailyFive({ ...options, seed: 'u:2026-12-08' }).map((m) => m.id), a);
  });

  test('weinig films: geeft wat er is', () => {
    assert.equal(pickDailyFive({ candidates: candidates.slice(0, 3), excludeIds: new Set(), platforms: ['Netflix'], seed: 's' }).length, 3);
    assert.equal(pickDailyFive({ candidates, excludeIds: new Set(), platforms: [], seed: 's' }).length, 0);
  });
});

test('remainingCount en overgeslagen films verlopen na 30 dagen', () => {
  assert.equal(remainingCount({ date: 'x', movies: [film(1), film(2)], done: { 1: 'skip' }, bannerDismissed: false }), 1);
  const today = new Date('2026-12-07T12:00:00');
  assert.equal(dayKey(today), '2026-12-07');
  assert.deepEqual([...activeSkippedIds({ 1: '2026-12-01', 2: '2026-10-01' }, today)], [1]);
});

describe('buildFilmProfile', () => {
  test('filmtype uit je favoriete genre, met decennium en regisseur', () => {
    const watched = [
      film(1, { genres: ['Thriller'], release_date: '1995-01-01', director: 'David Fincher' }),
      film(2, { genres: ['Thriller', 'Misdaad'], release_date: '1999-01-01', director: 'David Fincher' }),
      film(3, { genres: ['Komedie'], release_date: '2004-01-01' }),
    ];
    const profile = buildFilmProfile(watched, { 1: 9, 2: 8, 3: 4 });
    assert.equal(profile.genres[0].name, 'Thriller');
    assert.equal(profile.decade, 1990);
    assert.equal(profile.type?.name, 'De Spanningszoeker');
    assert.match(profile.type?.description ?? '', /jaren '90.*David Fincher is jouw regisseur/);
  });

  test('te weinig films: nog geen filmtype', () => {
    assert.equal(buildFilmProfile([film(1, { genres: ['Drama'] })], {}).type, null);
  });
});
