// Meldingen op dit toestel: status opvragen en aanzetten.
// Gebruikt door de instellingen in het profiel en de vraag na het bewaren van een film.

export type DeviceState = 'unsupported' | 'needs-install' | 'off' | 'on' | 'blocked';

function base64ToBytes(base64: string): Uint8Array {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const bytes = new Uint8Array(a);
  return bytes.length === b.length && bytes.every((value, index) => value === b[index]);
}

// Meldt dit toestel (opnieuw) aan bij de server. Zo blijft het werken na opnieuw inloggen,
// als de server het toestel kwijt is of als de sleutel van de server is veranderd.
async function syncSubscription(registration: ServiceWorkerRegistration): Promise<PushSubscription | null> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription || !publicKey) return subscription;
  try {
    const key = base64ToBytes(publicKey);
    if (!sameKey(subscription.options.applicationServerKey, key)) {
      await subscription.unsubscribe();
      subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key as BufferSource });
    }
    await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription }) });
  } catch { /* volgende keer opnieuw */ }
  return subscription;
}

// Op iPhone werken meldingen alleen in de app op het beginscherm.
export async function readDeviceState({ ios, standalone }: { ios: boolean; standalone: boolean }): Promise<DeviceState> {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) return ios && !standalone ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = registration && Notification.permission === 'granted' ? await syncSubscription(registration) : null;
  return subscription ? 'on' : 'off';
}

// Vraagt toestemming en meldt dit toestel aan. Gooit een fout als het aanmelden mislukt.
export async function turnOnNotifications(publicKey: string): Promise<'on' | 'off' | 'blocked'> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription()
    ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(publicKey) as BufferSource });
  const response = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription }) });
  if (!response.ok) throw new Error('Aanmelden voor meldingen mislukt');
  return 'on';
}
