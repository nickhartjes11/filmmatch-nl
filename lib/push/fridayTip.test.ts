import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Movie } from '../../components/types.ts';
import { buildTipTaste, fridayTipMessage, MIN_TIP_MATCH, pickFridayTip, type TipLists, type TipProfile } from './fridayTip.ts';

const film = (id: number, services: string[], extra: Partial<Movie> = {}): Movie => ({
  id, title: `Film ${id}`, overview: '', poster_path: '/p.jpg', backdrop_path: '', release_date: '2020-01-01',
  genres: ['Drama'], providers: services.map((name, index) => ({ provider_id: index, provider_name: name, logo_path: '' })),
  rating: '8.5', rating_source: 'IMDb', imdb_votes: 500_000, ...extra,
} as Movie);

const profile: TipProfile = {
  id: 'a', streaming_services: ['Netflix'], favorite_movie_ids: [900], disliked_movie_ids: [], disliked_genres: [],
  favorite_directors: [], favorite_cast: [], taste_movie_metadata: { 900: { id: 900, title: 'Favoriet', genres: ['Drama'] } },
  release_year_before: null, max_runtime_minutes: null,
};
const empty: TipLists = { ratings: [], watchlist: [], watched: [] };

function pick(options: { lists?: Partial<TipLists>; now?: Movie[]; candidates?: Movie[]; tipped?: number[]; profile?: Partial<TipProfile> }) {
  const lists = { ...empty, ...options.lists };
  const person = { ...profile, ...options.profile };
  const films = new Map((options.now ?? []).map((movie) => [movie.id, movie]));
  const { preferences } = buildTipTaste(person, lists, films);
  return pickFridayTip({
    profile: person, lists, films, candidates: options.candidates ?? [], recentlyTipped: new Set(options.tipped ?? []),
    preferences: { ...preferences, recommendedBy: new Map((options.candidates ?? []).map((movie) => [movie.id, [900]])) },
  });
}

describe('pickFridayTip', () => {
  test('een film van je watchlist gaat voor een aanbeveling', () => {
    const tip = pick({ lists: { watchlist: [film(1, ['Netflix'])] }, now: [film(1, ['Netflix'])], candidates: [film(2, ['Netflix'])] });
    assert.equal(tip?.movie.id, 1);
    assert.equal(tip?.fromWatchlist, true);
  });

  test('de diensten van nu tellen, niet die van het moment van opslaan', () => {
    const lists = { watchlist: [film(1, ['Netflix'])] };
    assert.equal(pick({ lists, now: [film(1, ['Videoland'])] }), null);
    assert.equal(pick({ lists, now: [] }), null);
  });

  test('zonder passende watchlistfilm: de beste match op je eigen dienst', () => {
    const tip = pick({ candidates: [film(2, ['Disney+']), film(3, ['Netflix'], { genres: ['Western'], rating: '5.0' }), film(4, ['Netflix'])] });
    assert.equal(tip?.movie.id, 4);
    assert.equal(tip?.service, 'Netflix');
    assert.ok((tip?.match ?? 0) >= MIN_TIP_MATCH);
  });

  test('geen goede match betekent geen melding', () => {
    assert.equal(pick({ candidates: [film(3, ['Netflix'], { genres: ['Western'], rating: '4.0' })] }), null);
  });

  test('gezien, beoordeeld, afgewezen of kortgeleden getipt: overslaan', () => {
    const candidates = [film(4, ['Netflix'])];
    assert.equal(pick({ candidates, lists: { watched: [film(4, [])] } }), null);
    assert.equal(pick({ candidates, lists: { ratings: [{ movie_id: 4, rating: 9 }] } }), null);
    assert.equal(pick({ candidates, profile: { disliked_movie_ids: [4] } }), null);
    assert.equal(pick({ candidates, tipped: [4] }), null);
  });

  test('je eigen filter op speelduur telt mee', () => {
    const candidates = [film(4, ['Netflix'], { runtime_minutes: 180 })];
    assert.equal(pick({ candidates, profile: { max_runtime_minutes: 120 } }), null);
    assert.equal(pick({ candidates })?.movie.id, 4);
  });
});

test('de melding noemt het percentage alleen bij een goede match en opent de film', () => {
  const movie = film(7, ['Netflix']);
  const good = fridayTipMessage({ movie, service: 'Netflix', match: 86, fromWatchlist: false });
  assert.equal(good.title, '🍿 Voor vanavond: Film 7');
  assert.equal(good.body, 'Te zien op Netflix. 86% match.');
  assert.equal(good.url, '/?open=film&film=7');
  assert.equal(fridayTipMessage({ movie, service: 'Netflix', match: 60, fromWatchlist: true }).body, 'Van je watchlist, nu te zien op Netflix.');
});
