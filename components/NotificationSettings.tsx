'use client';

import { useEffect, useState } from 'react';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import { readDeviceState, turnOnNotifications, type DeviceState } from '../lib/push/device';
import { useInstallApp, IosInstallDialog } from './InstallApp';
import Icon from './Icon';

// Meldingen aanzetten op dit toestel en kiezen welke soorten je wilt.

export default function NotificationSettings({ className = '' }: { className?: string }) {
  const { standalone, ios } = useInstallApp();
  const [device, setDevice] = useState<DeviceState | 'loading'>('loading');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showIos, setShowIos] = useState(false);
  const [prefs, setPrefs] = useState({ notify_friends: true, notify_watchlist: true });

  // Wat is de status op dit toestel?
  useEffect(() => {
    let active = true;
    void (async () => {
      const state = await readDeviceState({ ios, standalone });
      if (active) setDevice(state);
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
      setDevice(await turnOnNotifications(publicKey));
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

  const deviceText: Record<DeviceState, string> = {
    'unsupported': 'Deze browser ondersteunt geen meldingen. Gebruik FilmMatch als app op je telefoon.',
    'needs-install': 'Op iPhone werken meldingen alleen als FilmMatch op je beginscherm staat.',
    'off': 'Seintje bij vriendverzoeken, berichten en als een watchlist-film op jouw dienst komt.',
    'on': 'Meldingen staan aan op dit toestel.',
    'blocked': 'Je hebt meldingen voor FilmMatch geblokkeerd. Zet ze weer aan in de instellingen van je telefoon of browser.',
  };

  const options: Array<{ key: 'notify_friends' | 'notify_watchlist'; label: string; hint: string }> = [
    { key: 'notify_friends', label: 'Vrienden', hint: 'Vriendverzoeken en berichten van vrienden' },
    { key: 'notify_watchlist', label: 'Watchlist', hint: 'Een film van je watchlist staat nu op jouw dienst' },
  ];

  return (
    <section aria-labelledby="notifications-title" className={className}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#102d46] text-rose-300"><Icon name="bell" className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="notifications-title" className="text-base font-black tracking-tight">Meldingen</h2>
          <p className="text-sm leading-snug text-sky-100/80">{deviceText[device]}</p>
          {device === 'off' && <button type="button" disabled={busy} onClick={() => void turnOn()} className="mt-3 rounded-full bg-rose-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-400 disabled:opacity-60">Meldingen aanzetten</button>}
          {device === 'on' && <button type="button" disabled={busy} onClick={() => void turnOff()} className="mt-3 rounded-full border border-sky-200/25 px-4 py-2 text-xs font-bold text-sky-50 transition hover:bg-sky-200/15 disabled:opacity-60">Uitzetten</button>}
          {device === 'needs-install' && <button type="button" onClick={() => setShowIos(true)} className="mt-3 rounded-full bg-rose-500 px-4 py-2 text-xs font-bold text-white">Zo werkt het</button>}
        </div>
      </div>

      {device === 'on' && (
        <ul className="mt-3 space-y-2">
          {options.map((option) => (
            <li key={option.key}>
              <button type="button" role="switch" aria-checked={prefs[option.key]} onClick={() => void togglePref(option.key)} className="flex w-full items-center gap-3 rounded-xl bg-[#102d46] px-3 py-2.5 text-left">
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