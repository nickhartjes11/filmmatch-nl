import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';
import { claimNotification, createAdminClient, pushIsConfigured, releaseNotification, sendPushToUser } from '../../../../lib/push/send';
 
// Melding na een vriendverzoek of een geaccepteerd verzoek.
// De server controleert zelf of het verzoek of de vriendschap echt bestaat, zodat niemand zomaar meldingen kan sturen.
export const runtime = 'nodejs';
 
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 
export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ ok: false }, { status: 503 });
  const { data: userData } = await supabase.auth.getUser();
  const me = userData.user;
  if (!me) return NextResponse.json({ error: 'Niet ingelogd' }, { status: 401 });
 
  const body = await request.json().catch(() => null);
  const event = body?.event;
  const otherId = body?.otherId;
  if ((event !== 'request' && event !== 'accepted') || typeof otherId !== 'string' || !UUID_PATTERN.test(otherId) || otherId === me.id) {
    return NextResponse.json({ error: 'Ongeldig verzoek' }, { status: 400 });
  }
 
  // Bestaat dit verzoek of deze vriendschap echt? We vragen het op als de ingelogde gebruiker zelf.
  if (event === 'request') {
    const { data } = await supabase.rpc('fm_friend_requests');
    const requests: Array<{ person_id: string; incoming: boolean }> = data ?? [];
    if (!requests.some((item) => item.person_id === otherId && !item.incoming)) return NextResponse.json({ ok: false });
  } else {
    const { data } = await supabase.rpc('fm_mutual_friends');
    const friends: Array<{ id: string }> = data ?? [];
    if (!friends.some((friend) => friend.id === otherId)) return NextResponse.json({ ok: false });
  }
 
  const admin = createAdminClient();
  if (!admin || !pushIsConfigured()) return NextResponse.json({ ok: false, reason: 'not-configured' });
 
  const { data: profiles } = await admin.from('profiles').select('id, display_name, notify_friends').in('id', [me.id, otherId]);
  const rows: Array<{ id: string; display_name: string | null; notify_friends: boolean | null }> = profiles ?? [];
  const recipient = rows.find((row) => row.id === otherId);
  const myName = rows.find((row) => row.id === me.id)?.display_name?.trim() || 'Iemand';
  if (recipient?.notify_friends === false) return NextResponse.json({ ok: true, sent: 0, reason: 'turned-off' });
 
  // Geen spam: hetzelfde vriendverzoek hooguit één keer per dag, een acceptatie maar één keer.
  const kind = event === 'request' ? 'friend-request' : 'friend-accepted';
  if (!(await claimNotification(admin, otherId, kind, me.id, event === 'request' ? 24 : undefined))) {
    return NextResponse.json({ ok: true, sent: 0, reason: 'already-sent' });
  }
 
  const sent = await sendPushToUser(admin, otherId, event === 'request'
    ? { title: '👋 Nieuw vriendverzoek', body: `${myName} wil je vriend worden op FilmMatch.`, url: '/?open=friends', tag: `friend-request-${me.id}` }
    : { title: '✅ Vriendverzoek geaccepteerd', body: `${myName} en jij zijn nu vrienden. Bekijk jullie smaakmatch!`, url: '/?open=friends', tag: `friend-accepted-${me.id}` });
 
  // Niets aangekomen (nog geen toestel met meldingen aan)? Dan telt hij niet als verstuurd.
  if (sent === 0) {
    await releaseNotification(admin, otherId, kind, me.id);
    return NextResponse.json({ ok: true, sent: 0, reason: 'no-devices' });
  }
  return NextResponse.json({ ok: true, sent });
}
 