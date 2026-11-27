export interface MovieTasteSignals {
  id: number;
  genres: readonly string[];
  director?: string | null;
  cast?: readonly string[];
  rating?: string | number | null;
  rating_source?: 'IMDb' | 'TMDb' | null;
}

export interface RatedMovieTasteSignals extends MovieTasteSignals {
  rating: number;
}

export interface MatchPreferences {
  favoriteMovies: readonly MovieTasteSignals[];
  ratedMovies: readonly RatedMovieTasteSignals[];
  dislikedMovies?: readonly MovieTasteSignals[];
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
// IMDb-cijfer dat als "gemiddeld" geldt, en hoeveel punten erboven/eronder als "maximaal goed/slecht" telt.
const IMDB_NEUTRAL = 6.3;
const IMDB_RANGE = 1.7;
// Eén aanbevelende film die je een 10 gaf, telt voor zoveel "zekerheid" (0 tot 1).
const SEED_STRENGTH = 0.7;
// Zonder aanbeveling van een film die je goed vond, blijft de score onder dit plafond.
const NO_SEED_CEILING = 90;
const EXPLICIT_PERSON_PREFERENCE_WEIGHT = 2.5;
const DISLIKE_PENALTY_PER_GENRE = 30;
const REJECTED_MOVIE_CEILING = 20;

export function getMatchColorBand(score: number): 'strong' | 'medium' | 'low' {
  return score >= 75 ? 'strong' : score >= 50 ? 'medium' : 'low';
}

function normalize(value: string): string { return value.trim().toLocaleLowerCase(); }
function clamp(value: number, min: number, max: number): number { return Math.max(min, Math.min(max, value)); }
function userRatingWeight(rating: number): number { return clamp((rating - 5.5) / 4.5, -1, 1); }

// Hoe positief (+1) of negatief (-1) de gebruiker over elke beoordeelde film is.
function collectJudgments(
  favorites: readonly MovieTasteSignals[], ratings: readonly RatedMovieTasteSignals[], dislikes: readonly MovieTasteSignals[]
): Map<number, { movie: MovieTasteSignals; weight: number }> {
  const judgments = new Map<number, { movie: MovieTasteSignals; weight: number }>();
  // An onboarding dislike is deliberately weaker than a full 1/10 review.
  dislikes.forEach((movie) => judgments.set(movie.id, { movie, weight: -0.45 }));
  favorites.forEach((movie) => judgments.set(movie.id, { movie, weight: 1 }));
  // Later, explicit user ratings supersede the earlier onboarding response.
  ratings.forEach((movie) => {
    if (Number.isFinite(movie.rating)) judgments.set(movie.id, { movie, weight: userRatingWeight(movie.rating) });
  });
  return judgments;
}

function createTraitWeights(
  judgments: Map<number, { movie: MovieTasteSignals; weight: number }>, getTraits: (movie: MovieTasteSignals) => readonly string[]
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
  return clamp(Math.max(...affinities) * 0.6 + average * 0.4, -1, 1);
}

// -1 (slecht beoordeeld) tot +1 (zeer goed beoordeeld), of null zonder IMDb-cijfer.
function qualitySignal(movie: MovieTasteSignals): number | null {
  if (movie.rating_source !== 'IMDb' || movie.rating === undefined || movie.rating === null || movie.rating === '') return null;
  const value = Number(movie.rating);
  if (!Number.isFinite(value) || value <= 0 || value > 10) return null;
  return clamp((value - IMDB_NEUTRAL) / IMDB_RANGE, -1, 1);
}

// 0 tot 1: hoe sterk deze film wordt aangeraden op basis van films die de gebruiker goed vond.
function seedSignal(
  movieId: number, recommendedBy: ReadonlyMap<number, readonly number[]> | undefined,
  judgments: Map<number, { movie: MovieTasteSignals; weight: number }>
): number {
  const seeds = recommendedBy?.get(movieId) ?? [];
  let remainingDoubt = 1;
  new Set(seeds).forEach((seedId) => {
    const weight = judgments.get(seedId)?.weight ?? 0;
    if (weight > 0) remainingDoubt *= 1 - weight * SEED_STRENGTH;
  });
  return 1 - remainingDoubt;
}

export function calculateMatchScore(movie: MovieTasteSignals, preferences: MatchPreferences | null | undefined): number {
  const favorites = Array.isArray(preferences?.favoriteMovies) ? preferences.favoriteMovies : [];
  const ratings = Array.isArray(preferences?.ratedMovies) ? preferences.ratedMovies : [];
  const dislikes = Array.isArray(preferences?.dislikedMovies) ? preferences.dislikedMovies : [];
  const judgments = collectJudgments(favorites, ratings, dislikes);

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
  const confidence = 0.5 + 0.5 * (judgments.size / (judgments.size + 3));

  // 2. Aanbevolen door TMDB op basis van een film die de gebruiker goed vond.
  const seed = seedSignal(movie.id, preferences?.recommendedBy, judgments);

  // 3. Kwaliteit volgens IMDb.
  const quality = qualitySignal(movie) ?? 0;

  const combined = SCORE_WEIGHTS.taste * taste * confidence + SCORE_WEIGHTS.seed * seed + SCORE_WEIGHTS.quality * quality;
  let score = 50 + combined * SCORE_SPREAD;
  if (seed === 0) score = Math.min(score, NO_SEED_CEILING);

  // Expliciet uitgesloten genres tellen zwaar mee.
  const excluded = new Set((preferences?.dislikedGenres || []).map(normalize).filter(Boolean));
  score -= [...new Set((movie.genres || []).map(normalize))].filter((genre) => excluded.has(genre)).length * DISLIKE_PENALTY_PER_GENRE;

  // Een film die de gebruiker zelf heeft afgewezen, hoort nooit hoog te scoren.
  const ownJudgment = judgments.get(movie.id)?.weight;
  if (ownJudgment !== undefined && ownJudgment < 0) score = Math.min(score, REJECTED_MOVIE_CEILING);

  return Math.round(clamp(score, 1, 99));
}
 