import type { Movie } from '../../components/types';

// Filmprofiel: een speels "filmtype" en je smaak-DNA, berekend uit wat je gezien en beoordeeld hebt.

export interface GenreCredits { genres?: readonly string[]; director?: string | null }

export interface GenreScore { name: string; score: number; films: number }

export interface FilmProfile {
  genres: GenreScore[];
  decade: number | null;
  director: string | null;
  type: { name: string; emoji: string; description: string } | null;
}

const MIN_FILMS = 3;

const normalize = (value: string) => value.trim().normalize('NFC').toLowerCase();

// Per genre een filmtype. Namen zoals TMDB ze in het Nederlands geeft, plus een paar varianten.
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

function decadeLabel(decade: number): string {
  return decade >= 2000 ? `de jaren ${decade}` : `de jaren '${String(decade).slice(2)}`;
}

function joinNames(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}` : names[0] ?? '';
}

export function buildFilmProfile(
  watched: readonly Movie[],
  ratingsByMovieId: Readonly<Record<number, number>>,
  credits: Readonly<Record<number, GenreCredits>> = {},
): FilmProfile {
  const films = [...new Map(watched.map((movie) => [movie.id, movie])).values()];
  const genres = new Map<string, GenreScore>();
  const decades = new Map<number, number>();
  const directors = new Map<string, { name: string; count: number }>();

  for (const film of films) {
    const rating = ratingsByMovieId[film.id];
    // Een hoog cijfer telt zwaarder, een laag cijfer bijna niet.
    const weight = typeof rating === 'number' ? Math.max(0.1, (rating - 3) / 4) : 1;
    const filmGenres = credits[film.id]?.genres?.length ? credits[film.id].genres! : film.genres ?? [];
    for (const genre of new Map(filmGenres.filter((name) => name.trim()).map((name) => [normalize(name), name.trim()])).entries()) {
      const [key, name] = genre;
      const entry = genres.get(key) ?? { name, score: 0, films: 0 };
      entry.score += weight;
      entry.films += 1;
      genres.set(key, entry);
    }
    const year = Number(film.release_date?.slice(0, 4));
    if (year > 1900) {
      const decade = Math.floor(year / 10) * 10;
      decades.set(decade, (decades.get(decade) ?? 0) + weight);
    }
    const director = (credits[film.id]?.director || film.director || '').trim();
    if (director) {
      const entry = directors.get(normalize(director)) ?? { name: director, count: 0 };
      entry.count += 1;
      directors.set(normalize(director), entry);
    }
  }

  const topGenres = [...genres.values()].sort((a, b) => b.score - a.score || b.films - a.films || a.name.localeCompare(b.name, 'nl')).slice(0, 5);
  const decade = [...decades.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null;
  const topDirector = [...directors.values()].filter(({ count }) => count >= 2).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'nl'))[0]?.name ?? null;

  let type: FilmProfile['type'] = null;
  if (films.length >= MIN_FILMS && topGenres.length) {
    const base = FILM_TYPES[normalize(topGenres[0].name)] ?? { name: 'De Alleskijker', emoji: '🎬' };
    const parts = [`Je kijkt het liefst ${joinNames(topGenres.slice(0, 2).map(({ name }) => name.toLowerCase()))}`];
    if (decade) parts[0] += `, vooral uit ${decadeLabel(decade)}`;
    const sentences = [`${parts[0]}.`];
    if (topDirector) sentences.push(`${topDirector} is jouw regisseur.`);
    type = { ...base, description: sentences.join(' ') };
  }

  return { genres: topGenres, decade, director: topDirector, type };
}

export { decadeLabel };
