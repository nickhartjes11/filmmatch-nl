// Engelstalige films tonen we met hun Engelse titel en poster ("The Lion King", niet "De Leeuwenkoning").
// TMDB vragen we om Nederlandse gegevens (voor het verhaal), en dan komt soms een vertaalde titel mee.

// Films die in Nederland alleen onder hun Europese naam bekend zijn: Vaiana (in Amerika Moana) en Zootropolis (Zootopia).
const KEEP_LOCAL_TITLE = new Set([277834, 1241982, 1108427, 269149, 1084242]);

export interface TitleFields { id: number; title?: string; original_title?: string | null; original_language?: string | null }

// De Engelse titel als die anders is dan wat we nu tonen, anders null.
export function englishTitleFor({ id, title, original_title, original_language }: TitleFields): string | null {
  if (original_language !== 'en' || KEEP_LOCAL_TITLE.has(id) || !original_title || original_title === title) return null;
  return original_title;
}

// Titel en poster van TMDB in het Engels. TMDB-antwoorden veranderen zelden: een maand bewaren.
async function fetchEnglishMovie(id: number, apiKey: string): Promise<{ title?: string; original_language?: string; poster_path?: string | null } | null> {
  try {
    const response = await fetch(
      `https://api.themoviedb.org/3/movie/${id}?api_key=${apiKey}&language=en-US`,
      { next: { revalidate: 30 * 24 * 60 * 60 }, signal: AbortSignal.timeout(2500) } as RequestInit
    );
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

// Voor meldingen: in oude watchlists staat soms nog de vertaalde titel.
export async function currentTitle(id: number, storedTitle: string, apiKey: string): Promise<string> {
  if (KEEP_LOCAL_TITLE.has(id)) return storedTitle;
  const english = await fetchEnglishMovie(id, apiKey);
  return english?.original_language === 'en' && english.title ? english.title : storedTitle;
}

// Zet bij Engelstalige films de Engelse titel en poster neer. Alleen films met een vertaalde titel kosten een extra vraag.
export async function withEnglishTitles<T extends TitleFields & { poster_path?: string | null }>(movies: T[], apiKey: string): Promise<T[]> {
  return Promise.all(movies.map(async (movie) => {
    const original = englishTitleFor(movie);
    if (!original) return movie;
    const english = await fetchEnglishMovie(movie.id, apiKey);
    // Lukt de vraag niet, dan klopt in elk geval de titel.
    return { ...movie, title: english?.title || original, poster_path: english?.poster_path || movie.poster_path };
  }));
}
