import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { readServiceIds, SERVICE_IDS, serviceIdQuery, type WikidataAnswer } from '../../../../lib/filmmatch/serviceIds';

// Elke nacht, na de filmcatalogus: zoek van films op een streamingdienst het nummer bij die dienst op,
// zodat een logo direct naar de film gaat. Vereist supabase/service-links.sql.

export const runtime = 'nodejs';
export const maxDuration = 60;

const PAGE_SIZE = 1000;
const QUERY_BATCH = 250;
const WRITE_BATCH = 500;
// Stop op tijd met vragen; wat overblijft houdt het nummer van de vorige nacht.
const TIME_BUDGET_MS = 35_000;
// Een nummer dat zo lang niet meer is teruggevonden, gaat weg.
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

async function askWikidata(query: string): Promise<WikidataAnswer | null> {
  try {
    const response = await fetch('https://query.wikidata.org/sparql', {
      method: 'POST',
      headers: {
        Accept: 'application/sparql-results+json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'film-catalogue-sync/1.0',
      },
      body: `query=${encodeURIComponent(query)}`,
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) return await response.json() as WikidataAnswer;
    console.error('Wikidata gaf een fout:', response.status);
  } catch (error) {
    console.error('Wikidata niet bereikbaar:', error);
  }
  return null;
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return NextResponse.json({ error: 'Service links sync is not configured' }, { status: 503 });
  }
  const startedAt = Date.now();
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  const report: Record<string, { films: number; found: number; written: number }> = {};
  let failures = 0;

  for (const [service, { property, pattern }] of Object.entries(SERVICE_IDS)) {
    // 1. Welke films staan op deze dienst?
    const films: Array<{ id: number; imdb_id: string }> = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from('cached_movies')
        .select('id, imdb_id')
        .contains('catalog_providers', [service])
        .not('imdb_id', 'is', null)
        .order('id')
        .range(from, from + PAGE_SIZE - 1);
      if (error) {
        console.error('Films lezen mislukt:', error.message);
        return NextResponse.json({ error: 'Database niet bereikbaar' }, { status: 503 });
      }
      films.push(...(data ?? []));
      if ((data ?? []).length < PAGE_SIZE) break;
    }

    // 2. Nummers opzoeken, in porties en na elkaar (Wikidata vraagt om niet te veel tegelijk te vragen).
    const now = new Date().toISOString();
    const rows: Array<{ movie_id: number; service: string; external_id: string; updated_at: string }> = [];
    for (let offset = 0; offset < films.length; offset += QUERY_BATCH) {
      if (Date.now() - startedAt > TIME_BUDGET_MS) { failures += 1; break; }
      const batch = films.slice(offset, offset + QUERY_BATCH);
      const answer = await askWikidata(serviceIdQuery(property, batch.map((film) => film.imdb_id)));
      if (!answer) { failures += 1; continue; }
      const ids = readServiceIds(answer, pattern);
      batch.forEach((film) => {
        const externalId = ids.get(film.imdb_id);
        if (externalId) rows.push({ movie_id: film.id, service, external_id: externalId, updated_at: now });
      });
    }

    // 3. Opslaan, en nummers opruimen die al lang niet meer zijn teruggevonden.
    let written = 0;
    for (let offset = 0; offset < rows.length; offset += WRITE_BATCH) {
      const batch = rows.slice(offset, offset + WRITE_BATCH);
      const { error } = await supabase.from('movie_service_links').upsert(batch, { onConflict: 'movie_id,service' });
      if (error) {
        failures += 1;
        console.error('Filmnummers opslaan mislukt (is supabase/service-links.sql uitgevoerd?):', error.message);
      } else {
        written += batch.length;
      }
    }
    if (written) {
      const { error } = await supabase.from('movie_service_links').delete()
        .eq('service', service)
        .lt('updated_at', new Date(Date.now() - MAX_AGE_MS).toISOString());
      if (error) console.error('Oude filmnummers opruimen mislukt:', error.message);
    }
    report[service] = { films: films.length, found: rows.length, written };
  }

  return NextResponse.json({ ...report, failures, seconds: Math.round((Date.now() - startedAt) / 1000) }, { status: failures ? 502 : 200 });
}
