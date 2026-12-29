// Hoe bekend een film is, afgelezen aan het aantal IMDb-stemmen. Bepaalt welke films er in de
// rijen op Aanbevolen staan en in welke volgorde; het matchpercentage zelf verandert er niet door.

interface PopularityFilm { imdb_votes?: number | null; original_language?: string | null }

// Vanaf zoveel stemmen is een film bekend genoeg en zakt hij niet meer.
const WELL_KNOWN_VOTES = 50_000;
// Nederlandse films krijgen op IMDb altijd veel minder stemmen, dus daar ligt de lat lager.
const WELL_KNOWN_VOTES_DUTCH = 5_000;
const MAX_PENALTY = 30;

// 0 (nauwelijks stemmen) tot 1 (bekend). Is het aantal onbekend, dan krijgt de film het voordeel van de twijfel.
function familiarity({ imdb_votes: votes, original_language: language }: PopularityFilm): number {
  if (typeof votes !== 'number') return 1;
  return Math.min(1, Math.max(0, votes) / (language === 'nl' ? WELL_KNOWN_VOTES_DUTCH : WELL_KNOWN_VOTES));
}

// Zoveel matchpunten zakt een film in de volgorde.
export const obscurityPenalty = (movie: PopularityFilm) => MAX_PENALTY * (1 - familiarity(movie));

// Minder dan de helft van de stemmen die een bekende film heeft: die laten we weg uit de rijen.
export const isLittleKnown = (movie: PopularityFilm) => familiarity(movie) < 0.5;
