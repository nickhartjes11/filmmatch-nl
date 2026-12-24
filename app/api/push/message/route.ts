import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';
import { createAdminClient, pushIsConfigured, sendPushToUser } from '../../../../lib/push/send';

// Melding na een bericht in een gesprek. De tekst komt uit de database en niet uit het verzoek,
// en alleen de afzender van een net verstuurd bericht kan de melding laten sturen.
export const runtime = 'nodejs';

const MAX_AGE_MS = 5 * 60_000;

function shorten(text: string, max: number): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  const characters = Array.from(oneLine);
  return characters.length > max ? `${characters.slice(0, max - 1).join('')}…` : oneLine;
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ ok: false }, { status: 503 });
  const { data: userData } = await supabase.auth.getUser();
  const me = userData.user;
  if (!me) return NextResponse.json({ error: 'Niet ingelogd' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const messageId = body?.messageId;
  if (!Number.isSafeInteger(messageId) || messageId <= 0) return NextResponse.json({ error: 'Ongeldig verzoek' }, { status: 400 });
  const movieTitle = typeof body?.movieTitle === 'string' ? shorten(body.movieTitle, 80) : '';

  const admin = createAdminClient();
  if (!admin || !pushIsConfigured()) return NextResponse.json({ ok: false, reason: 'not-configured' });

  // Claimen en ophalen in één stap: zo gaat er per bericht nooit meer dan één melding uit.
  const { data: claimed } = await admin.from('fm_messages')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', messageId).eq('sender', me.id).is('notified_at', null)
    .gt('created_at', new Date(Date.now() - MAX_AGE_MS).toISOString())
    .select('recipient, movie_id, body');
  const message: { recipient: string; movie_id: number | string; body: string } | undefined = claimed?.[0];
  if (!message) return NextResponse.json({ ok: false });

  const [profilesResult, stateResult, blockResult] = await Promise.all([
    admin.from('profiles').select('id, display_name, notify_friends').in('id', [me.id, message.recipient]),
    admin.from('fm_chat_state').select('muted').eq('user_id', message.recipient).eq('friend_id', me.id).eq('movie_id', message.movie_id),
    admin.from('fm_blocks').select('blocker').eq('blocker', message.recipient).eq('blocked', me.id),
  ]);
  const profiles: Array<{ id: string; display_name: string | null; notify_friends: boolean | null }> = profilesResult.data ?? [];
  const wantsPush = profiles.find((profile) => profile.id === message.recipient)?.notify_friends !== false;
  if (!wantsPush || stateResult.data?.[0]?.muted || blockResult.data?.length) {
    return NextResponse.json({ ok: true });
  }

  const myName = profiles.find((profile) => profile.id === me.id)?.display_name?.trim() || 'Een vriend';
  await sendPushToUser(admin, message.recipient, {
    title: movieTitle ? `${myName} over ${movieTitle}` : `Bericht van ${myName}`,
    body: shorten(message.body, 160),
    url: `/?open=chat&met=${me.id}&film=${message.movie_id}`,
    tag: `chat-${me.id}-${message.movie_id}`,
    renotify: true,
  });
  // De afzender hoort niet of de ander meldingen aan heeft staan.
  return NextResponse.json({ ok: true });
}
