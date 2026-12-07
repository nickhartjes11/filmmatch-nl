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
  const imdb = (rating: string) => ({ rating, rating_source: 'IMDb' as const });
  const watched = [
    film(1, { genres: ['Sciencefiction', 'Drama'], release_date: '1995-01-01', director: 'Christopher Nolan', ...imdb('8.0') }),
    film(2, { genres: ['Sciencefiction'], release_date: '1999-01-01', director: 'Christopher Nolan', ...imdb('6.9') }),
    film(3, { genres: ['Sciencefiction', 'Actie'], release_date: '1998-01-01', ...imdb('7.5') }),
    film(4, { genres: ['Komedie', 'Drama'], release_date: '2015-01-01', ...imdb('8.0') }),
    film(5, { genres: ['Komedie'], release_date: '2016-01-01', ...imdb('7.0') }),
    film(6, { genres: ['Komedie', 'Drama'], release_date: '2018-01-01', ...imdb('7.2') }),
  ];
  const ratings = { 1: 9, 2: 9, 3: 8, 4: 5, 5: 6, 6: 6.5 };

  test('jij vs. IMDb, guilty pleasure en overschat', () => {
    const profile = buildFilmProfile(watched, ratings);
    assert.equal(profile.versusImdb?.films, 6);
    // Verschillen: +1, +2,1, +0,5, -3, -1, -0,7 → gemiddeld -0,18.
    assert.ok(Math.abs((profile.versusImdb?.difference ?? 0) - (-1.1 / 6)) < 1e-9);
    assert.equal(profile.guiltyPleasure?.movie.id, 2);
    assert.equal(profile.overrated?.movie.id, 4);
  });

  test('hoogste en laagste genre, opvallend genre en filmtype zonder drama', () => {
    const profile = buildFilmProfile(watched, ratings);
    assert.equal(profile.highestGenre?.name, 'Sciencefiction');
    assert.equal(profile.lowestGenre?.name, 'Komedie');
    assert.equal(profile.standout?.name, 'Sciencefiction');
    assert.equal(profile.type?.name, 'De Toekomstdromer');
    assert.equal(profile.decade, null);
    assert.match(profile.type?.description ?? '', /Christopher Nolan is jouw regisseur/);
  });

  test('te weinig films: nog niets', () => {
    const profile = buildFilmProfile([film(1, { genres: ['Drama'] })], {});
    assert.equal(profile.type, null);
    assert.equal(profile.versusImdb, null);
  });
});
