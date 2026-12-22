// FilmMatch tipt alleen speelfilms: geen documentaires en geen concerten.
const DOCUMENTARY = new Set(['Documentaire', 'Documentary']);
const MUSIC = new Set(['Muziek', 'Music']);

// Een concert heeft bij TMDB alleen het genre Muziek. Speelfilms over muziek (Whiplash, Coco, Bohemian Rhapsody)
// hebben er altijd een ander genre bij, zoals Drama, en blijven dus staan. Zijn de genres onbekend, dan ook.
export function isFeatureFilm(movie: { genres?: readonly string[] | null }): boolean {
  const genres = movie.genres ?? [];
  if (genres.some((genre) => DOCUMENTARY.has(genre))) return false;
  return !genres.length || genres.some((genre) => !MUSIC.has(genre));
}
