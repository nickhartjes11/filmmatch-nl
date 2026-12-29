import assert from 'node:assert/strict';
import test from 'node:test';
import type { Movie } from '../../components/types';
import { STAMP_DEFINITIONS, almostEarned, buildStamps, collectedStamps, countAvailable, countEarned, newlyEarned, passportRank } from './stamps.ts';

let nextId = 1;
const film = (extra: Partial<Movie> = {}): Movie => ({ id: nextId++, title: 'Film', overview: '', poster_path: '', release_date: '2015-01-01', providers: [], genres: [], ...extra });
const many = (count: number, extra: Partial<Movie> = {}) => Array.from({ length: count }, () => film(extra));
const find = (stamps: ReturnType<typeof buildStamps>, id: string) => stamps.find((stamp) => stamp.id === id)!;

test('films die je al zag leveren meteen alle gehaalde stempels op', () => {
  const stamp = find(buildStamps(many(27, { genres: ['Thriller'] }), {}), 'thriller');
  assert.deepEqual([stamp.count, stamp.earned, stamp.reached, stamp.next], [27, 3, 25, 50]);
  assert.equal(stamp.films.length, 27);
});

test('zonder films heb je geen stempels', () => {
  const stamps = buildStamps([], {});
  assert.equal(countEarned(stamps), 0);
  assert.deepEqual(almostEarned(stamps), []);
});

test('dezelfde film telt één keer', () => {
  const movie = film();
  assert.equal(find(buildStamps([movie, movie], {}), 'kijker').count, 1);
});

test('genres: beide schrijfwijzen tellen, en aangevulde gegevens gaan voor', () => {
  const movies = [film({ genres: ['Fantasie'] }), film({ genres: ['Fantasy', 'Fantasie'] }), film({ genres: [] })];
  const stamps = buildStamps(movies, {}, { [movies[2].id]: { genres: ['Fantasy'] } });
  assert.equal(find(stamps, 'fantasy').count, 3);
  assert.equal(find(stamps, 'allesproever').count, 1);
});

test('jaartal, speelduur en taal; onbekend telt niet mee', () => {
  const stamps = buildStamps([
    film({ release_date: '1979-12-31', runtime_minutes: 150, original_language: 'nl' }),
    film({ release_date: '1980-01-01', runtime: '1u 30m', original_language: 'en' }),
    film({ release_date: '', runtime_minutes: null }),
  ], {});
  assert.deepEqual(['klassiek', 'tachtig', 'marathon', 'kort', 'nederlands', 'wereld'].map((id) => find(stamps, id).count), [1, 1, 1, 1, 1, 2]);
});

test('cijfers tellen alleen bij films die je gezien hebt', () => {
  const [ten, low] = many(2);
  const stamps = buildStamps([ten, low], { [ten.id]: 10, [low.id]: 4, 99999: 10 });
  assert.deepEqual(['jury', 'tien', 'streng'].map((id) => find(stamps, id).count), [2, 1, 1]);
});

test('trouwe fan kijkt naar de regisseur met de meeste films', () => {
  const stamp = find(buildStamps([...many(3, { director: 'A' }), ...many(2, { director: 'B' })], {}), 'regisseur');
  assert.deepEqual([stamp.count, stamp.earned, stamp.detail], [3, 1, 'A']);
});

test('een nieuwe film kan een nieuwe stempel geven, een gewone niet', () => {
  const nine = many(9);
  const ten = [...nine, film()];
  assert.deepEqual(newlyEarned(buildStamps(nine, {}), buildStamps(ten, {})).map(({ id }) => id), ['kijker']);
  assert.deepEqual(newlyEarned(buildStamps(ten, {}), buildStamps([...ten, film()], {})), []);
});

test('elke gehaalde stempel staat los in je paspoort, de hoogste eerst', () => {
  const stamps = buildStamps(many(27, { genres: ['Thriller'] }), {});
  const collected = collectedStamps(stamps);
  assert.equal(collected.length, countEarned(stamps));
  assert.deepEqual(collected.filter(({ stamp }) => stamp.id === 'thriller').map(({ step }) => step), [25, 10, 5]);
});

test('volle reeks heeft geen volgende stempel', () => {
  const stamp = find(buildStamps([], {}, {}, 12), 'vrienden');
  assert.equal(stamp.next, null);
  assert.equal(stamp.earned, stamp.steps.length);
});

test('elke stempel is uniek, past op de rand en loopt op', () => {
  assert.equal(new Set(STAMP_DEFINITIONS.map(({ id }) => id)).size, STAMP_DEFINITIONS.length);
  for (const { name, steps } of STAMP_DEFINITIONS) {
    assert.ok(name.length <= 14, name);
    assert.deepEqual([...steps], [...new Set(steps)].sort((a, b) => a - b));
  }
});

test('titels op het paspoort', () => {
  assert.deepEqual(passportRank(0), { name: 'Nieuwkomer', next: { name: 'Dagjesmens', needed: 1 } });
  assert.equal(passportRank(24).next?.needed, 1);
  assert.equal(passportRank(countAvailable(buildStamps([], {}))).next, null);
});

test('elke stempel legt kort uit hoe je hem verdient, ook als je hem al hebt', () => {
  const friends = buildStamps([], {}, {}, 11).find(({ id }) => id === 'vrienden');
  assert.equal(friends?.goalFor(1), 'Voeg 1 vriend toe op FilmMatch');
  assert.equal(friends?.goalFor(10), 'Voeg 10 vrienden toe op FilmMatch');
});
