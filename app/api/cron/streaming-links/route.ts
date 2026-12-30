import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { CATALOGS, LINK_PREFIX, readStreamingLinks, readSyncState, requestsAllowed, type StreamingPage } from '../../../../lib/filmmatch/streamingLinks';

// Elke nacht een deel: directe links naar films ophalen bij de Streaming Availability API, de populairste eerst.
// Gaat steeds verder waar de vorige keer stopte en blijft binnen de gratis aanvragen per maand.
// Vereist supabase/service-links.sql en STREAMING_AVAILABILITY_API_KEY.

export const runtime = 'nodejs';
export const maxDuration = 60;

const TIME_BUDGET_MS = 40_000;
const WRITE_BATCH = 500;
// Een link die zo lang niet meer is teruggevonden, gaat weg.
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
// De stand (waar gebleven, hoeveel aanvragen) staat in dezelfde tabel, bij film 0: zo is geen extra tabel nodig.
const STATE_ROW = { movie_id: 0, service: 'streaming-links' };

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const apiKey = process.env.STREAMING_AVAILABILITY_API_KEY?.trim();
  if (!url || !serviceKey || !apiKey) {
    console.error('Streaminglinks: niet ingesteld (ontbreekt STREAMING_AVAILABILITY_API_KEY?)');
    return NextResponse.json({ error: 'Streaming links sync is not configured' }, { status: 503 });
  }
  const startedAt = Date.now();
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: stored, error: stateError } = await supabase
    .from('movie_service_links').select('external_id').match(STATE_ROW).maybeSingle();
  // Zonder stand weten we niet hoeveel aanvragen er al zijn gebruikt: dan niets doen.
  if (stateError) {
    console.error('Streaminglinks: stand lezen mislukt:', stateError.message);
    return NextResponse.json({ error: 'Database niet bereikbaar' }, { status: 503 });
  }
  const state = readSyncState(stored?.external_id, new Date().toISOString().slice(0, 7));
  const allowed = requestsAllowed(state);
  const startCursor = state.cursor;
  const found = new Map<string, { movie_id: number; service: string; external_id: string; updated_at: string }>();
  let requests = 0;
  let problem: string | null = null;

  while (requests < allowed && Date.now() - startedAt < TIME_BUDGET_MS) {
    const params = new URLSearchParams({ country: 'nl', catalogs: CATALOGS, show_type: 'movie', order_by: 'popularity_alltime' });
    if (state.cursor) params.set('cursor', state.cursor);
    requests += 1;
    state.used += 1;
    let page: StreamingPage;
    try {
      const response = await fetch(`https://api.movieofthenight.com/v4/shows/search/filters?${params}`, {
        headers: { 'X-API-Key': apiKey }, cache: 'no-store', signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        problem = `API gaf ${response.status}`;
        // Een onbruikbaar geworden plek in de lijst: volgende keer vooraan beginnen.
        if (response.status === 400 && state.cursor) state.cursor = null;
        break;
      }
      page = await response.json() as StreamingPage;
    } catch {
      problem = 'API niet bereikbaar';
      break;
    }
    const now = new Date().toISOString();
    readStreamingLinks(page).forEach(({ movieId, service, url: link }) => {
      found.set(`${movieId}:${service}`, { movie_id: movieId, service: LINK_PREFIX + service, external_id: link, updated_at: now });
    });
    if (page.hasMore && page.nextCursor) {
      state.cursor = page.nextCursor;
    } else {
      // Hele lijst gehad: volgende keer weer vooraan, om links bij te houden.
      state.cursor = null;
      state.rounds += 1;
      break;
    }
  }

  const rows = [...found.values()];
  let written = 0;
  for (let offset = 0; offset < rows.length; offset += WRITE_BATCH) {
    const batch = rows.slice(offset, offset + WRITE_BATCH);
    const { error } = await supabase.from('movie_service_links').upsert(batch, { onConflict: 'movie_id,service' });
    if (error) {
      problem = 'Opslaan mislukt';
      console.error('Streaminglinks opslaan mislukt:', error.message);
      // Volgende keer hetzelfde stuk opnieuw; de gebruikte aanvragen tellen wel mee.
      state.cursor = startCursor;
      break;
    }
    written += batch.length;
  }
  const { error: saveError } = await supabase.from('movie_service_links')
    .upsert({ ...STATE_ROW, external_id: JSON.stringify(state), updated_at: new Date().toISOString() }, { onConflict: 'movie_id,service' });
  if (saveError) {
    problem = 'Stand opslaan mislukt';
    console.error('Streaminglinks: stand opslaan mislukt:', saveError.message);
  }
  if (written) {
    const { error } = await supabase.from('movie_service_links').delete()
      .like('service', `${LINK_PREFIX}%`)
      .lt('updated_at', new Date(Date.now() - MAX_AGE_MS).toISOString());
    if (error) console.error('Oude streaminglinks opruimen mislukt:', error.message);
  }
  if (problem) console.error('Streaminglinks:', problem);

  return NextResponse.json({
    requests, usedThisMonth: state.used, links: rows.length, written, firstRoundDone: state.rounds > 0, problem,
    seconds: Math.round((Date.now() - startedAt) / 1000),
  }, { status: problem ? 502 : 200 });
}
