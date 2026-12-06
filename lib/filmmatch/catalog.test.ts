import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Movie } from '../../components/types';
import {
  buildWatchedStats, calculateAge, chooseRecommendationSeedIds, computePreferredGenres, curateCinemaMovies,
  filterLibraryMovies, mapMovieResults, matchesDiscoveryFilters, pickMovieForTonight, platformsWithProviderLogos,
  FIVE_PLATFORMS, type LibraryFilterOptions,
} from './catalog.ts';

const film = (id: number, extra: Partial<Movie> = {}): Movie => ({
  id, title: `Film ${id}`, overview: '', poster_path: '', backdrop_path: '', release_date: '2020-01-01', genres: [], providers: [], ...extra,
} as Movie);
const netflix = { provider_id: 8, provider_name: 'Netflix', logo_path: '/n.png' };

describe('calculateAge', () => {
  const today = new Date('2026-06-15T12:00:00');
  test('jarig geweest of nog niet', () => {
    assert.equal(calculateAge('1990-06-15', today), 36);
    assert.equal(calculateAge('1990-06-16', today), 35);
  });
  test('leeg of ongeldig', () => {
    assert.equal(calculateAge(null, today), null);
    assert.equal(calculateAge('onzin', today), null);
  });
});

describe('mapMovieResults', () => {
  test('vult ontbrekende velden en neemt een IMDb-cijfer over', () => {
    const [movie] = mapMovieResults([{ id: 1, title: '', imdb_rating: 7.8, runtime_minutes: 95 }]);
    assert.equal(movie.title, 'Onbekende titel');
    assert.equal(movie.rating, '7.8');
    assert.equal(movie.rating_source, 'IMDb');
    assert.equal(movie.runtime, '95m');
    assert.deepEqual(movie.genres, []);
    assert.deepEqual(movie.providers, []);
  });
  test('een cijfer van 0 telt niet als IMDb-cijfer', () => {
    const [movie] = mapMovieResults([{ id: 1, title: 'X', imdbRating: 0 }]);
    assert.equal(movie.rating_source, undefined);
  });
});

describe('matchesDiscoveryFilters', () => {
  const movie = film(1, { providers: [netflix], rating: '7.5', rating_source: 'IMDb', release_date: '2010-05-01', runtime_minutes: 120 });
  test('dienst, IMDb, jaar en speelduur', () => {
    assert.equal(matchesDiscoveryFilters(movie, ['Netflix'], 7, 2015, 130), true);
    assert.equal(matchesDiscoveryFilters(movie, ['Videoland'], 0, null, null), false);
    assert.equal(matchesDiscoveryFilters(movie, ['Netflix'], 8, null, null), false);
    assert.equal(matchesDiscoveryFilters(movie, ['Netflix'], 0, 2005, null), false);
    assert.equal(matchesDiscoveryFilters(movie, ['Netflix'], 0, null, 90), false);
  });
  test('in de bioscoop telt de dienst niet', () => {
    assert.equal(matchesDiscoveryFilters(movie, ['Videoland'], 0, null, null, true), true);
  });
});

describe('curateCinemaMovies', () => {
  const today = new Date('2026-12-06T12:00:00Z');
  test('nu: geen oude heruitbrengingen, populairste eerst', () => {
    const result = curateCinemaMovies([
      film(1, { release_date: '2026-11-01', popularity: 10 }),
      film(2, { release_date: '1994-01-01', popularity: 99 }),
      film(3, { release_date: '2025-12-01', popularity: 50 }),
    ], 'now', today);
    assert.deepEqual(result.map((m) => m.id), [3, 1]);
  });
  test('binnenkort: niet verder dan 120 dagen vooruit, Nederlandse datum gaat voor', () => {
    const result = curateCinemaMovies([
      film(1, { release_date: '2027-01-10' }),
      film(2, { release_date: '2027-01-10', nl_release_date: '2027-09-01' }),
      film(3, { release_date: '2028-01-01' }),
    ], 'upcoming', today);
    assert.deepEqual(result.map((m) => m.id), [1]);
  });
});

describe('chooseRecommendationSeedIds', () => {
  test('hoge cijfers eerst, favorieten met een laag cijfer niet', () => {
    const ids = chooseRecommendationSeedIds(
      [{ movie_id: 1, rating: 9 }, { movie_id: 2, rating: 5 }, { movie_id: 3, rating: 10 }],
      [2, 4],
      new Map(),
    );
    assert.deepEqual(ids.split(',').map(Number).sort(), [1, 3, 4]);
    assert.equal(chooseRecommendationSeedIds([], [], new Map()), '');
  });
});

describe('computePreferredGenres', () => {
  test('geeft de twee sterkste genres', () => {
    const genres = computePreferredGenres(
      [{ id: 1, genres: ['Thriller'] }, { id: 2, genres: ['Thriller', 'Drama'] }],
      [{ id: 3, genres: ['Komedie'], rating: 3 }, { id: 4, genres: ['Drama'], rating: 10 }],
      [],
    );
    assert.deepEqual(genres, ['Thriller', 'Drama']);
  });
});

describe('buildWatchedStats', () => {
  test('aantal, gemiddeld cijfer en vaakst gekeken genre', () => {
    const watched = [film(1, { genres: ['Drama'] }), film(2, { genres: ['Drama', 'Oorlog'] })];
    assert.equal(buildWatchedStats(watched, { 1: 8, 2: 7 }), '2 films · gemiddeld cijfer 7,5 · vaakst gekeken: drama');
    assert.equal(buildWatchedStats([film(1)], {}), '1 film');
  });
});

describe('platformsWithProviderLogos', () => {
  test('neemt het logo van de filmkaarten over, ook onder een ander regionaal nummer', () => {
    const platforms = platformsWithProviderLogos(FIVE_PLATFORMS, [film(1, { providers: [{ provider_id: 9, provider_name: 'Amazon', logo_path: '/prime.png' }] })]);
    assert.equal(platforms.find((p) => p.name === 'Prime Video')?.logo_path, '/prime.png');
    assert.equal(platforms.find((p) => p.name === 'Netflix')?.logo_path, FIVE_PLATFORMS[0].logo_path);
  });
});

describe('filterLibraryMovies', () => {
  const base: LibraryFilterOptions = {
    movies: [], library: { watchlist: [], watched: [] }, libraryView: 'discover', librarySort: 'default', cinemaMode: 'now',
    searchQuery: '', hasSelectedPerson: false, selectedPlatforms: ['Netflix'], minimumImdbRating: 0,
    releaseYearBefore: null, maxRuntimeMinutes: null, ratingsByMovieId: {}, matchPreferences: { favoriteMovies: [], ratedMovies: [] },
  };

  test('Aanbevolen: alleen op je diensten en nog niet gezien', () => {
    const movies = [film(1, { providers: [netflix] }), film(2), film(3, { providers: [netflix] })];
    const result = filterLibraryMovies({ ...base, movies, library: { watchlist: [], watched: [film(3)] } });
    assert.deepEqual(result.map((m) => m.id), [1]);
  });

  test('zoeken toont ook films buiten je diensten', () => {
    const result = filterLibraryMovies({ ...base, movies: [film(1), film(2)], searchQuery: 'film' });
    assert.equal(result.length, 2);
  });

  test('Gezien: sorteren op je eigen cijfer', () => {
    const watched = [film(1), film(2), film(3)];
    const result = filterLibraryMovies({ ...base, libraryView: 'watched', librarySort: 'rating', library: { watchlist: [], watched }, ratingsByMovieId: { 1: 5, 2: 9, 3: 7 } });
    assert.deepEqual(result.map((m) => m.id), [2, 3, 1]);
  });

  test('bioscoop binnenkort: eerstvolgende première eerst', () => {
    const movies = [film(1, { release_date: '2027-03-01' }), film(2, { release_date: '2027-01-01' })];
    const result = filterLibraryMovies({ ...base, libraryView: 'cinema', cinemaMode: 'upcoming', movies });
    assert.deepEqual(result.map((m) => m.id), [2, 1]);
  });

  test('past de lijst van de pagina zelf niet aan', () => {
    const movies = [film(1, { providers: [netflix], rating: '6', rating_source: 'IMDb' }), film(2, { providers: [netflix], rating: '8', rating_source: 'IMDb' })];
    filterLibraryMovies({ ...base, movies, librarySort: 'rating' });
    assert.deepEqual(movies.map((m) => m.id), [1, 2]);
  });
});

describe('pickMovieForTonight', () => {
  const prefs = { favoriteMovies: [], ratedMovies: [] };
  test('liefst een film op je eigen diensten, nooit een geziene film', () => {
    const watchlist = [film(1, { providers: [netflix] }), film(2), film(3, { providers: [netflix] })];
    const choice = pickMovieForTonight(watchlist, [film(3)], ['Netflix'], prefs, null, () => 0);
    assert.equal(choice?.id, 1);
  });
  test('lege watchlist geeft niets', () => {
    assert.equal(pickMovieForTonight([], [], [], prefs, null), null);
  });
});
