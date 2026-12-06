'use client';

import { useEffect, useState } from 'react';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import { useInstallApp, IosInstallDialog } from './InstallApp';

// Meldingen aanzetten op dit toestel en kiezen welke soorten je wilt.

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

type DeviceState = 'loading' | 'unsupported' | 'needs-install' | 'off' | 'on' | 'blocked';

export default function NotificationSettings({ className = '' }: { className?: string }) {
  const { standalone, ios } = useInstallApp();
  const [device, setDevice] = useState<DeviceState>('loading');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showIos, setShowIos] = useState(false);
  const [prefs, setPrefs] = useState({ notify_friends: true, notify_watchlist: true });

  // Wat is de status op dit toestel?
  useEffect(() => {
    let active = true;
    void (async () => {
      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
      if (!supported) {
        if (active) setDevice(ios && !standalone ? 'needs-install' : 'unsupported');
        return;
      }
      if (Notification.permission === 'denied') { if (active) setDevice('blocked'); return; }
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = registration && Notification.permission === 'granted' ? await syncSubscription(registration) : null;
      if (active) setDevice(subscription ? 'on' : 'off');
    })();
    return () => { active = false; };
  }, [ios, standalone]);

  // Je voorkeuren ophalen.
  useEffect(() => {
    void (async () => {
      const supabase = createSupabaseBrowserClient();
      const { data: userData } = await supabase?.auth.getUser() ?? { data: { user: null } };
      if (!supabase || !userData.user) return;
      const { data } = await supabase.from('profiles').select('notify_friends, notify_watchlist').eq('id', userData.user.id).maybeSingle();
      if (data) setPrefs({ notify_friends: data.notify_friends !== false, notify_watchlist: data.notify_watchlist !== false });
    })();
  }, []);

  const turnOn = async () => {
    setMessage('');
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey) { setMessage('Meldingen zijn nog niet ingesteld op de server.'); return; }
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setDevice(permission === 'denied' ? 'blocked' : 'off');
        return;
      }
      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription()
        ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(publicKey) as BufferSource });
      const response = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription }) });
      if (!response.ok) throw new Error();
      setDevice('on');
      setMessage('Meldingen staan aan op dit toestel. 🎉');
    } catch {
      setMessage('Meldingen aanzetten is niet gelukt. Probeer het opnieuw.');
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setMessage('');
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await fetch('/api/push/subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: subscription.endpoint }) });
        await subscription.unsubscribe();
      }
      setDevice('off');
      setMessage('Meldingen staan uit op dit toestel.');
    } finally {
      setBusy(false);
    }
  };

  const togglePref = async (key: 'notify_friends' | 'notify_watchlist') => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    const supabase = createSupabaseBrowserClient();
    const { data: userData } = await supabase?.auth.getUser() ?? { data: { user: null } };
    if (!supabase || !userData.user) return;
    const { error } = await supabase.from('profiles').update({ [key]: next[key] }).eq('id', userData.user.id);
    if (error) { setPrefs(prefs); setMessage('Opslaan is niet gelukt.'); }
  };

  if (device === 'loading') return null;

  const deviceText: Record<Exclude<DeviceState, 'loading'>, string> = {
    'unsupported': 'Deze browser ondersteunt geen meldingen. Gebruik FilmMatch als app op je telefoon.',
    'needs-install': 'Op iPhone werken meldingen alleen als FilmMatch op je beginscherm staat.',
    'off': 'Krijg een seintje bij vriendverzoeken en als een film van je watchlist op jouw dienst komt.',
    'on': 'Meldingen staan aan op dit toestel.',
    'blocked': 'Je hebt meldingen voor FilmMatch geblokkeerd. Zet ze weer aan in de instellingen van je telefoon of browser.',
  };

  const options: Array<{ key: 'notify_friends' | 'notify_watchlist'; label: string; hint: string }> = [
    { key: 'notify_friends', label: '👋 Vrienden', hint: 'Nieuwe vriendverzoeken en geaccepteerde verzoeken' },
    { key: 'notify_watchlist', label: '🍿 Watchlist', hint: 'Een film van je watchlist staat nu op jouw dienst' },
  ];

  return (
    <section aria-labelledby="notifications-title" className={className}>
      <div className="flex flex-wrap items-center gap-4">
        <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#102d46] text-3xl">🔔</span>
        <div className="min-w-0 flex-1">
          <h2 id="notifications-title" className="text-lg font-black tracking-tight">Meldingen</h2>
          <p className="text-sm text-sky-100/80">{deviceText[device]}</p>
        </div>
        {device === 'off' && <button type="button" disabled={busy} onClick={() => void turnOn()} className="rounded-full bg-rose-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-400 disabled:opacity-60">Meldingen aanzetten</button>}
        {device === 'on' && <button type="button" disabled={busy} onClick={() => void turnOff()} className="rounded-full border border-sky-200/25 px-4 py-2 text-xs font-bold text-sky-50 transition hover:bg-sky-200/15 disabled:opacity-60">Uitzetten</button>}
        {device === 'needs-install' && <button type="button" onClick={() => setShowIos(true)} className="rounded-full bg-rose-500 px-4 py-2 text-xs font-bold text-white">Zo werkt het</button>}
      </div>

      {device === 'on' && (
        <ul className="mt-4 space-y-2">
          {options.map((option) => (
            <li key={option.key}>
              <button type="button" role="switch" aria-checked={prefs[option.key]} onClick={() => void togglePref(option.key)} className="flex w-full items-center gap-3 rounded-xl bg-[#102d46] px-4 py-3 text-left">
                <span className="min-w-0 flex-1"><strong className="block text-sm">{option.label}</strong><span className="text-xs text-sky-100/75">{option.hint}</span></span>
                <span aria-hidden="true" className={'relative h-6 w-11 shrink-0 rounded-full transition ' + (prefs[option.key] ? 'bg-rose-500' : 'bg-sky-200/25')}>
                  <span className={'absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ' + (prefs[option.key] ? 'left-[1.375rem]' : 'left-0.5')} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {message && <p role="status" className="mt-3 text-sm text-sky-100/85">{message}</p>}
      {showIos && <IosInstallDialog onClose={() => setShowIos(false)} />}
    </section>
  );
}