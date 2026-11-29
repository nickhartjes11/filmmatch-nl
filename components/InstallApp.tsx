'use client';
 
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
 
// Alles rond "FilmMatch als app op je beginscherm" (PWA).
 
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
 
const DISMISS_KEY = 'filmmatch:install-banner-dismissed';
const PROMPT_EVENT = 'filmmatch:install-prompt';
let savedPrompt: BeforeInstallPromptEvent | null = null;
 
// Zet in de layout: registreert de service worker en bewaart de installatiemelding van Android/Chrome.
export function PwaSetup() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => { /* zonder service worker werkt de site gewoon */ });
    }
    const onPrompt = (event: Event) => {
      event.preventDefault();
      savedPrompt = event as BeforeInstallPromptEvent;
      window.dispatchEvent(new Event(PROMPT_EVENT));
    };
    const onInstalled = () => {
      savedPrompt = null;
      window.dispatchEvent(new Event(PROMPT_EVENT));
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  return null;
}
 
function detectIos() {
  const ua = navigator.userAgent;
  // iPadOS doet zich voor als Mac, maar heeft een touchscreen.
  return /iPhone|iPad|iPod/i.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}
 
function detectStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
 
export function useInstallApp() {
  const [state, setState] = useState({ ready: false, standalone: false, ios: false, canPrompt: false });
  useEffect(() => {
    const update = () => setState({ ready: true, standalone: detectStandalone(), ios: detectIos(), canPrompt: Boolean(savedPrompt) });
    update();
    window.addEventListener(PROMPT_EVENT, update);
    return () => window.removeEventListener(PROMPT_EVENT, update);
  }, []);
 
  const install = async (): Promise<'installed' | 'ios' | 'unavailable' | 'dismissed'> => {
    if (savedPrompt) {
      const prompt = savedPrompt;
      await prompt.prompt();
      const choice = await prompt.userChoice;
      savedPrompt = null;
      window.dispatchEvent(new Event(PROMPT_EVENT));
      return choice.outcome === 'accepted' ? 'installed' : 'dismissed';
    }
    return state.ios ? 'ios' : 'unavailable';
  };
 
  return { ...state, install };
}
 
// Uitleg voor iPhone en iPad: daar bestaat geen installatieknop, alleen "Zet op beginscherm".
export function IosInstallDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
 
  const steps = [
    { icon: '🧭', text: <>Open <strong>filmmatch.nl</strong> in <strong>Safari</strong>.</> },
    { icon: '⬆️', text: <>Tik op de <strong>deelknop</strong>: het vierkantje met de pijl omhoog, onderaan of bovenaan je scherm.</> },
    { icon: '➕', text: <>Scroll naar beneden en kies <strong>Zet op beginscherm</strong>.</> },
    { icon: '🍿', text: <>Tik op <strong>Voeg toe</strong>. FilmMatch staat nu tussen je apps!</> },
  ];
 
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="ios-install-title" className="w-full max-w-sm rounded-3xl border border-sky-200/20 bg-[#1b3b56] p-5 text-sky-50 shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="h-12 w-12 rounded-2xl" />
          <div>
            <h2 id="ios-install-title" className="text-lg font-black">FilmMatch op je iPhone</h2>
            <p className="text-xs text-sky-100/75">Klaar in 4 tikken</p>
          </div>
        </div>
        <ol className="mt-4 space-y-2.5">
          {steps.map((step, index) => (
            <li key={index} className="flex items-start gap-3 rounded-2xl bg-[#102d46] px-3 py-2.5 text-sm leading-snug">
              <span aria-hidden="true" className="text-xl leading-none">{step.icon}</span>
              <span><span className="mr-1 font-black text-rose-300">{index + 1}.</span>{step.text}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-sky-100/70">Let op: in de app log je één keer opnieuw in.</p>
        <button type="button" onClick={onClose} className="mt-4 w-full rounded-full bg-rose-500 py-3 text-sm font-bold text-white transition hover:bg-rose-400">Begrepen</button>
      </div>
    </div>,
    document.body
  );
}
 
// Banner op de startpagina, alleen op mobiel en alleen zolang je de app nog niet gebruikt.
export function InstallAppBanner() {
  const { ready, standalone, ios, canPrompt, install } = useInstallApp();
  const [dismissed, setDismissed] = useState(true);
  const [showIos, setShowIos] = useState(false);
  useEffect(() => {
    try { setDismissed(localStorage.getItem(DISMISS_KEY) === '1'); } catch { setDismissed(false); }
  }, []);
 
  if (!ready || standalone || dismissed || !(ios || canPrompt)) return null;
 
  const dismiss = () => {
    setDismissed(true);
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* geen opslag beschikbaar */ }
  };
  const onInstall = async () => {
    const result = await install();
    if (result === 'ios') setShowIos(true);
    if (result === 'installed') dismiss();
  };
 
  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl border border-sky-200/20 bg-gradient-to-r from-[#24577d] to-[#1b3b56] p-3 text-sm text-sky-50 md:hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
        <p className="min-w-0 flex-1 leading-snug"><strong className="block text-white">FilmMatch als app</strong>Zet hem op je beginscherm, dan open je hem met één tik.</p>
        <button type="button" onClick={() => void onInstall()} className="shrink-0 rounded-full bg-rose-500 px-3.5 py-2 text-xs font-bold text-white">Installeren</button>
        <button type="button" onClick={dismiss} aria-label="Melding sluiten" className="shrink-0 px-1 text-lg leading-none text-sky-100/70">×</button>
      </div>
      {showIos && <IosInstallDialog onClose={() => setShowIos(false)} />}
    </>
  );
}
 
// Vast blokje in je profielinstellingen, zodat je het altijd terugvindt.
export function InstallAppCard({ className = '' }: { className?: string }) {
  const { ready, standalone, ios, canPrompt, install } = useInstallApp();
  const [showIos, setShowIos] = useState(false);
  const [message, setMessage] = useState('');
  if (!ready) return null;
 
  const onInstall = async () => {
    setMessage('');
    const result = await install();
    if (result === 'ios') setShowIos(true);
    if (result === 'installed') setMessage('Gelukt! FilmMatch staat nu tussen je apps.');
    if (result === 'unavailable') setMessage('Open filmmatch.nl op je telefoon in Safari (iPhone) of Chrome (Android) om de app te installeren.');
  };
 
  return (
    <section aria-labelledby="install-app-title" className={className}>
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-14 w-14 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1">
          <h2 id="install-app-title" className="text-lg font-black tracking-tight">📲 FilmMatch als app</h2>
          <p className="text-sm text-sky-100/80">
            {standalone ? 'Je gebruikt FilmMatch al als app. Top!' : 'Zet FilmMatch op het beginscherm van je telefoon, dan open je hem met één tik.'}
          </p>
        </div>
        {!standalone && (
          <button type="button" onClick={() => void onInstall()} className="rounded-full bg-rose-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-400">
            {ios ? 'Zo werkt het' : canPrompt ? 'Installeren' : 'Hoe werkt het?'}
          </button>
        )}
      </div>
      {message && <p role="status" className="mt-3 text-sm text-sky-100/85">{message}</p>}
      {showIos && <IosInstallDialog onClose={() => setShowIos(false)} />}
    </section>
  );
}
 