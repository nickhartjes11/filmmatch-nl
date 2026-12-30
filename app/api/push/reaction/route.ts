import { NextResponse } from 'next/server';
import { reactionFor } from '../../../../lib/chat/chat';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';
import { claimNotification, createAdminClient, pushIsConfigured, releaseNotification, sendPushToUser } from '../../../../lib/push/send';

// Melding als een vriend een emoji bij jouw cijfer zet. De server zoekt de emoji zelf op in de database.
// Rustig gehouden: per vriend hooguit één melding per uur, en per film maar één keer.
export const runtime = 'nodejs';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_AGE_MS = 5 * 60_000;

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ ok: false }, { status: 503 });
  const { data: userData } = await supabase.auth.getUser();
  const me = userData.user;
  if (!me) return NextResponse.json({ error: 'Niet ingelogd' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const ownerId = body?.ownerId;
  const movieId = body?.movieId;
  if (typeof ownerId !== 'string' || !UUID_PATTERN.test(ownerId) || ownerId === me.id || !Number.isSafeInteger(movieId) || movieId <= 0) {
    return NextResponse.json({ error: 'Ongeldig verzoek' }, { status: 400 });
  }
  const movieTitle = typeof body?.movieTitle === 'string' ? Array.from(body.movieTitle.replace(/\s+/g, ' ').trim()).slice(0, 80).join('') : '';

  const admin = createAdminClient();
  if (!admin || !pushIsConfigured()) return NextResponse.json({ ok: false, reason: 'not-configured' });

  const [reactionResult, ratingResult, profilesResult, blockResult] = await Promise.all([
    admin.from('fm_rating_reactions').select('emoji').eq('owner_id', ownerId).eq('movie_id', movieId).eq('user_id', me.id)
      .gt('created_at', new Date(Date.now() - MAX_AGE_MS).toISOString()),
    admin.from('movie_ratings').select('rating').eq('user_id', ownerId).eq('movie_id', movieId),
    admin.from('profiles').select('id, display_name, notify_friends').in('id', [me.id, ownerId]),
    admin.from('fm_blocks').select('blocker').or(`and(blocker.eq.${ownerId},blocked.eq.${me.id}),and(blocker.eq.${me.id},blocked.eq.${ownerId})`),
  ]);
  const reaction = reactionFor(reactionResult.data?.[0]?.emoji ?? '');
  if (!reaction) return NextResponse.json({ ok: false });
  const profiles: Array<{ id: string; display_name: string | null; notify_friends: boolean | null }> = profilesResult.data ?? [];
  const wantsPush = profiles.find((profile) => profile.id === ownerId)?.notify_friends !== false;
  // De afzender hoort niet of de ander meldingen aan heeft staan.
  if (!wantsPush || blockResult.error || blockResult.data?.length) return NextResponse.json({ ok: true });

  const filmRef = `${me.id}:${movieId}`;
  if (!(await claimNotification(admin, ownerId, 'rating-reaction-film', filmRef))) return NextResponse.json({ ok: true });
  if (!(await claimNotification(admin, ownerId, 'rating-reaction', me.id, 1))) return NextResponse.json({ ok: true });

  const myName = profiles.find((profile) => profile.id === me.id)?.display_name?.trim() || 'Een vriend';
  const rating = Number(ratingResult.data?.[0]?.rating);
  const score = Number.isFinite(rating) ? `je ${String(rating).replace('.', ',')}` : 'je cijfer';
  const sent = await sendPushToUser(admin, ownerId, {
    title: `${myName} reageerde met ${reaction.symbol}`,
    body: movieTitle ? `Op ${score} voor ${movieTitle}` : `Op ${score}`,
    url: '/?open=friends',
    tag: `rating-reaction-${me.id}`,
  });
  // Niets aangekomen (geen toestel met meldingen aan)? Dan telt hij niet als verstuurd.
  if (sent === 0) {
    await Promise.all([
      releaseNotification(admin, ownerId, 'rating-reaction-film', filmRef),
      releaseNotification(admin, ownerId, 'rating-reaction', me.id),
    ]);
  }
  return NextResponse.json({ ok: true });
}
