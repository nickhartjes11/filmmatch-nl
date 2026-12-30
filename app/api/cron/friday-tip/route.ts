import { NextResponse } from 'next/server';
import type { Movie } from '../../../../components/types';
import { currentProviders, mapMovieResults, type MovieApiResult } from '../../../../lib/filmmatch/catalog';
import { buildTipTaste, fridayTipMessage, pickFridayTip, tasteMovieIds, type TipLists, type TipProfile } from '../../../../lib/push/fridayTip';
import { claimNotification, createAdminClient, pushIsConfigured, releaseNotification, sendPushToUser } from '../../../../lib/push/send';
import { GET as getMovies } from '../../movies/route';

// Elke vrijdagmiddag: één film voor vanavond, voor iedereen met meldingen aan die de vrijdagtip niet uitzette.
export const runtime = 'nodejs';
export const maxDuration = 60;

const CHUNK = 100;
// Na deze tijd beginnen we niet meer aan een volgende gebruiker, zodat de ronde netjes kan stoppen.
const STOP_AFTER_MS = 45_000;
// Dezelfde film hooguit één keer per acht weken.
const REPEAT_AFTER_HOURS = 8 * 7 * 24;
// Een tip voor vanavond heeft morgen geen zin meer.
const TTL_SECONDS = 6 * 60 * 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const admin = createAdminClient();
  if (!admin || !pushIsConfigured()) return NextResponse.json({ error: 'Meldingen zijn niet ingesteld' }, { status: 503 });

  const startedAt = Date.now();
  const today = new Date().toISOString().slice(0, 10);

  // Films ophalen via dezelfde route als de site: zelfde titels, diensten en cijfers.
  const loadMovies = async (params: Record<string, string>): Promise<MovieApiResult[]> => {
    try {
      const response = await getMovies(new Request(new URL(`/api/movies?${new URLSearchParams(params)}`, request.url)));
      const data = response.ok ? await response.json() : null;
      return Array.isArray(data?.movies) ? data.movies : [];
    } catch {
      return [];
    }
  };

  // 1. Wie heeft meldingen aan, en wil de vrijdagtip?
  const { data: subscriptions, error: subscriptionError } = await admin.from('push_subscriptions').select('user_id');
  if (subscriptionError) return NextResponse.json({ error: subscriptionError.message }, { status: 500 });
  const subscriberIds = [...new Set(((subscriptions ?? []) as Array<{ user_id: string }>).map((row) => row.user_id))];
  const profiles: TipProfile[] = [];
  for (let i = 0; i < subscriberIds.length; i += CHUNK) {
    const { data, error } = await admin.from('profiles')
      .select('id, streaming_services, favorite_movie_ids, disliked_movie_ids, disliked_genres, favorite_directors, favorite_cast, taste_movie_metadata, release_year_before, max_runtime_minutes')
      .in('id', subscriberIds.slice(i, i + CHUNK)).eq('notify_friday', true);
    // Bestaat de kolom nog niet (supabase/friday-tip.sql)? Dan niets versturen: niemand kan de tip dan uitzetten.
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    profiles.push(...((data ?? []) as TipProfile[]));
  }

  // Gegevens van films bewaren we tijdens de ronde: veel mensen hebben dezelfde films in hun lijsten.
  const films = new Map<number, Movie>();
  const requested = new Set<number>();
  const loadFilms = async (ids: number[]) => {
    const missing = ids.filter((id) => !requested.has(id));
    missing.forEach((id) => requested.add(id));
    for (let i = 0; i < missing.length; i += 25) {
      const results = await loadMovies({ metadataIds: missing.slice(i, i + 25).join(',') });
      // Diensten onbekend? Dan geen diensten, zodat we nooit een film tippen die er misschien af is.
      mapMovieResults(results.map((film) => ({ ...film, providers: currentProviders(film) ?? [] }))).forEach((film) => films.set(film.id, film));
    }
  };

  let notified = 0;
  let withoutTip = 0;
  let failed = 0;
  let handled = 0;
  for (const profile of profiles) {
    if (Date.now() - startedAt > STOP_AFTER_MS) break;
    handled += 1;
    if (!profile.streaming_services?.length) { withoutTip += 1; continue; }
    try {
      // Hooguit één vrijdagtip per dag, ook als de ronde twee keer start.
      if (!(await claimNotification(admin, profile.id, 'friday-tip', today))) continue;

      const [ratings, watchlist, watched, tipped] = await Promise.all([
        admin.from('movie_ratings').select('movie_id, rating').eq('user_id', profile.id),
        admin.from('user_watchlist').select('movie_data').eq('user_id', profile.id),
        admin.from('user_watched').select('movie_data').eq('user_id', profile.id),
        admin.from('push_log').select('ref').eq('recipient', profile.id).eq('kind', 'friday-film')
          .gte('sent_at', new Date(Date.now() - REPEAT_AFTER_HOURS * 3600_000).toISOString()),
      ]);
      const readError = ratings.error ?? watchlist.error ?? watched.error ?? tipped.error;
      if (readError) throw new Error(readError.message);

      const toMovies = (rows: unknown) => ((rows ?? []) as Array<{ movie_data: Movie | null }>).flatMap((row) => row.movie_data ?? []);
      const lists: TipLists = {
        ratings: ((ratings.data ?? []) as Array<{ movie_id: number; rating: number | string }>).map((row) => ({ movie_id: Number(row.movie_id), rating: Number(row.rating) })),
        watchlist: toMovies(watchlist.data),
        watched: toMovies(watched.data),
      };
      await loadFilms(tasteMovieIds(profile, lists));

      // 2. Aanbevelingen bij de films die deze gebruiker het best vond, net als op de site.
      const { preferences, seedIds } = buildTipTaste(profile, lists, films);
      const providers = profile.streaming_services.join(',');
      const recommendedBy = new Map<number, number[]>();
      const candidates = new Map<number, Movie>();
      const found = await Promise.all(seedIds.map(async (seedId) => ({ seedId, movies: mapMovieResults(await loadMovies({ similarTo: String(seedId), providers, page: '1' })) })));
      found.forEach(({ seedId, movies }) => movies.forEach((movie) => {
        candidates.set(movie.id, movie);
        recommendedBy.set(movie.id, [...(recommendedBy.get(movie.id) ?? []), seedId]);
      }));

      // 3. Kiezen en versturen.
      const tip = pickFridayTip({
        profile, lists, films, candidates: [...candidates.values()], preferences: { ...preferences, recommendedBy },
        recentlyTipped: new Set(((tipped.data ?? []) as Array<{ ref: string }>).map((row) => Number(row.ref))),
      });
      const sent = tip ? await sendPushToUser(admin, profile.id, fridayTipMessage(tip), TTL_SECONDS) : 0;
      if (!tip || sent === 0) {
        withoutTip += 1;
        await releaseNotification(admin, profile.id, 'friday-tip', today);
        continue;
      }
      await claimNotification(admin, profile.id, 'friday-film', String(tip.movie.id), REPEAT_AFTER_HOURS);
      notified += 1;
    } catch (error) {
      failed += 1;
      console.warn('Vrijdagtip mislukt:', error instanceof Error ? error.message : error);
      await releaseNotification(admin, profile.id, 'friday-tip', today);
    }
  }

  return NextResponse.json({ ok: failed === 0, users: profiles.length, notified, withoutTip, failed, notReached: profiles.length - handled });
}
