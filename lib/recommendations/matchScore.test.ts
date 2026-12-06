import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateMatchScore, explainMatch, getMatchColorBand, type MatchPreferences, type MovieTasteSignals } from './matchScore.ts';

const movie = (id: number, extra: Partial<MovieTasteSignals> = {}): MovieTasteSignals => ({ id, title: `Film ${id}`, genres: [], ...extra });

const thriller = movie(1, { title: 'Prisoners', genres: ['Thriller', 'Misdaad'], director: 'Denis Villeneuve', cast: ['Hugh Jackman', 'Jake Gyllenhaal'] });
const romcom = movie(2, { title: 'Notting Hill', genres: ['Romantiek', 'Komedie'], director: 'Roger Michell', cast: ['Julia Roberts'] });

const likesThrillers: MatchPreferences = {
  favoriteMovies: [thriller],
  ratedMovies: [{ ...romcom, rating: 3 }],
};

describe('getMatchColorBand', () => {
  test('grenzen op 75 en 50', () => {
    assert.equal(getMatchColorBand(75), 'strong');
    assert.equal(getMatchColorBand(74), 'medium');
    assert.equal(getMatchColorBand(50), 'medium');
    assert.equal(getMatchColorBand(49), 'low');
  });
});

describe('calculateMatchScore', () => {
  test('zonder voorkeuren is een film zonder cijfer neutraal (50)', () => {
    assert.equal(calculateMatchScore(movie(10, { genres: ['Drama'] }), null), 50);
  });

  test('blijft altijd tussen 1 en 99', () => {
    const perfect: MatchPreferences = {
      favoriteMovies: Array.from({ length: 20 }, (_, i) => movie(100 + i, { genres: ['Thriller'], director: 'X', cast: ['Y'] })),
      ratedMovies: [],
      favoriteDirectors: ['X'],
      favoriteCast: ['Y'],
      recommendedBy: new Map([[10, Array.from({ length: 20 }, (_, i) => 100 + i)]]),
    };
    const best = calculateMatchScore(movie(10, { genres: ['Thriller'], director: 'X', cast: ['Y'], rating: 9.5, rating_source: 'IMDb' }), perfect);
    assert.ok(best <= 99 && best > 85, `score ${best}`);
    const hated: MatchPreferences = { favoriteMovies: [], ratedMovies: [{ ...movie(10, { genres: ['Horror'] }), rating: 1 }], dislikedGenres: ['Horror'] };
    const worst = calculateMatchScore(movie(10, { genres: ['Horror'], rating: 2, rating_source: 'IMDb' }), hated);
    assert.ok(worst >= 1 && worst <= 20, `score ${worst}`);
  });

  test('een film die lijkt op een favoriet scoort hoger dan een film die lijkt op een afgekraakte film', () => {
    const similarToFavorite = movie(10, { genres: ['Thriller'], director: 'Denis Villeneuve' });
    const similarToDisliked = movie(11, { genres: ['Romantiek', 'Komedie'] });
    assert.ok(calculateMatchScore(similarToFavorite, likesThrillers) > 50);
    assert.ok(calculateMatchScore(similarToDisliked, likesThrillers) < 50);
  });

  test('zonder aanbeveling van een favoriet blijft de score onder 90', () => {
    const prefs: MatchPreferences = { favoriteMovies: Array.from({ length: 10 }, (_, i) => movie(100 + i, { genres: ['Thriller'] })), ratedMovies: [] };
    assert.ok(calculateMatchScore(movie(10, { genres: ['Thriller'], rating: 9.5, rating_source: 'IMDb' }), prefs) <= 90);
  });

  test('aanbevolen door een favoriet verhoogt de score', () => {
    const candidate = movie(10, { genres: ['Drama'] });
    const without = calculateMatchScore(candidate, likesThrillers);
    const withSeed = calculateMatchScore(candidate, { ...likesThrillers, recommendedBy: new Map([[10, [thriller.id]]]) });
    assert.ok(withSeed > without);
  });

  test('een overgeslagen genre kost punten, maar maximaal 25', () => {
    const candidate = movie(10, { genres: ['Horror', 'Thriller', 'Misdaad'] });
    const base = calculateMatchScore(candidate, { favoriteMovies: [], ratedMovies: [] });
    const oneGenre = calculateMatchScore(candidate, { favoriteMovies: [], ratedMovies: [], dislikedGenres: ['horror'] });
    const allGenres = calculateMatchScore(candidate, { favoriteMovies: [], ratedMovies: [], dislikedGenres: ['Horror', 'Thriller', 'Misdaad'] });
    assert.equal(base - oneGenre, 15);
    assert.equal(base - allGenres, 25);
  });

  test('een zelf afgewezen film scoort hooguit 20', () => {
    const prefs: MatchPreferences = { favoriteMovies: [], ratedMovies: [{ ...thriller, rating: 2 }] };
    assert.ok(calculateMatchScore({ ...thriller, rating: 9, rating_source: 'IMDb' }, prefs) <= 20);
  });

  test('een film alleen op de watchlist krikt zijn eigen score niet op', () => {
    const candidate = movie(10, { genres: ['Western'] });
    const onWatchlist = calculateMatchScore(candidate, { favoriteMovies: [], ratedMovies: [], watchlistMovies: [candidate] });
    assert.equal(onWatchlist, calculateMatchScore(candidate, { favoriteMovies: [], ratedMovies: [] }));
  });

  test('IMDb-cijfer met weinig stemmen telt minder dan met veel stemmen', () => {
    const few = calculateMatchScore(movie(10, { rating: 9, rating_source: 'IMDb', imdb_votes: 50 }), null);
    const many = calculateMatchScore(movie(10, { rating: 9, rating_source: 'IMDb', imdb_votes: 500_000 }), null);
    assert.ok(many > few);
    assert.ok(few >= 50);
  });

  test('een TMDb-cijfer telt niet als kwaliteitssignaal', () => {
    assert.equal(calculateMatchScore(movie(10, { rating: 9, rating_source: 'TMDb' }), null), 50);
  });

  test('genrenamen met andere spelling tellen als hetzelfde genre', () => {
    const prefs: MatchPreferences = { favoriteMovies: [], ratedMovies: [], dislikedGenres: ['Science Fiction'] };
    assert.ok(calculateMatchScore(movie(10, { genres: ['Sciencefiction'] }), prefs) < 50);
  });
});

describe('explainMatch', () => {
  test('geen voorkeuren: geen uitleg', () => {
    assert.equal(explainMatch(thriller, null), null);
  });

  test('afgewezen film krijgt de negatieve uitleg', () => {
    assert.equal(explainMatch(romcom, likesThrillers), 'Je gaf eerder aan dat deze film niet bij je past');
  });

  test('overgeslagen genre wordt genoemd', () => {
    assert.equal(
      explainMatch(movie(10, { genres: ['Horror'] }), { favoriteMovies: [], ratedMovies: [], dislikedGenres: ['horror'] }),
      'Bevat horror, een genre dat je liever niet ziet',
    );
  });

  test('nieuw deel in een reeks met het eigen cijfer', () => {
    const prefs: MatchPreferences = { favoriteMovies: [], ratedMovies: [{ ...movie(5, { title: 'Dune' }), rating: 8.5 }] };
    assert.equal(explainMatch(movie(6, { collection_movie_ids: [5] }), prefs), 'Nieuw deel in de reeks van Dune, die je een 8,5 gaf');
  });

  test('aanbevolen door een hoog beoordeelde film', () => {
    const prefs: MatchPreferences = { favoriteMovies: [], ratedMovies: [{ ...thriller, rating: 9 }], recommendedBy: new Map([[10, [1]]]) };
    assert.equal(explainMatch(movie(10), prefs), 'Omdat je Prisoners een 9 gaf');
  });

  test('meerdere aanbevelers worden opgesomd', () => {
    const prefs: MatchPreferences = {
      favoriteMovies: [thriller, movie(3, { title: 'Zodiac' })],
      ratedMovies: [],
      recommendedBy: new Map([[10, [1, 3]]]),
    };
    assert.match(explainMatch(movie(10), prefs) ?? '', /^Omdat je (Prisoners en Zodiac|Zodiac en Prisoners) leuk vond$/);
  });

  test('regisseur van een film die je leuk vond', () => {
    assert.equal(explainMatch(movie(10, { director: 'Denis Villeneuve' }), likesThrillers), 'Van Denis Villeneuve, de regisseur van Prisoners');
  });

  test('favoriete acteur', () => {
    assert.equal(
      explainMatch(movie(10, { cast: ['Iemand', 'Florence Pugh'] }), { favoriteMovies: [], ratedMovies: [], favoriteCast: ['florence pugh'] }),
      'Met Florence Pugh, een van je favoriete acteurs',
    );
  });

  test('watchlistfilms worden niet als reden genoemd', () => {
    const prefs: MatchPreferences = { favoriteMovies: [], ratedMovies: [], watchlistMovies: [thriller] };
    assert.equal(explainMatch(movie(10, { director: 'Denis Villeneuve' }), prefs), null);
  });
});
