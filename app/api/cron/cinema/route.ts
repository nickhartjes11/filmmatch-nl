import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Elke nacht: zet de bioscooplijsten ("Nu te zien" en "Binnenkort") klaar. Wat er in de bioscoop
// draait verandert overdag niet, dus de bioscooppagina kan de rest van de dag uit de eigen database
// lezen in plaats van per film bij TMDB te vragen. Vereist supabase/cinema.sql.
//
// De lijsten worden gemaakt door de gewone films-API zelf aan te roepen (met fresh=1), zodat de
// filters, premièredata, cijfers en reeksen precies hetzelfde zijn als bij live ophalen.

export const runtime = 'nodejs';
export const maxDuration = 60;

// Zoveel pagina's per lijst; gelijk aan wat de bioscooppagina opvraagt (app/page.tsx).
const PAGES = [1, 2, 3];
const MODES = [
  { mode: 'now', param: 'nowPlaying' },
  { mode: 'upcoming', param: 'upcoming' },
] as const;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return NextResponse.json({ error: 'Cinema sync is not configured' }, { status: 503 });
  }
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  const origin = new URL(request.url).origin;
  const startedAt = Date.now();

  const results = await Promise.all(MODES.flatMap(({ mode, param }) => PAGES.map(async (page) => {
    try {
      const response = await fetch(`${origin}/api/movies?${param}=true&page=${page}&fresh=1`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(50_000),
      });
      if (!response.ok) return { mode, page, ok: false, reason: `API ${response.status}` };
      const data = await response.json();
      const movies = Array.isArray(data?.movies) ? data.movies : [];
      // Een lege eerste pagina is vrijwel zeker een storing bij TMDB: dan de lijst van gisteren laten staan.
      if (page === 1 && movies.length === 0) return { mode, page, ok: false, reason: 'lege lijst' };
      const { error } = await supabase.from('cinema_lists').upsert({
        mode, page, movies, total_pages: Number(data?.totalPages) || 1, updated_at: new Date().toISOString(),
      }, { onConflict: 'mode,page' });
      if (error) return { mode, page, ok: false, reason: `database: ${error.message}` };
      return { mode, page, ok: true, films: movies.length };
    } catch (error) {
      return { mode, page, ok: false, reason: error instanceof Error ? error.message : 'onbekende fout' };
    }
  })));

  const failures = results.filter((result) => !result.ok);
  failures.forEach((failure) => console.error('Bioscooplijst bijwerken mislukt:', failure));
  return NextResponse.json({ results, seconds: Math.round((Date.now() - startedAt) / 1000) }, { status: failures.length ? 502 : 200 });
}
