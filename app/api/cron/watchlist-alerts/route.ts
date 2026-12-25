import { NextResponse } from 'next/server';
import { claimNotification, createAdminClient, pushIsConfigured, sendPushToUser } from '../../../../lib/push/send';
import { currentTitle } from '../../../../lib/englishTitles';
 
// Elke dag: kijk of films op iemands watchlist nieuw op zijn eigen streamingdiensten staan,
// en stuur dan één melding. Alleen voor mensen die meldingen aan hebben staan.
export const runtime = 'nodejs';
export const maxDuration = 60;
 
// Dezelfde diensten en namen als in app/api/movies/route.ts.
const TARGET_PROVIDERS: Record<number, string> = {
  8: 'Netflix',
  72: 'Videoland',
  119: 'Prime Video',
  9: 'Prime Video',
  337: 'Disney+',
  1899: 'HBO Max',
  384: 'HBO Max',
};
const MAX_MOVIES_PER_RUN = 400;
const CONCURRENCY = 8;
const CHUNK = 100;
 
async function providersFor(movieId: number, apiKey: string): Promise<string[] | null> {
  try {
    const response = await fetch(`https://api.themoviedb.org/3/movie/${movieId}/watch/providers?api_key=${apiKey}`, { cache: 'no-store' });
    if (!response.ok) return null;
    const data = await response.json();
    const flatrate: Array<{ provider_id: number }> = data?.results?.NL?.flatrate ?? [];
    return [...new Set(flatrate.map((provider) => TARGET_PROVIDERS[provider.provider_id]).filter(Boolean))];
  } catch {
    return null;
  }
}
 
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const apiKey = process.env.TMDB_API_KEY;
  const admin = createAdminClient();
  if (!apiKey || !admin || !pushIsConfigured()) {
    return NextResponse.json({ error: 'Watchlist-meldingen zijn niet ingesteld' }, { status: 503 });
  }
 
  // 1. Wie heeft meldingen aan op minstens één toestel?
  const { data: subscriptionRows } = await admin.from('push_subscriptions').select('user_id');
  const subscriberIds = [...new Set(((subscriptionRows ?? []) as Array<{ user_id: string }>).map((row) => row.user_id))];
  if (subscriberIds.length === 0) return NextResponse.json({ ok: true, users: 0 });
 
  // 2. Hun diensten en voorkeur.
  const services = new Map<string, string[]>();
  for (let i = 0; i < subscriberIds.length; i += CHUNK) {
    const { data } = await admin.from('profiles').select('id, streaming_services, notify_watchlist').in('id', subscriberIds.slice(i, i + CHUNK));
    ((data ?? []) as Array<{ id: string; streaming_services: string[] | null; notify_watchlist: boolean | null }>)
      .filter((row) => row.notify_watchlist !== false && (row.streaming_services?.length ?? 0) > 0)
      .forEach((row) => services.set(row.id, row.streaming_services ?? []));
  }
  const userIds = [...services.keys()];
  if (userIds.length === 0) return NextResponse.json({ ok: true, users: 0 });
 
  // 3. Hun watchlists.
  type WatchRow = { user_id: string; movie_id: number; movie_data: { title?: string } | null; known_providers: string[] | null };
  const watchRows: WatchRow[] = [];
  for (let i = 0; i < userIds.length; i += CHUNK) {
    const { data } = await admin.from('user_watchlist').select('user_id, movie_id, movie_data, known_providers').in('user_id', userIds.slice(i, i + CHUNK));
    watchRows.push(...((data ?? []) as WatchRow[]));
  }
 
  // 4. Actuele diensten per film (de minst recent gecontroleerde eerst, binnen het tijdslimiet).
  // Films waar we nog niets van weten eerst, de rest daarna.
  const unknown = new Set(watchRows.filter((row) => !row.known_providers).map((row) => Number(row.movie_id)));
  const movieIds = [...new Set(watchRows.map((row) => Number(row.movie_id)))]
    .sort((a, b) => Number(unknown.has(b)) - Number(unknown.has(a)) || Math.random() - 0.5)
    .slice(0, MAX_MOVIES_PER_RUN);
  const current = new Map<number, string[]>();
  for (let i = 0; i < movieIds.length; i += CONCURRENCY) {
    const batch = movieIds.slice(i, i + CONCURRENCY);
    const results = await Promise.all(batch.map((id) => providersFor(id, apiKey)));
    batch.forEach((id, index) => { if (results[index]) current.set(id, results[index]!); });
  }
 
  // 5. Wat is nieuw op iemands eigen diensten?
  const news = new Map<string, Array<{ movieId: number; title: string; provider: string }>>();
  const updates: Array<{ user_id: string; movie_id: number; known_providers: string[] }> = [];
  for (const row of watchRows) {
    const now = current.get(Number(row.movie_id));
    if (!now) continue;
    const known = row.known_providers;
    const changed = !known || known.length !== now.length || now.some((provider) => !known.includes(provider));
    if (changed) updates.push({ user_id: row.user_id, movie_id: row.movie_id, known_providers: now });
    // De eerste keer onthouden we alleen de huidige situatie, zonder melding.
    if (!known) continue;
    const mine = services.get(row.user_id) ?? [];
    const fresh = now.filter((provider) => mine.includes(provider) && !known.includes(provider));
    // Stond hij al op een van jouw andere diensten? Dan is het geen nieuws.
    const alreadyAvailable = known.some((provider) => mine.includes(provider));
    if (fresh.length && !alreadyAvailable) {
      const list = news.get(row.user_id) ?? [];
      list.push({ movieId: Number(row.movie_id), title: row.movie_data?.title || 'Een film van je watchlist', provider: fresh[0] });
      news.set(row.user_id, list);
    }
  }
 
  for (const update of updates) {
    await admin.from('user_watchlist').update({ known_providers: update.known_providers }).eq('user_id', update.user_id).eq('movie_id', update.movie_id);
  }
 
  // 6. Maximaal één melding per persoon per dag.
  let notified = 0;
  for (const [userId, items] of news) {
    const unseen: typeof items = [];
    for (const item of items) {
      if (await claimNotification(admin, userId, 'watchlist', `${item.movieId}:${item.provider}`)) unseen.push(item);
    }
    if (unseen.length === 0) continue;
    // De eerste drie noemen we bij naam: met dezelfde titel als op de site.
    await Promise.all(unseen.slice(0, 3).map(async (item) => { item.title = await currentTitle(item.movieId, item.title, apiKey); }));
    const payload = unseen.length === 1
      ? { title: `🍿 Nu op ${unseen[0].provider}`, body: `${unseen[0].title} van je watchlist staat nu op ${unseen[0].provider}.`, url: '/?open=watchlist', tag: 'watchlist' }
      : { title: `🍿 ${unseen.length} films van je watchlist`, body: `${unseen.slice(0, 3).map((item) => `${item.title} (${item.provider})`).join(', ')}${unseen.length > 3 ? ' en meer' : ''} staan nu op je diensten.`, url: '/?open=watchlist', tag: 'watchlist' };
    if (await sendPushToUser(admin, userId, payload)) notified += 1;
  }
 
  return NextResponse.json({ ok: true, users: userIds.length, movies: current.size, updated: updates.length, notified });
}
 