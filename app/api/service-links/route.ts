import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createGuardedFetch } from '../../../lib/databaseGuard';
import { LINK_PREFIX } from '../../../lib/filmmatch/streamingLinks';

// De nummers van één film bij de streamingdiensten: { links: { Netflix: "70299275" } }.
// Kennen we geen nummer maar wel een complete link (streamingLinks.ts), dan staat die er.
// Zonder nummer (of bij een storing) is links leeg; de site zoekt dan op de titel.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const supabase = url && key
  ? createClient(url, key, { auth: { persistSession: false }, global: { fetch: createGuardedFetch() }, db: { retry: false } })
  : null;

export async function GET(request: Request) {
  const movieId = new URL(request.url).searchParams.get('movieId') ?? '';
  if (!/^[1-9]\d{0,8}$/.test(movieId)) return NextResponse.json({ error: 'Ongeldige film' }, { status: 400 });

  const { data, error } = supabase
    ? await supabase.from('movie_service_links').select('service, external_id').eq('movie_id', Number(movieId))
    : { data: null, error: null };
  const links: Record<string, string> = {};
  const rows: Array<{ service: string; external_id: string }> = data ?? [];
  rows.filter((row) => row.service.startsWith(LINK_PREFIX)).forEach((row) => { links[row.service.slice(LINK_PREFIX.length)] = row.external_id; });
  // Het nummer van de dienst zelf gaat voor.
  rows.filter((row) => !row.service.startsWith(LINK_PREFIX)).forEach((row) => { links[row.service] = row.external_id; });
  const known = !error && Object.keys(links).length > 0;
  return NextResponse.json({ links }, {
    headers: { 'Cache-Control': known ? 'public, max-age=0, s-maxage=21600, stale-while-revalidate=86400' : 'public, max-age=0, s-maxage=300' },
  });
}
