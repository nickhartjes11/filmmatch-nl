import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Movie } from '../../components/types';
import { activeSkippedIds, countJudgedGenres, dayKey, describeLearning, pickDailyFive, remainingCount, type DailyFiveState } from './dailyFive.ts';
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
    const { movies: picked, newIds } = pickDailyFive({ candidates: [other, ...candidates], excludeIds: new Set([1, 2]), platforms: ['Netflix'], seed: 'a:2026-12-07' });
    assert.deepEqual(newIds, picked.slice(3).map((m) => m.id));
    assert.equal(picked.length, 5);
    assert.equal(new Set(picked.map((m) => m.id)).size, 5);
    assert.ok(picked.every((m) => m.id !== 100 && m.id !== 1 && m.id !== 2));
  });

  test('zelfde dag, zelfde films; andere dag, andere films', () => {
    const options = { candidates, excludeIds: new Set<number>(), platforms: ['Netflix'] };
    const a = pickDailyFive({ ...options, seed: 'u:2026-12-07' }).movies.map((m) => m.id);
    assert.deepEqual(pickDailyFive({ ...options, seed: 'u:2026-12-07' }).movies.map((m) => m.id), a);
    assert.notDeepEqual(pickDailyFive({ ...options, seed: 'u:2026-12-08' }).movies.map((m) => m.id), a);
  });

  test('weinig films: geeft wat er is', () => {
    assert.equal(pickDailyFive({ candidates: candidates.slice(0, 3), excludeIds: new Set(), platforms: ['Netflix'], seed: 's' }).movies.length, 3);
    assert.equal(pickDailyFive({ candidates, excludeIds: new Set(), platforms: [], seed: 's' }).movies.length, 0);
  });

  test('bekende films verschillen van genre, en onbekende genres krijgen vaker voorrang', () => {
    const genres = ['Actie', 'Drama', 'Komedie', 'Horror'];
    const mixed = Array.from({ length: 40 }, (_, i) => film(i + 1, { imdb_votes: 100_000, genres: [genres[i % 4]] }));
    const genreCounts = countJudgedGenres([...Array(20)].flatMap(() => [{ genres: ['Actie'] }, { genres: ['Drama'] }, { genres: ['Komedie'] }]));
    let horror = 0;
    for (let day = 0; day < 50; day += 1) {
      const known = pickDailyFive({ candidates: mixed, excludeIds: new Set(), platforms: ['Netflix'], genreCounts, seed: 'u:' + day }).movies.slice(0, 3);
      assert.equal(new Set(known.map((m) => m.genres?.[0])).size, 3);
      if (known.some((m) => m.genres?.[0] === 'Horror')) horror += 1;
    }
    assert.ok(horror >= 48, 'horror op ' + horror + ' van 50 dagen');
  });

  test('stap 1 laat geen onbekende films zien, ook niet als hun genre nieuw is', () => {
    const popular = [1, 2, 3, 4].map((id) => film(id, { imdb_votes: 200_000, genres: ['Actie'] }));
    const obscure = Array.from({ length: 30 }, (_, i) => film(i + 10, { imdb_votes: i % 2 ? null : 900, genres: ['Western'] }));
    for (let day = 0; day < 20; day += 1) {
      const { movies } = pickDailyFive({ candidates: [...obscure, ...popular], excludeIds: new Set(), platforms: ['Netflix'], genreCounts: new Map([['actie', 50]]), seed: 'u:' + day });
      assert.ok(movies.slice(0, 3).every((m) => m.id < 10));
    }
  });

  test('een genre dat je liever niet ziet krijgt geen voorrang', () => {
    assert.equal(countJudgedGenres([{ genres: ['Fantasie'] }, { genres: ['Fantasy'] }], ['Horror']).get('fantasy'), 2);
    assert.equal(countJudgedGenres([], ['Horror']).get('horror'), Infinity);
  });
});

test('describeLearning vertelt alleen wat uit je antwoorden blijkt', () => {
  const state = (extra: Partial<DailyFiveState>): DailyFiveState => ({
    date: 'x', bannerDismissed: false, done: {}, movies: [film(1, { match_percentage: 45, genres: ['Thriller'] }), film(2, { match_percentage: 80 })], ...extra,
  });
  assert.match(describeLearning(state({ done: { 1: 'love', 2: 'skip' }, scores: { 1: 8.5 } })), /Verrassing.*45% match.*8,5/);
  assert.match(describeLearning(state({ done: { 1: 'love', 2: 'skip' }, scores: { 1: 6.5 } })), /6,5.*thriller/);
  assert.match(describeLearning(state({ done: { 1: 'skip', 2: 'dislike' }, scores: { 2: 3 } })), /viel tegen.*80% match/);
  assert.match(describeLearning(state({ done: { 1: 'reject', 2: 'skip' } })), /níét/);
  assert.match(describeLearning(state({ done: { 1: 'skip', 2: 'watchlist' } })), /Film 2 staat op je watchlist/);
  assert.match(describeLearning(state({ done: { 1: 'skip', 2: 'skip' } })), /andere films/);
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
