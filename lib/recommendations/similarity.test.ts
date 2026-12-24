import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { MovieTasteSignals } from './matchScore.ts';
import { rankBySimilarity } from './similarity.ts';

const movie = (id: number, title: string, genres: string[], extra: Partial<MovieTasteSignals> = {}): MovieTasteSignals =>
  ({ id, title, genres, rating: 7, ...extra });
const titles = (source: MovieTasteSignals, movies: MovieTasteSignals[]) => rankBySimilarity(source, movies).map((item) => item.title);

describe('rankBySimilarity', () => {
  const interstellar = movie(1, 'Interstellar', ['Avontuur', 'Drama', 'Sciencefiction'], { director: 'Christopher Nolan' });

  it('zet een film met dezelfde sfeer boven een actiefilm met een hoger cijfer', () => {
    assert.deepEqual(titles(interstellar, [
      movie(2, 'Avengers: Endgame', ['Avontuur', 'Sciencefiction', 'Actie'], { rating: 8.4 }),
      movie(3, 'Ad Astra', ['Sciencefiction', 'Drama'], { rating: 6.5 }),
    ]), ['Ad Astra', 'Avengers: Endgame']);
  });

  it('zet het vervolg bovenaan, ook met een cijfer in de titel', () => {
    const homeAlone = movie(1, 'Home Alone', ['Komedie', 'Familie']);
    assert.equal(titles(homeAlone, [
      movie(2, 'Elf', ['Komedie', 'Familie']),
      movie(3, 'Jingle All the Way', ['Komedie', 'Familie']),
      movie(4, 'Home Alone 2: Lost in New York', ['Komedie', 'Familie', 'Avontuur']),
    ])[0], 'Home Alone 2: Lost in New York');
  });

  it('zet een film zonder cijfer onder een vergelijkbare film met een goed cijfer', () => {
    const homeAlone = movie(1, 'Home Alone', ['Komedie', 'Familie']);
    assert.deepEqual(titles(homeAlone, [
      movie(2, 'Onbekend', ['Komedie', 'Familie'], { rating: null }),
      movie(3, 'Elf', ['Komedie', 'Familie'], { rating: '7.1' }),
    ]), ['Elf', 'Onbekend']);
  });

  it('ziet Fantasy en Fantasie als hetzelfde genre', () => {
    const source = movie(1, 'Bron', ['Fantasy', 'Avontuur']);
    assert.equal(titles(source, [movie(2, 'Drama', ['Drama', 'Avontuur']), movie(3, 'Sprookje', ['Fantasie', 'Avontuur'])])[0], 'Sprookje');
  });

  it('houdt de volgorde van TMDB aan als we niets over de bronfilm weten', () => {
    assert.deepEqual(titles(movie(1, 'Bron', []), [movie(2, 'A', ['Actie']), movie(3, 'B', ['Drama']), movie(4, 'C', ['Horror'])]), ['A', 'B', 'C']);
  });
});
