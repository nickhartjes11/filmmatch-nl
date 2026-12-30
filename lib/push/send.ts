import * as webpush from 'web-push';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Pushmeldingen versturen vanaf de server.
// Nodig in Vercel: NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY en SUPABASE_SERVICE_ROLE_KEY.

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  // Ook een geluid of trilling als er al een melding met dezelfde tag staat.
  renotify?: boolean;
}

let configured = false;

export function pushIsConfigured(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  if (!configured) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:info@filmmatch.nl', publicKey, privateKey);
    configured = true;
  }
  return true;
}

export function createAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

// Zet een melding in het logboek. Geeft false terug als deze melding al verstuurd is.
// Met cooldownHours mag dezelfde melding na die tijd opnieuw (bijv. een nieuw vriendverzoek na intrekken).
export async function claimNotification(admin: SupabaseClient, recipient: string, kind: string, ref: string, cooldownHours?: number): Promise<boolean> {
  const { error } = await admin.from('push_log').insert({ recipient, kind, ref });
  if (!error) return true;
  if (!cooldownHours) return false;
  const cutoff = new Date(Date.now() - cooldownHours * 3600_000).toISOString();
  const { data } = await admin.from('push_log').update({ sent_at: new Date().toISOString() })
    .eq('recipient', recipient).eq('kind', kind).eq('ref', ref).lt('sent_at', cutoff).select('ref');
  return Boolean(data?.length);
}

// Haalt een melding weer uit het logboek, bijv. als er geen enkel toestel was om hem naar te sturen.
export async function releaseNotification(admin: SupabaseClient, recipient: string, kind: string, ref: string): Promise<void> {
  await admin.from('push_log').delete().eq('recipient', recipient).eq('kind', kind).eq('ref', ref);
}

// Stuurt een melding naar alle toestellen van één gebruiker. Verlopen toestellen worden opgeruimd.
// ttlSeconds: hoelang de melding nog bezorgd mag worden als het toestel uit staat (standaard een dag).
export async function sendPushToUser(admin: SupabaseClient, userId: string, payload: PushPayload, ttlSeconds = 60 * 60 * 24): Promise<number> {
  if (!pushIsConfigured()) return 0;
  const { data } = await admin.from('push_subscriptions').select('endpoint, p256dh, auth').eq('user_id', userId);
  const subscriptions: Array<{ endpoint: string; p256dh: string; auth: string }> = data ?? [];
  let sent = 0;
  await Promise.all(subscriptions.map(async (subscription) => {
    try {
      await webpush.sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        JSON.stringify(payload),
        { TTL: ttlSeconds }
      );
      sent += 1;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await admin.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
      } else {
        console.warn('Pushmelding mislukt:', status ?? error);
      }
    }
  }));
  return sent;
}