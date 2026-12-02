export interface MovieTasteSignals {
  id: number;
  title?: string;
  genres: readonly string[];
  director?: string | null;
  cast?: readonly string[];
  rating?: string | number | null;
  rating_source?: 'IMDb' | 'TMDb' | null;
  imdb_votes?: number | null;
  // Andere films uit dezelfde reeks (bijvoorbeeld alle Dune-films).
  collection_movie_ids?: readonly number[];
}

export interface RatedMovieTasteSignals extends MovieTasteSignals {
  rating: number;
}

export interface MatchPreferences {
  favoriteMovies: readonly MovieTasteSignals[];
  ratedMovies: readonly RatedMovieTasteSignals[];
  dislikedMovies?: readonly MovieTasteSignals[];
  // Films op de watchlist: een licht positief signaal (je wilt ze graag zien, maar hebt ze nog niet beoordeeld).
  watchlistMovies?: readonly MovieTasteSignals[];
  // Only movies actually offered by onboarding; unseen answers are NOT preferences.
  offeredMovies?: readonly MovieTasteSignals[];
  dislikedGenres?: readonly string[];
  favoriteDirectors?: readonly string[];
  favoriteCast?: readonly string[];
  // Candidate movie id -> ids of movies the user liked that TMDB recommends it for.
  recommendedBy?: ReadonlyMap<number, readonly number[]>;
}

// Hoe zwaar elk smaakkenmerk meetelt binnen de "smaak"-score.
const CATEGORY_WEIGHTS = { genres: 0.5, director: 0.3, cast: 0.2 } as const;
// Hoe de eindscore is opgebouwd: smaak, aanbevolen-door-een-film-die-je-goed-vond, en kwaliteit.
const SCORE_WEIGHTS = { taste: 0.5, seed: 0.3, quality: 0.2 } as const;
// 50 is neutraal; deze factor bepaalt hoe ver scores uit elkaar liggen.
const SCORE_SPREAD = 60;
// IMDb-cijfer dat als "gemiddeld" geldt (populaire films zitten vaak rond de 7), en hoeveel punten
// erboven als "zeer goed" telt. Slecht beoordeelde films mogen twee keer zo hard zakken.
const IMDB_NEUTRAL = 7.0;
const IMDB_RANGE = 1.5;
// Bij zoveel IMDb-stemmen telt het cijfer voor de helft mee; bij weinig stemmen schuift het naar "gemiddeld".
const IMDB_VOTE_CONFIDENCE = 5000;
// Eén aanbevelende film die je een 10 gaf, telt voor zoveel "zekerheid" (0 tot 1).
const SEED_STRENGTH = 0.6;
// Een nieuw deel in een reeks die je goed vond, zegt nog meer dan een losse aanbeveling.
const COLLECTION_STRENGTH = 0.8;
// Boven deze score stijgt hij nog maar half zo snel, zodat 90+ echt bijzonder blijft.
const HIGH_SCORE_KNEE = 85;
const HIGH_SCORE_SLOPE = 0.5;
// Zonder aanbeveling van een film die je goed vond, blijft de score onder dit plafond.
const NO_SEED_CEILING = 90;
const EXPLICIT_PERSON_PREFERENCE_WEIGHT = 2.5;
// Een overgeslagen genre kost punten, maar nooit zoveel dat brede genres (zoals drama) bijna alles wegdrukken.
const DISLIKE_PENALTY_PER_GENRE = 15;
const DISLIKE_PENALTY_MAX = 25;
// Een film op je watchlist telt voor ongeveer een derde van een hartje.
const WATCHLIST_WEIGHT = 0.35;
const REJECTED_MOVIE_CEILING = 20;

export function getMatchColorBand(score: number): 'strong' | 'medium' | 'low' {
  return score >= 75 ? 'strong' : score >= 50 ? 'medium' : 'low';
}

// TMDB (Nederlands) en de onboarding gebruiken soms een andere naam voor hetzelfde genre.
const GENRE_ALIASES: Record<string, string> = { fantasie: 'fantasy', 'science fiction': 'sciencefiction' };
function normalize(value: string): string {
  const normalized = value.trim().toLocaleLowerCase();
  return GENRE_ALIASES[normalized] ?? normalized;
}
function clamp(value: number, min: number, max: number): number { return Math.max(min, Math.min(max, value)); }
function userRatingWeight(rating: number): number { return clamp((rating - 5.5) / 4.5, -1, 1); }

type Judgment = { movie: MovieTasteSignals; weight: number; watchlistOnly?: boolean };

// Hoe positief (+1) of negatief (-1) de gebruiker over elke beoordeelde film is.
function collectJudgments(
  favorites: readonly MovieTasteSignals[], ratings: readonly RatedMovieTasteSignals[], dislikes: readonly MovieTasteSignals[],
  watchlist: readonly MovieTasteSignals[] = []
): Map<number, Judgment> {
  const judgments = new Map<number, Judgment>();
  // Watchlist eerst: elk echt oordeel (hartje, kruisje of cijfer) over dezelfde film gaat voor.
  watchlist.forEach((movie) => judgments.set(movie.id, { movie, weight: WATCHLIST_WEIGHT, watchlistOnly: true }));
  // An onboarding dislike is deliberately weaker than a full 1/10 review.
  dislikes.forEach((movie) => judgments.set(movie.id, { movie, weight: -0.45 }));
  favorites.forEach((movie) => judgments.set(movie.id, { movie, weight: 1 }));
  // Later, explicit user ratings supersede the earlier onboarding response.
  ratings.forEach((movie) => {
    if (Number.isFinite(movie.rating)) judgments.set(movie.id, { movie, weight: userRatingWeight(movie.rating) });
  });
  return judgments;
}

function preferenceJudgments(preferences: MatchPreferences | null | undefined): Map<number, Judgment> {
  const list = <T,>(value: readonly T[] | undefined): readonly T[] => (Array.isArray(value) ? value : []);
  return collectJudgments(list(preferences?.favoriteMovies), list(preferences?.ratedMovies), list(preferences?.dislikedMovies), list(preferences?.watchlistMovies));
}

function createTraitWeights(
  judgments: Map<number, Judgment>, getTraits: (movie: MovieTasteSignals) => readonly string[]
): Map<string, number> {
  const weights = new Map<string, number>();
  judgments.forEach(({ movie, weight }) => {
    const traits = [...new Set(getTraits(movie).map(normalize).filter(Boolean))];
    // A movie contributes one vote per category, not one vote per genre/actor.
    traits.forEach((trait) => weights.set(trait, (weights.get(trait) || 0) + weight / traits.length));
  });
  return weights;
}

function balanceGenreExposure(weights: Map<string, number>, offered: readonly MovieTasteSignals[]): Map<string, number> {
  const counts = new Map<string, number>();
  const seen = new Set<number>();
  offered.forEach((movie) => {
    if (seen.has(movie.id)) return;
    seen.add(movie.id);
    new Set(movie.genres.map(normalize).filter(Boolean)).forEach((genre) => counts.set(genre, (counts.get(genre) || 0) + 1));
  });
  if (!counts.size) return weights;
  const frequencies = [...counts.values()].sort((a, b) => a - b);
  const median = frequencies[Math.floor(frequencies.length / 2)] || 1;
  return new Map([...weights].map(([trait, weight]) => {
    // Only damp over-represented genres; do not boost rare ones into certainty.
    const divisor = Math.sqrt(Math.max(1, (counts.get(trait) || median) / median));
    return [trait, weight / divisor];
  }));
}

function withExplicitPreferences(weights: Map<string, number>, traits?: readonly string[]): Map<string, number> {
  new Set((traits || []).map(normalize).filter(Boolean)).forEach((trait) => weights.set(trait, (weights.get(trait) || 0) + EXPLICIT_PERSON_PREFERENCE_WEIGHT));
  return weights;
}

// -1 (past helemaal niet) tot +1 (past perfect), of null als er niets over bekend is.
function traitAffinity(candidate: readonly string[], weights: Map<string, number>): number | null {
  const traits = [...new Set(candidate.map(normalize).filter(Boolean))];
  const evidence = traits.map((trait) => weights.get(trait) ?? 0).filter((weight) => weight !== 0);
  if (!evidence.length) return null;
  const affinities = evidence.map((weight) => Math.tanh(weight * 1.4));
  const average = affinities.reduce((sum, value) => sum + value, 0) / affinities.length;
  return clamp(Math.max(...affinities) * 0.4 + average * 0.6, -1, 1);
}

// -1 (slecht beoordeeld) tot +1 (zeer goed beoordeeld), of null zonder IMDb-cijfer.
function qualitySignal(movie: MovieTasteSignals): number | null {
  if (movie.rating_source !== 'IMDb' || movie.rating === undefined || movie.rating === null || movie.rating === '') return null;
  const rating = Number(movie.rating);
  if (!Number.isFinite(rating) || rating <= 0 || rating > 10) return null;
  // Een 8,5 van 40 stemmen zegt weinig; een 8,5 van 500.000 stemmen veel.
  const votes = movie.imdb_votes;
  const reliability = typeof votes === 'number' && votes >= 0 ? votes / (votes + IMDB_VOTE_CONFIDENCE) : 1;
  const value = reliability * rating + (1 - reliability) * IMDB_NEUTRAL;
  return clamp((value - IMDB_NEUTRAL) / IMDB_RANGE, -2, 1);
}

// 0 tot 1: hoe sterk deze film wordt aangeraden op basis van films die de gebruiker goed vond.
function seedSignal(
  movie: MovieTasteSignals, recommendedBy: ReadonlyMap<number, readonly number[]> | undefined,
  judgments: Map<number, Judgment>
): number {
  // Aanbevolen op basis van een film die je goed vond, of een nieuw deel in een reeks die je goed vond.
  const strengths = new Map<number, number>();
  (recommendedBy?.get(movie.id) ?? []).forEach((id) => strengths.set(id, SEED_STRENGTH));
  (movie.collection_movie_ids ?? []).forEach((id) => strengths.set(id, COLLECTION_STRENGTH));
  let remainingDoubt = 1;
  strengths.forEach((strength, seedId) => {
    if (seedId === movie.id) return;
    const weight = judgments.get(seedId)?.weight ?? 0;
    if (weight > 0) remainingDoubt *= 1 - weight * strength;
  });
  return 1 - remainingDoubt;
}

export function calculateMatchScore(movie: MovieTasteSignals, preferences: MatchPreferences | null | undefined): number {
  const judgments = preferenceJudgments(preferences);
  // Een film die alleen op je watchlist staat, mag zijn eigen score niet opkrikken.
  if (judgments.get(movie.id)?.watchlistOnly) judgments.delete(movie.id);

  // 1. Smaak: lijkt deze film op wat de gebruiker eerder goed of slecht vond?
  const categories: Array<{ affinity: number | null; weight: number }> = [
    {
      affinity: traitAffinity(movie.genres || [], balanceGenreExposure(createTraitWeights(judgments, (item) => item.genres || []), preferences?.offeredMovies || [])),
      weight: CATEGORY_WEIGHTS.genres,
    },
    {
      affinity: movie.director ? traitAffinity([movie.director], withExplicitPreferences(createTraitWeights(judgments, (item) => item.director ? [item.director] : []), preferences?.favoriteDirectors)) : null,
      weight: CATEGORY_WEIGHTS.director,
    },
    {
      affinity: traitAffinity(movie.cast || [], withExplicitPreferences(createTraitWeights(judgments, (item) => item.cast || []), preferences?.favoriteCast)),
      weight: CATEGORY_WEIGHTS.cast,
    },
  ];
  const known = categories.filter((category): category is { affinity: number; weight: number } => category.affinity !== null);
  const categoryWeight = known.reduce((sum, category) => sum + category.weight, 0);
  const taste = categoryWeight ? known.reduce((sum, category) => sum + category.affinity * category.weight, 0) / categoryWeight : 0;
  // Met weinig beoordelingen is het smaakprofiel nog onzeker; dat telt dan minder zwaar.
  // Watchlistfilms tellen hier niet mee: dat zijn nog geen echte oordelen.
  const judgedCount = [...judgments.values()].filter((judgment) => !judgment.watchlistOnly).length;
  const confidence = 0.5 + 0.5 * (judgedCount / (judgedCount + 3));

  // 2. Aanbevolen door TMDB op basis van een film die de gebruiker goed vond.
  const seed = seedSignal(movie, preferences?.recommendedBy, judgments);

  // 3. Kwaliteit volgens IMDb.
  const quality = qualitySignal(movie) ?? 0;

  const combined = SCORE_WEIGHTS.taste * taste * confidence + SCORE_WEIGHTS.seed * seed + SCORE_WEIGHTS.quality * quality;
  let score = 50 + combined * SCORE_SPREAD;
  if (score > HIGH_SCORE_KNEE) score = HIGH_SCORE_KNEE + (score - HIGH_SCORE_KNEE) * HIGH_SCORE_SLOPE;
  if (seed === 0) score = Math.min(score, NO_SEED_CEILING);

  // Expliciet uitgesloten genres tellen zwaar mee.
  const excluded = new Set((preferences?.dislikedGenres || []).map(normalize).filter(Boolean));
  const excludedCount = [...new Set((movie.genres || []).map(normalize))].filter((genre) => excluded.has(genre)).length;
  score -= Math.min(excludedCount * DISLIKE_PENALTY_PER_GENRE, DISLIKE_PENALTY_MAX);

  // Een film die de gebruiker zelf heeft afgewezen, hoort nooit hoog te scoren.
  const ownJudgment = judgments.get(movie.id)?.weight;
  if (ownJudgment !== undefined && ownJudgment < 0) score = Math.min(score, REJECTED_MOVIE_CEILING);

  return Math.round(clamp(score, 1, 99));
}

function listTitles(titles: readonly string[]): string {
  if (titles.length <= 1) return titles[0] ?? '';
  return titles.slice(0, -1).join(', ') + ' en ' + titles[titles.length - 1];
}

function formatRating(rating: number): string {
  return String(Math.round(rating * 10) / 10).replace('.', ',');
}

// Eén korte zin die uitlegt waarom een film (niet) bij de gebruiker past, of null als er niets zinnigs te zeggen valt.
export function explainMatch(movie: MovieTasteSignals, preferences: MatchPreferences | null | undefined): string | null {
  if (!preferences) return null;
  const ratings = Array.isArray(preferences.ratedMovies) ? preferences.ratedMovies : [];
  const judgments = preferenceJudgments(preferences);
  if (judgments.get(movie.id)?.watchlistOnly) judgments.delete(movie.id);
  // "Omdat je X leuk vond" alleen voor films die je echt goed vond, niet voor films die alleen op je watchlist staan.
  const likedJudgments = [...judgments.values()]
    .filter(({ movie: judged, weight, watchlistOnly }) => weight > 0 && !watchlistOnly && judged.id !== movie.id && Boolean(judged.title))
    .sort((a, b) => b.weight - a.weight);

  // Eerst de negatieve redenen: die wil je als gebruiker zeker weten.
  const ownJudgment = judgments.get(movie.id)?.weight;
  if (ownJudgment !== undefined && ownJudgment < 0) return 'Je gaf eerder aan dat deze film niet bij je past';
  const excluded = new Set((preferences.dislikedGenres || []).map(normalize).filter(Boolean));
  const excludedGenre = (movie.genres || []).find((genre) => excluded.has(normalize(genre)));
  if (excludedGenre) return `Bevat ${excludedGenre.toLocaleLowerCase()}, een genre dat je liever niet ziet`;

  // 1a. Nieuw deel in een reeks die de gebruiker goed vond.
  const siblingIds = new Set(movie.collection_movie_ids ?? []);
  const siblings = likedJudgments.filter(({ movie: judged }) => siblingIds.has(judged.id));
  if (siblings.length) {
    const best = siblings[0].movie;
    const bestRating = ratings.find((item) => item.id === best.id)?.rating;
    return bestRating !== undefined
      ? `Nieuw deel in de reeks van ${best.title}, die je een ${formatRating(bestRating)} gaf`
      : `Nieuw deel in de reeks van ${best.title}, die je leuk vond`;
  }

  // 1. Aanbevolen op basis van films die de gebruiker goed vond.
  const seedIds = new Set(preferences.recommendedBy?.get(movie.id) ?? []);
  // Bij meerdere aanbevelers: de favoriet die qua genre het meest op deze film lijkt (anders noemt de uitleg steeds dezelfde film).
  const candidateGenres = new Set((movie.genres || []).map(normalize));
  const overlap = (judged: MovieTasteSignals) => (judged.genres || []).filter((genre) => candidateGenres.has(normalize(genre))).length;
  const seeds = likedJudgments
    .filter(({ movie: judged }) => seedIds.has(judged.id))
    .sort((a, b) => b.weight - a.weight || overlap(b.movie) - overlap(a.movie));
  if (seeds.length) {
    const ownRating = ratings.find((item) => item.id === seeds[0].movie.id)?.rating;
    if (seeds.length === 1 && ownRating !== undefined && ownRating >= 8) return `Omdat je ${seeds[0].movie.title} een ${formatRating(ownRating)} gaf`;
    return `Omdat je ${listTitles(seeds.slice(0, 2).map(({ movie: judged }) => judged.title!))} leuk vond`;
  }

  // 2. Regisseur.
  if (movie.director) {
    const director = normalize(movie.director);
    if ((preferences.favoriteDirectors || []).some((name) => normalize(name) === director)) return `Van ${movie.director}, een van je favoriete regisseurs`;
    const sameDirector = likedJudgments.find(({ movie: judged }) => judged.director && normalize(judged.director) === director);
    if (sameDirector) return `Van ${movie.director}, de regisseur van ${sameDirector.movie.title}`;
  }

  // 3. Acteurs, in volgorde van de aftiteling.
  const favoriteCast = new Set((preferences.favoriteCast || []).map(normalize));
  for (const actor of movie.cast || []) {
    if (favoriteCast.has(normalize(actor))) return `Met ${actor}, een van je favoriete acteurs`;
  }
  for (const actor of (movie.cast || []).slice(0, 4)) {
    const sameActor = likedJudgments.find(({ movie: judged }) => (judged.cast || []).some((name) => normalize(name) === normalize(actor)));
    if (sameActor) return `Met ${actor}, bekend uit ${sameActor.movie.title}`;
  }

  // 4. Genres die de gebruiker vaak goed vindt.
  const genreWeights = balanceGenreExposure(createTraitWeights(judgments, (item) => item.genres || []), preferences.offeredMovies || []);
  const likedGenres = [...new Set(movie.genres || [])]
    .map((genre) => ({ genre, weight: genreWeights.get(normalize(genre)) ?? 0 }))
    .filter(({ weight }) => weight >= 0.15)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 2)
    .map(({ genre }) => genre.toLocaleLowerCase());
  if (likedGenres.length) return `Past bij je smaak voor ${listTitles(likedGenres)}`;

  // 5. Kwaliteit.
  const quality = qualitySignal(movie);
  if (quality !== null && quality >= 0.9) return `Hoog gewaardeerd op IMDb (${String(movie.rating).replace('.', ',')})`;
  return null;
}
 