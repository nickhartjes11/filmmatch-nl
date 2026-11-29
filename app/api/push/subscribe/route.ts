import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/push/send';
 
// Meldingen aan- of uitzetten voor dit toestel.
export const runtime = 'nodejs';
 
async function currentUserId(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}
 
export async function POST(request: Request) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: 'Niet ingelogd' }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: 'Meldingen zijn nog niet ingesteld' }, { status: 503 });
 
  const body = await request.json().catch(() => null);
  const endpoint = body?.subscription?.endpoint;
  const p256dh = body?.subscription?.keys?.p256dh;
  const auth = body?.subscription?.keys?.auth;
  if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || typeof p256dh !== 'string' || typeof auth !== 'string') {
    return NextResponse.json({ error: 'Ongeldig toestel' }, { status: 400 });
  }
 
  const { error } = await admin.from('push_subscriptions').upsert({ endpoint, user_id: userId, p256dh, auth }, { onConflict: 'endpoint' });
  if (error) return NextResponse.json({ error: 'Opslaan mislukt' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
 
export async function DELETE(request: Request) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: 'Niet ingelogd' }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ ok: true });
 
  const body = await request.json().catch(() => null);
  if (typeof body?.endpoint === 'string') {
    await admin.from('push_subscriptions').delete().eq('endpoint', body.endpoint).eq('user_id', userId);
  }
  return NextResponse.json({ ok: true });
}
 