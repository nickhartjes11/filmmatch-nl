import type { Movie } from '../../components/types';

// Filmprofiel: wat jou anders maakt dan andere kijkers, berekend uit wat je gezien en beoordeeld hebt.

export interface GenreCredits { genres?: readonly string[]; director?: string | null }

export interface FilmDifference { movie: Movie; own: number; imdb: number; difference: number }
export interface GenreAverage { name: string; average: number; films: number }
export interface GenreLift { name: string; lift: number; films: number }

export interface FilmProfile {
  // Jij vs. IMDb: gemiddeld verschil (jouw cijfer min IMDb), over zoveel films.
  versusImdb: { difference: number; films: number } | null;
  guiltyPleasure: FilmDifference | null;
  overrated: FilmDifference | null;
  highestGenre: GenreAverage | null;
  lowestGenre: GenreAverage | null;
  // Genre dat je opvallend vaker kijkt dan de gemiddelde kijker.
  standout: GenreLift | null;
  // Alleen als het opvalt (ouder dan de jaren 2010).
  decade: number | null;
  director: string | null;
  type: { name: string; emoji: string; description: string } | null;
}

const MIN_FILMS = 3;
const MIN_IMDB_FILMS = 5;
const MIN_DIFFERENCE = 1;
const MIN_LIFT = 1.3;

const normalize = (value: string) => value.trim().normalize('NFC').toLowerCase();

// Ongeveer welk deel van alle films dit genre heeft (TMDB). Zo valt drama, dat overal in zit, niet op.
const GENRE_SHARE: Record<string, number> = {
  drama: 0.45, komedie: 0.3, thriller: 0.25, actie: 0.25, avontuur: 0.18, misdaad: 0.18, romantiek: 0.15,
  sciencefiction: 0.12, 'science fiction': 0.12, horror: 0.12, fantasy: 0.1, fantasie: 0.1, familie: 0.1,
  mysterie: 0.1, animatie: 0.08, historisch: 0.05, geschiedenis: 0.05, documentaire: 0.05, oorlog: 0.04,
  muziek: 0.04, western: 0.02,
};

// Per genre een filmtype.
const FILM_TYPES: Record<string, { name: string; emoji: string }> = {
  thriller: { name: 'De Spanningszoeker', emoji: '🔪' },
  misdaad: { name: 'De Speurneus', emoji: '🕵️' },
  mysterie: { name: 'De Puzzelaar', emoji: '🔍' },
  horror: { name: 'De Durfal', emoji: '👻' },
  komedie: { name: 'De Lachebek', emoji: '😂' },
  drama: { name: 'De Gevoelsmens', emoji: '🎭' },
  romantiek: { name: 'De Romanticus', emoji: '💕' },
  sciencefiction: { name: 'De Toekomstdromer', emoji: '🚀' },
  'science fiction': { name: 'De Toekomstdromer', emoji: '🚀' },
  fantasy: { name: 'De Wereldreiziger', emoji: '🧙' },
  fantasie: { name: 'De Wereldreiziger', emoji: '🧙' },
  animatie: { name: 'Het Grote Kind', emoji: '🎨' },
  actie: { name: 'De Adrenalinejager', emoji: '💥' },
  avontuur: { name: 'De Avonturier', emoji: '🗺️' },
  documentaire: { name: 'De Weetgierige', emoji: '🎥' },
  familie: { name: 'De Bankhanger', emoji: '🛋️' },
  historisch: { name: 'De Tijdreiziger', emoji: '🏛️' },
  geschiedenis: { name: 'De Tijdreiziger', emoji: '🏛️' },
  oorlog: { name: 'De Strateeg', emoji: '🪖' },
  muziek: { name: 'De Muziekliefhebber', emoji: '🎵' },
  western: { name: 'De Cowboy', emoji: '🤠' },
};

export function decadeLabel(decade: number): string {
  return decade >= 2000 ? `de jaren ${decade}` : `de jaren '${String(decade).slice(2)}`;
}

export function formatScore(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1).replace('.', ',');
}

function imdbScore(movie: Movie): number | null {
  if (movie.rating_source !== 'IMDb' || !movie.rating) return null;
  const value = Number(String(movie.rating).replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function buildFilmProfile(
  watched: readonly Movie[],
  ratingsByMovieId: Readonly<Record<number, number>>,
  credits: Readonly<Record<number, GenreCredits>> = {},
): FilmProfile {
  const films = [...new Map(watched.map((movie) => [movie.id, movie])).values()];
  const genreFilms = new Map<string, { name: string; films: number; total: number; rated: number }>();
  const decades = new Map<number, number>();
  const directors = new Map<string, { name: string; count: number }>();
  const differences: FilmDifference[] = [];

  for (const film of films) {
    const own = ratingsByMovieId[film.id];
    const hasOwn = typeof own === 'number' && Number.isFinite(own);
    const filmGenres = credits[film.id]?.genres?.length ? credits[film.id].genres! : film.genres ?? [];
    for (const [key, name] of new Map(filmGenres.filter((genre) => genre.trim()).map((genre) => [normalize(genre), genre.trim()]))) {
      const entry = genreFilms.get(key) ?? { name, films: 0, total: 0, rated: 0 };
      entry.films += 1;
      if (hasOwn) { entry.total += own; entry.rated += 1; }
      genreFilms.set(key, entry);
    }
    const year = Number(film.release_date?.slice(0, 4));
    if (year > 1900) {
      const decade = Math.floor(year / 10) * 10;
      decades.set(decade, (decades.get(decade) ?? 0) + 1);
    }
    const director = (credits[film.id]?.director || film.director || '').trim();
    if (director) {
      const entry = directors.get(normalize(director)) ?? { name: director, count: 0 };
      entry.count += 1;
      directors.set(normalize(director), entry);
    }
    const imdb = imdbScore(film);
    if (hasOwn && imdb !== null) differences.push({ movie: film, own, imdb, difference: own - imdb });
  }

  // Jij vs. IMDb.
  const versusImdb = differences.length >= MIN_IMDB_FILMS
    ? { difference: differences.reduce((sum, item) => sum + item.difference, 0) / differences.length, films: differences.length }
    : null;
  const byDifference = [...differences].sort((a, b) => b.difference - a.difference || b.own - a.own);
  const guiltyPleasure = byDifference[0] && byDifference[0].difference >= MIN_DIFFERENCE ? byDifference[0] : null;
  const lowest = byDifference[byDifference.length - 1];
  const overrated = lowest && lowest.difference <= -MIN_DIFFERENCE && lowest !== guiltyPleasure ? lowest : null;

  // Hoogst en laagst beoordeelde genre (minstens 3 beoordeelde films).
  const averages: GenreAverage[] = [...genreFilms.values()]
    .filter((entry) => entry.rated >= MIN_FILMS)
    .map((entry) => ({ name: entry.name, average: entry.total / entry.rated, films: entry.rated }))
    .sort((a, b) => b.average - a.average || b.films - a.films || a.name.localeCompare(b.name, 'nl'));
  const highestGenre = averages[0] ?? null;
  const lastGenre = averages[averages.length - 1];
  const lowestGenre = lastGenre && highestGenre && lastGenre !== highestGenre && highestGenre.average - lastGenre.average >= 0.5 ? lastGenre : null;

  // Opvallend genre: hoeveel vaker dan de gemiddelde kijker.
  const lifts: GenreLift[] = films.length >= MIN_FILMS ? [...genreFilms.entries()]
    .filter(([key, entry]) => entry.films >= MIN_FILMS && GENRE_SHARE[key])
    .map(([key, entry]) => ({ name: entry.name, lift: entry.films / films.length / GENRE_SHARE[key], films: entry.films }))
    .sort((a, b) => b.lift - a.lift || b.films - a.films) : [];
  const standout = lifts[0] && lifts[0].lift >= MIN_LIFT ? lifts[0] : null;

  const topDecade = [...decades.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null;
  const decade = topDecade !== null && topDecade < 2010 && films.length >= MIN_FILMS ? topDecade : null;
  const director = [...directors.values()].filter(({ count }) => count >= 2).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'nl'))[0]?.name ?? null;

  // Filmtype: eerst je opvallendste genre, anders je best beoordeelde genre.
  let type: FilmProfile['type'] = null;
  const typeGenre = standout?.name ?? highestGenre?.name;
  if (films.length >= MIN_FILMS && typeGenre) {
    const base = FILM_TYPES[normalize(typeGenre)] ?? { name: 'De Alleskijker', emoji: '🎬' };
    const sentences = standout
      ? [`Je kijkt ${formatLift(standout.lift)} zoveel ${standout.name.toLowerCase()} als de gemiddelde kijker.`]
      : [`${typeGenre} geef je de hoogste cijfers.`];
    if (decade) sentences.push(`Je hart ligt bij ${decadeLabel(decade)}.`);
    if (director) sentences.push(`${director} is jouw regisseur.`);
    type = { ...base, description: sentences.join(' ') };
  }

  return { versusImdb, guiltyPleasure, overrated, highestGenre, lowestGenre, standout, decade, director, type };
}

export function formatLift(lift: number): string {
  return lift >= 1.95 ? `${Math.round(lift)}×` : `${formatScore(lift)}×`;
}
