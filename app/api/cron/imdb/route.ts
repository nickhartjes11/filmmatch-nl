import { NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';

// Elke nacht: haal de officiële IMDb-cijfers op (dagelijks ververst door IMDb) en zet ze klaar
// voor alle films die FilmMatch kent. Daarna hoeft de site voor die films OMDb niet meer te vragen.
// Let op: dit IMDb-bestand is alleen voor persoonlijk en niet-commercieel gebruik.
export const runtime = 'nodejs';
export const maxDuration = 60;

const DATASET_URL = 'https://datasets.imdbws.com/title.ratings.tsv.gz';
const PAGE_SIZE = 1000;
const WRITE_BATCH_SIZE = 500;
const IMDB_ID_PATTERN = /^tt\d+$/;

async function collectImdbIds(supabase: SupabaseClient, table: string, required: boolean): Promise<string[]> {
  const ids: string[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select('imdb_id')
      .not('imdb_id', 'is', null)
      .order('imdb_id')
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      if (required) throw new Error(`${table}: ${error.message}`);
      console.warn(`IMDb-ids uit ${table} overgeslagen:`, error.message);
      return ids;
    }
    const rows: Array<{ imdb_id: string | null }> = data ?? [];
    rows.forEach((row) => { if (row.imdb_id && IMDB_ID_PATTERN.test(row.imdb_id)) ids.push(row.imdb_id); });
    if (rows.length < PAGE_SIZE) return ids;
  }
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return NextResponse.json({ error: 'IMDb import is not configured' }, { status: 503 });
  }

  const startedAt = Date.now();
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  // 1. Welke films kent FilmMatch?
  let wanted: Set<string>;
  try {
    const [cachedMovies, ratingCache, misses] = await Promise.all([
      collectImdbIds(supabase, 'cached_movies', true),
      collectImdbIds(supabase, 'movie_imdb_cache', false),
      collectImdbIds(supabase, 'imdb_rating_misses', false),
    ]);
    wanted = new Set([...cachedMovies, ...ratingCache, ...misses]);
  } catch (error) {
    console.error('IMDb-ids ophalen mislukt:', error);
    return NextResponse.json({ error: 'Could not read movie list' }, { status: 503 });
  }
  if (!wanted.size) return NextResponse.json({ wanted: 0, found: 0, written: 0 });

  // 2. Download het IMDb-bestand en zoek onze films op.
  const response = await fetch(DATASET_URL, { cache: 'no-store' });
  if (!response.ok || !response.body) {
    console.error('IMDb-bestand downloaden mislukt:', response.status);
    return NextResponse.json({ error: 'IMDb dataset unavailable' }, { status: 502 });
  }

  const fetchedAt = new Date().toISOString();
  const found: Array<{ imdb_id: string; imdb_rating: number; imdb_votes: number | null; imdb_fetched_at: string }> = [];
  const lines = createInterface({
    input: Readable.fromWeb(response.body as unknown as NodeWebReadableStream).pipe(createGunzip()),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    const firstTab = line.indexOf('\t');
    if (firstTab < 0) continue;
    const imdbId = line.slice(0, firstTab);
    if (!wanted.has(imdbId)) continue;
    const [, averageRating, numVotes] = line.split('\t');
    const rating = Number(averageRating);
    const votes = Number(numVotes);
    if (Number.isFinite(rating) && rating > 0 && rating <= 10) {
      found.push({ imdb_id: imdbId, imdb_rating: rating, imdb_votes: Number.isSafeInteger(votes) ? votes : null, imdb_fetched_at: fetchedAt });
    }
    if (found.length === wanted.size) break;
  }
  lines.close();

  // 3. Sla de cijfers op. De site gebruikt ze daarna automatisch (ze zijn 48 uur "vers").
  let written = 0;
  let writeFailures = 0;
  for (let offset = 0; offset < found.length; offset += WRITE_BATCH_SIZE) {
    const batch = found.slice(offset, offset + WRITE_BATCH_SIZE);
    let { error } = await supabase.from('movie_imdb_cache').upsert(batch, { onConflict: 'imdb_id' });
    // Bestaat de kolom imdb_votes nog niet? Sla dan in elk geval de cijfers op.
    if (error && error.message.includes('imdb_votes')) {
      ({ error } = await supabase.from('movie_imdb_cache').upsert(batch.map((row) => ({ imdb_id: row.imdb_id, imdb_rating: row.imdb_rating, imdb_fetched_at: row.imdb_fetched_at })), { onConflict: 'imdb_id' }));
    }
    if (error) {
      writeFailures += 1;
      console.error('IMDb-cijfers opslaan mislukt:', error.message);
      continue;
    }
    written += batch.length;
    // Films die nu een cijfer hebben, hoeven niet meer als "nog geen cijfer" te staan.
    const { error: deleteError } = await supabase.from('imdb_rating_misses').delete().in('imdb_id', batch.map((row) => row.imdb_id));
    if (deleteError) console.warn('IMDb-misses opruimen mislukt:', deleteError.message);
  }

  return NextResponse.json(
    { wanted: wanted.size, found: found.length, written, writeFailures, seconds: Math.round((Date.now() - startedAt) / 1000) },
    { status: writeFailures ? 502 : 200 }
  );
}
 