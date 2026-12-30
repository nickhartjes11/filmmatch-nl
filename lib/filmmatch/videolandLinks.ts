// Filmpagina's van Videoland, uit hun openbare titellijst (sitemap). De app opent alleen op zulke adressen,
// bijvoorbeeld https://v2.videoland.com/the-holiday-p_1047.

export const VIDEOLAND_TITLES_URL = 'https://v2.videoland.com/sitemap-program.xml';

interface Film { id: number; title: string | null }

// "the-holiday" -> ["the-holiday-p_1047"]. Meerdere pagina's met dezelfde naam komen allemaal in de lijst.
export function readVideolandTitles(sitemap: string): Map<string, string[]> {
  const pages = new Map<string, string[]>();
  for (const [, name, number] of sitemap.matchAll(/<loc>\s*https:\/\/v2\.videoland\.com\/([a-z0-9-]+)-p_(\d+)\s*<\/loc>/g)) {
    const page = `${name}-p_${number}`;
    const known = pages.get(name) ?? [];
    if (!known.includes(page)) known.push(page);
    pages.set(name, known);
  }
  return pages;
}

function slug(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// Mogelijke schrijfwijzen van een titel in een adres: "&" valt weg of wordt "and", "Ocean's" wordt "oceans" of "ocean-s".
export function titleSlugs(title: string): string[] {
  const spellings = [title, title.replace(/&/g, ' and ')].flatMap((text) => [text.replace(/['’.]/g, ''), text]);
  return [...new Set(spellings.map(slug))].filter(Boolean);
}

// Film -> pagina. Bij twijfel (twee pagina's met dezelfde naam, of twee films die op dezelfde pagina uitkomen)
// koppelen we niet: liever de titel plakken dan bij de verkeerde film uitkomen.
export function matchVideolandFilms(films: readonly Film[], pages: ReadonlyMap<string, readonly string[]>): Map<number, string> {
  const matches = new Map<number, string>();
  const filmsPerPage = new Map<string, number>();
  for (const film of films) {
    const found = new Set(titleSlugs(film.title ?? '').flatMap((name) => pages.get(name) ?? []));
    found.forEach((page) => filmsPerPage.set(page, (filmsPerPage.get(page) ?? 0) + 1));
    if (found.size === 1) matches.set(film.id, [...found][0]);
  }
  for (const [id, page] of matches) if ((filmsPerPage.get(page) ?? 0) > 1) matches.delete(id);
  return matches;
}
