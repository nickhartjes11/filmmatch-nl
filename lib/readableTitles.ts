// Leesbare filmtitels. TMDB geeft bij een film zonder Nederlandse vertaling de oorspronkelijke titel,
// soms in een ander schrift (bijvoorbeeld Telugu of Koreaans). Dan tonen we liever de Engelse titel.

// Heeft de titel letters, maar geen enkele Latijnse letter?
export function needsLatinTitle(title: string | null | undefined): boolean {
  if (!title) return false;
  return /\p{L}/u.test(title) && !/\p{Script=Latin}/u.test(title);
}

// De Engelse titel van een film bij TMDB, of null als die er niet (leesbaar) is.
export async function fetchEnglishTitle(movieId: number, apiKey: string): Promise<string | null> {
  try {
    const response = await fetch(
      `https://api.themoviedb.org/3/movie/${movieId}?api_key=${apiKey}&language=en-US`,
      { next: { revalidate: 86400 }, signal: AbortSignal.timeout(2500) } as RequestInit
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { title?: string; original_title?: string };
    const candidates = [data.title, data.original_title];
    return candidates.find((title) => title && !needsLatinTitle(title)) ?? null;
  } catch {
    return null;
  }
}

// Vervang onleesbare titels in een lijst films door de Engelse titel (alleen waar nodig).
export async function withReadableTitles<T extends { id: number; title?: string }>(movies: T[], apiKey: string): Promise<T[]> {
  const fixes = new Map<number, string>();
  await Promise.all(movies.filter((movie) => needsLatinTitle(movie.title)).map(async (movie) => {
    const title = await fetchEnglishTitle(movie.id, apiKey);
    if (title) fixes.set(movie.id, title);
  }));
  if (!fixes.size) return movies;
  return movies.map((movie) => (fixes.has(movie.id) ? { ...movie, title: fixes.get(movie.id)! } : movie));
}
