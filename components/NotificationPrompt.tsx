'use client';

import { useEffect, useState } from 'react';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import { readDeviceState, turnOnNotifications } from '../lib/push/device';
import { mayAskAgain } from '../lib/push/promptTiming';
import { IosInstallDialog, useInstallApp } from './InstallApp';
import Icon from './Icon';

const DISMISS_KEY = 'filmmatch:notification-prompt-dismissed';

type Phase = 'hidden' | 'ask' | 'needs-install' | 'done' | 'blocked' | 'error';

// Vraagt om meldingen zodra iemand een film bewaart: dan is meteen duidelijk waar ze voor zijn.
// `request` gaat bij elke bewaarde film met één omhoog; 0 betekent nog niets bewaard.
// `topic` bepaalt waar het seintje over gaat: je watchlist, of een antwoord in een gesprek.
export default function NotificationPrompt({ request, userId, topic = 'watchlist' }: { request: number; userId: string; topic?: 'watchlist' | 'chat' }) {
  const { ready, standalone, ios } = useInstallApp();
  const [phase, setPhase] = useState<Phase>('hidden');
  const [busy, setBusy] = useState(false);
  const [showIos, setShowIos] = useState(false);

  useEffect(() => {
    if (!ready || request === 0 || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return;
    let lastDismissed: string | null = null;
    try { lastDismissed = localStorage.getItem(DISMISS_KEY); } catch { /* geen opslag beschikbaar */ }
    if (!mayAskAgain(lastDismissed, Date.now())) return;
    let active = true;
    readDeviceState({ ios, standalone }).then((device) => {
      if (!active) return;
      if (device === 'off') setPhase('ask');
      if (device === 'needs-install') setPhase('needs-install');
    }).catch(() => { /* dan vragen we het een andere keer */ });
    return () => { active = false; };
  }, [ready, request, ios, standalone]);

  // De bevestiging verdwijnt vanzelf.
  useEffect(() => {
    if (phase !== 'done') return;
    const timer = setTimeout(() => setPhase('hidden'), 5000);
    return () => clearTimeout(timer);
  }, [phase]);

  const dismiss = () => {
    setPhase('hidden');
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* geen opslag beschikbaar */ }
  };

  const accept = async () => {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey) return;
    setBusy(true);
    try {
      const result = await turnOnNotifications(publicKey);
      if (result === 'off') { dismiss(); return; }
      if (result === 'on') {
        // Wie hier ja zegt, wil dit soort meldingen, ook als die soort eerder was uitgezet.
        await createSupabaseBrowserClient()?.from('profiles').update(topic === 'chat' ? { notify_friends: true } : { notify_watchlist: true }).eq('id', userId);
      }
      setPhase(result === 'on' ? 'done' : 'blocked');
    } catch {
      setPhase('error');
    } finally {
      setBusy(false);
    }
  };

  if (showIos) return <IosInstallDialog onClose={() => { setShowIos(false); dismiss(); }} />;
  if (phase === 'hidden') return null;

  const asking = phase === 'ask' || phase === 'needs-install' || phase === 'error';
  const title = phase === 'done' ? 'Gelukt!' : phase === 'blocked' ? 'Meldingen staan uit' : 'Zullen we je een seintje geven?';
  const about = topic === 'chat' ? 'Je hoort het als een vriend je antwoordt.' : 'Je hoort het als een film van je watchlist op jouw streamingdienst komt.';
  const text: Record<Exclude<Phase, 'hidden'>, string> = {
    'ask': about,
    'needs-install': `${about} Op iPhone zet je FilmMatch daarvoor eerst op je beginscherm.`,
    'done': topic === 'chat' ? 'Je krijgt een seintje bij een nieuw bericht.' : 'Je hoort van ons als er nieuws is over je watchlist.',
    'blocked': 'Wil je ze toch? Zet meldingen voor FilmMatch aan in de instellingen van je telefoon of browser.',
    'error': 'Aanzetten is niet gelukt. Probeer het opnieuw.',
  };

  return (
    <section
      aria-labelledby="notification-prompt-title"
      className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[45] mx-auto max-w-sm rounded-3xl border border-sky-200/25 bg-[#1b3b56] p-4 text-sky-50 shadow-2xl md:inset-x-auto md:bottom-6 md:right-6"
    >
      <div role="status" className="flex items-start gap-3">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#102d46] text-rose-300"><Icon name="bell" className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="notification-prompt-title" className="text-base font-black tracking-tight text-white">{title}</h2>
          <p className="mt-0.5 text-sm leading-snug text-sky-100/85">{text[phase]}</p>
        </div>
      </div>
      {phase !== 'done' && (
        <div className="mt-3 flex gap-2">
          {asking && (
            <button type="button" disabled={busy} onClick={() => { if (phase === 'needs-install') setShowIos(true); else void accept(); }} className="min-h-11 flex-1 rounded-full bg-rose-500 px-4 text-sm font-bold text-white transition hover:bg-rose-400 disabled:opacity-60">
              {phase === 'needs-install' ? 'Zo werkt het' : phase === 'error' ? 'Opnieuw' : 'Ja, graag'}
            </button>
          )}
          <button type="button" disabled={busy} onClick={dismiss} className="min-h-11 flex-1 rounded-full border border-sky-200/25 px-4 text-sm font-bold text-sky-50 transition hover:bg-sky-200/15 disabled:opacity-60">
            {asking ? 'Nu niet' : 'Sluiten'}
          </button>
        </div>
      )}
    </section>
  );
}
