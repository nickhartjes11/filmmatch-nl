'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import SiteFooter from '../../components/SiteFooter';
import { createSupabaseBrowserClient } from '../../lib/supabase/client';

type Status = 'checking' | 'ready' | 'expired' | 'saving' | 'done';

const inputClass =
  'min-h-12 w-full rounded-xl border border-sky-200/35 bg-[#133650]/80 px-4 py-3 text-base text-white shadow-inner outline-none transition placeholder:text-sky-100/70 focus:border-rose-300 focus:ring-2 focus:ring-rose-300/25';

export default function PasswordResetPage() {
  const [status, setStatus] = useState<Status>('checking');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const passwordId = useId();
  const confirmationId = useId();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('status') === 'verlopen') {
      setStatus('expired');
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setStatus('expired');
      return;
    }
    // De herstellink heeft via /auth/callback al een sessie aangemaakt.
    supabase.auth.getUser().then(({ data }) => setStatus(data.user ? 'ready' : 'expired'));
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Je wachtwoord moet minimaal 8 tekens lang zijn.');
      return;
    }
    if (password !== confirmation) {
      setError('De wachtwoorden zijn niet hetzelfde.');
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setStatus('saving');
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setStatus('ready');
      setError(
        updateError.code === 'same_password'
          ? 'Kies een ander wachtwoord dan je oude.'
          : 'Je wachtwoord kon niet worden opgeslagen. Probeer het opnieuw.'
      );
      return;
    }
    setStatus('done');
  };

  return (
    <div className="relative isolate flex min-h-screen flex-col bg-[#173553] text-slate-100">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <picture className="block h-full w-full">
          <source media="(max-width: 639px)" srcSet="/auth/cinema-mobile.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/auth/cinema-desktop.webp" alt="" decoding="async" className="h-full w-full object-cover object-center" />
        </picture>
      </div>

      <main className="mx-auto flex w-full max-w-[440px] min-h-[100svh] flex-col items-center justify-center px-4 py-10">
        <Link href="/" className="mb-6 flex items-center gap-2.5 rounded-xl px-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-300">
          <span className="text-4xl leading-none" aria-hidden="true">🍿</span>
          <span className="text-2xl font-black tracking-tight text-white">
            Film<span className="text-rose-400">Match</span>.nl
          </span>
        </Link>

        <section className="w-full rounded-[24px] border border-sky-200/25 bg-[#244d6d]/80 p-5 shadow-[0_20px_70px_rgba(5,24,42,.3)] backdrop-blur-md sm:p-8">
          <h1 className="text-center text-[1.75rem] font-black leading-tight tracking-tight text-white sm:text-3xl">
            Nieuw wachtwoord
          </h1>

          {status === 'checking' && (
            <p role="status" className="mt-4 text-center text-sm text-sky-100">Link controleren…</p>
          )}

          {status === 'expired' && (
            <div className="mt-4 text-center">
              <p className="text-sm leading-relaxed text-sky-50">
                Deze link is verlopen of al gebruikt. Vraag op het inlogscherm een nieuwe herstellink aan via &ldquo;Wachtwoord vergeten?&rdquo;.
              </p>
              <Link href="/" className="mt-5 inline-flex min-h-12 items-center rounded-full bg-rose-500 px-6 font-bold text-white transition hover:bg-rose-400">
                Naar FilmMatch
              </Link>
            </div>
          )}

          {status === 'done' && (
            <div className="mt-4 text-center">
              <p role="status" className="rounded-xl border border-emerald-200/30 bg-emerald-950/45 px-3 py-3 text-sm text-emerald-100">
                Je wachtwoord is gewijzigd. Je bent ingelogd.
              </p>
              <button type="button" onClick={() => window.location.assign('/')} className="mt-5 inline-flex min-h-12 items-center rounded-full bg-rose-500 px-6 font-bold text-white transition hover:bg-rose-400">
                Naar mijn films →
              </button>
            </div>
          )}

          {(status === 'ready' || status === 'saving') && (
            <form onSubmit={handleSubmit} aria-busy={status === 'saving'} className="mt-5 space-y-4">
              <p className="text-center text-sm text-sky-100">Kies een nieuw wachtwoord van minimaal 8 tekens.</p>
              {error && <p role="alert" className="rounded-xl border border-rose-200/35 bg-rose-950/50 px-3 py-2.5 text-sm text-rose-100">{error}</p>}
              <div>
                <label htmlFor={passwordId} className="sr-only">Nieuw wachtwoord</label>
                <input id={passwordId} type="password" autoComplete="new-password" required minLength={8} value={password}
                  onChange={(event) => setPassword(event.target.value)} placeholder="Nieuw wachtwoord" className={inputClass} />
              </div>
              <div>
                <label htmlFor={confirmationId} className="sr-only">Herhaal nieuw wachtwoord</label>
                <input id={confirmationId} type="password" autoComplete="new-password" required minLength={8} value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)} placeholder="Herhaal nieuw wachtwoord" className={inputClass} />
              </div>
              <button type="submit" disabled={status === 'saving'}
                className="flex min-h-12 w-full items-center justify-center rounded-full bg-rose-500 px-5 py-3 text-base font-bold text-white shadow-lg shadow-rose-950/20 transition hover:bg-rose-400 disabled:cursor-wait disabled:opacity-60">
                {status === 'saving' ? 'Opslaan…' : 'Wachtwoord opslaan'}
              </button>
            </form>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
 