// Nummers van films bij een streamingdienst, uit Wikidata (openbare databank, vrij te gebruiken).

const IMDB_ID = /^tt\d+$/;

// Per dienst: het veld in Wikidata en hoe een geldig nummer eruitziet.
export const SERVICE_IDS: Record<string, { property: string; pattern: RegExp }> = {
  Netflix: { property: 'P1874', pattern: /^\d{4,12}$/ },
  'Disney+': { property: 'P13902', pattern: /^entity-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/ },
};

export interface WikidataAnswer {
  results?: { bindings?: Array<{ imdb?: { value?: string }; external?: { value?: string } }> };
}

export function serviceIdQuery(property: string, imdbIds: readonly string[]): string {
  const values = imdbIds.filter((id) => IMDB_ID.test(id)).map((id) => `"${id}"`).join(' ');
  return `SELECT ?imdb ?external WHERE { VALUES ?imdb { ${values} } ?film wdt:P345 ?imdb; wdt:${property} ?external. }`;
}

// IMDb-nummer -> nummer bij de dienst. Staan er meerdere bij één film, dan slaan we die film over:
// liever zoeken op de titel dan bij de verkeerde versie uitkomen.
export function readServiceIds(answer: WikidataAnswer, pattern: RegExp): Map<string, string> {
  const found = new Map<string, Set<string>>();
  for (const row of answer.results?.bindings ?? []) {
    const imdb = row.imdb?.value;
    const external = row.external?.value;
    if (!imdb || !external || !pattern.test(external)) continue;
    found.set(imdb, (found.get(imdb) ?? new Set()).add(external));
  }
  return new Map([...found].flatMap(([imdb, ids]) => (ids.size === 1 ? [[imdb, [...ids][0]] as const] : [])));
}
