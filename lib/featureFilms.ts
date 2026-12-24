// FilmMatch tipt alleen speelfilms: geen documentaires, concerten of comedyspecials.
const DOCUMENTARY = new Set(['Documentaire', 'Documentary']);
const MUSIC = new Set(['Muziek', 'Music']);
// Genres die TMDB aan een stand-upshow geeft. Heeft een film er een ander genre bij, dan is het geen special.
const SPECIAL_GENRES = new Set(['Komedie', 'Comedy', 'Muziek', 'Music', 'TV Film', 'Televisiefilm', 'TV Movie']);
const SPECIAL_WORDS = /stand-?up[ -]?(comedy[ -]?)?(special|show)|comedy[ -]?special|one-man-show|cabaretvoorstelling/i;

interface FilmDetails {
  title?: string | null;
  overview?: string | null;
  genres?: readonly string[] | null;
  cast?: readonly string[] | null;
}

// Comedyspecials hebben bij TMDB gewoon het genre Komedie. Je herkent ze aan de naam van de komiek
// vooraan in de titel ("Bo Burnham: Inside") of aan de beschrijving.
function isComedySpecial({ title, overview, genres, cast }: FilmDetails): boolean {
  if (!genres?.length || !genres.every((genre) => SPECIAL_GENRES.has(genre))) return false;
  const name = (title ?? '').toLocaleLowerCase();
  if ((cast ?? []).some((actor) => actor.includes(' ') && name.startsWith(actor.toLocaleLowerCase()))) return true;
  return SPECIAL_WORDS.test(overview ?? '');
}

// Een concert heeft bij TMDB alleen het genre Muziek. Speelfilms over muziek (Whiplash, Coco, Bohemian Rhapsody)
// hebben er altijd een ander genre bij, zoals Drama, en blijven dus staan. Zijn de genres onbekend, dan ook.
export function isFeatureFilm(movie: FilmDetails): boolean {
  const genres = movie.genres ?? [];
  if (genres.some((genre) => DOCUMENTARY.has(genre))) return false;
  if (isComedySpecial(movie)) return false;
  return !genres.length || genres.some((genre) => !MUSIC.has(genre));
}
