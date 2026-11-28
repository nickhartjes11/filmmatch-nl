'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import StreamingLogo from './StreamingLogo';
import OnboardingFilmPicker from './OnboardingFilmPicker';
import { canFinishTasteSelection, type OnboardingMovie, type MovieReaction } from '../lib/recommendations/onboardingCatalog';
import type { StreamingPlatform } from './types';

const onboardingGenres = ['Actie', 'Animatie', 'Avontuur', 'Documentaire', 'Drama', 'Familie', 'Fantasy', 'Horror', 'Komedie', 'Misdaad', 'Romantiek', 'Sciencefiction', 'Thriller'];

interface RegisterFlowProps {
  dislikedGenres: string[];
  onToggleDislikedGenre: (genre: string) => void;
  registerStep: 1 | 2 | 3 | 4 | 5;
  setRegisterStep: (step: 1 | 2 | 3 | 4 | 5) => void;
  displayName: string;
  setDisplayName: (val: string) => void;
  accountEmail: string;
  setAccountEmail: (val: string) => void;
  accountPassword: string;
  setAccountPassword: (val: string) => void;
  confirmPassword: string;
  setConfirmPassword: (val: string) => void;
  passwordsMatch: boolean;
  canCreateAccount: boolean;
  authError: string;
  authNotice: string;
  authLoading: boolean;
  supabaseConfigured: boolean;
  platforms: StreamingPlatform[];
  chosenPlatforms: string[];
  toggleRegisterPlatform: (name: string) => void;
  onboardingFavorites: OnboardingMovie[];
  selectedFavorites: number[];
  dislikedMovieIds: number[];
  unseenMovieIds: number[];
  savedTasteMovies?: OnboardingMovie[];
  onMovieReaction: (movie: OnboardingMovie, reaction: MovieReaction | null) => void;
  onMovieMetadata?: (movies: OnboardingMovie[]) => void;
  toggleFavorite: (id: number) => void;
  onSignUp: (e: FormEvent<HTMLFormElement>) => void;
  onCompleteOnboarding: () => void;
  onOpenDashboard: () => void;
  onCancel: () => void;
  // Al ingelogd (bijvoorbeeld na het bevestigen van je e-mail): dan is er geen accountstap.
  isLoggedIn?: boolean;
  // Account aangemaakt, wacht op bevestiging via e-mail.
  emailSent?: boolean;
  // "Ik heb mijn mail bevestigd": meteen controleren (bijvoorbeeld na bevestigen op je telefoon).
  onCheckConfirmed?: () => Promise<void>;
}

function RegistrationPasswordField({ label, value, onChange, hint }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  const inputId = useId();
  const hintId = inputId + '-hint';
  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-left text-sm font-medium text-sky-100">{label}</label>
      <div className="relative">
        <input id={inputId} type={visible ? 'text' : 'password'} autoComplete="new-password" minLength={8} required
          value={value} onChange={(event) => onChange(event.target.value)}
          aria-describedby={hint ? hintId : undefined}
          placeholder={label === 'Wachtwoord' ? 'Kies een wachtwoord' : 'Herhaal je wachtwoord'}
          className="fm-register-input min-h-12 w-full rounded-xl border border-sky-200/35 bg-[#133650]/80 py-3 pl-4 pr-12 text-base text-white outline-none transition placeholder:text-sky-100/60 focus:border-rose-300/60 focus:ring-2 focus:ring-rose-300/25" />
        <button type="button" onClick={() => setVisible((current) => !current)}
          aria-label={`${label === 'Wachtwoord' ? 'Wachtwoord' : 'Herhaald wachtwoord'} ${visible ? 'verbergen' : 'tonen'}`}
          aria-pressed={visible} aria-controls={inputId}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-sky-100/80 transition hover:text-white">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
            {visible && <path d="m3 3 18 18" />}
          </svg>
        </button>
      </div>
      {hint && <p id={hintId} className="text-xs leading-relaxed text-sky-100/80">{hint}</p>}
    </div>
  );
}

export default function RegisterFlow({
  dislikedGenres,
  onToggleDislikedGenre,
  registerStep,
  setRegisterStep,
  displayName,
  setDisplayName,
  accountEmail,
  setAccountEmail,
  accountPassword,
  setAccountPassword,
  confirmPassword,
  setConfirmPassword,
  passwordsMatch,
  canCreateAccount,
  authError,
  authNotice,
  authLoading,
  supabaseConfigured,
  platforms,
  chosenPlatforms,
  toggleRegisterPlatform,
  onboardingFavorites,
  selectedFavorites,
  dislikedMovieIds,
  unseenMovieIds,
  savedTasteMovies,
  onMovieReaction,
  onMovieMetadata,
  toggleFavorite,
  onSignUp,
  onCompleteOnboarding,
  onCancel,
  isLoggedIn = false,
  emailSent = false,
  onCheckConfirmed,
}: RegisterFlowProps) {
  const [checking, setChecking] = useState(false);
  // Elke nieuwe stap begint bovenaan (op telefoons stond je anders halverwege de pagina).
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [registerStep, emailSent]);
  // Nieuwe volgorde: eerst je smaak, dan pas een account. Ingelogd? Dan alleen de eerste twee stappen.
  const stepLabels = isLoggedIn ? ['Diensten', 'Films'] : ['Diensten', 'Films', 'Account'];
  // Stap 2 is klaar als alle startfilms een reactie hebben (❤️, ✕ of niet gezien) en je smaak duidelijk genoeg is.
  const reactedIds = new Set([...selectedFavorites, ...dislikedMovieIds, ...unseenMovieIds]);
  const filmsLeft = onboardingFavorites.filter((movie) => !reactedIds.has(movie.id)).length;
  const tasteReady = filmsLeft === 0 && canFinishTasteSelection(selectedFavorites, dislikedMovieIds);
  // Wat er nog nodig is in stap 2 (staat op de knop, zodat er geen extra balk nodig is).
  const likeCount = new Set(selectedFavorites).size;
  const judgedCount = new Set([...selectedFavorites, ...dislikedMovieIds]).size;
  const tasteHint = filmsLeft > 0 ? `Nog ${filmsLeft} ${filmsLeft === 1 ? 'film' : 'films'}`
    : judgedCount < 5 ? `Nog ${5 - judgedCount} keer ❤️ of ✕` : `Nog ${Math.max(1, 3 - likeCount)} keer ❤️`;
  const canContinue = registerStep === 1 ? chosenPlatforms.length > 0 : registerStep === 2 ? tasteReady : true;
  const next = () => setRegisterStep((registerStep + 1) as 1 | 2 | 3 | 4 | 5);
  const previous = () => setRegisterStep((registerStep - 1) as 1 | 2 | 3 | 4 | 5);
  return (
    <div className="fm-register relative isolate min-h-screen bg-[#173553] text-slate-100 selection:bg-rose-500 selection:text-white">
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#173553]" aria-hidden="true">
        <picture className="block h-full w-full">
          <source media="(max-width: 639px)" srcSet="/auth/cinema-mobile.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/auth/cinema-desktop.webp" alt="" fetchPriority="high" decoding="async" className="h-full w-full object-cover object-center" />
        </picture>
        <div className="absolute inset-0 bg-[#173553]/10" />
      </div>
      <main className="relative z-10 mx-auto flex min-h-[100svh] w-full max-w-7xl flex-col items-center justify-center px-4 pb-24 pt-8 sm:px-8 sm:pb-28 sm:pt-10">
        <header className="mb-6 w-full text-center">
          <div className="flex items-center justify-center gap-2.5 sm:gap-3">
            <span className="text-[38px] leading-none sm:text-5xl" aria-hidden="true">🍿</span>
            <h1 className="whitespace-nowrap text-[clamp(1.5rem,6vw,2.125rem)] font-black leading-none tracking-tight text-white">Film<span className="text-rose-400">Match</span>.nl</h1>
          </div>
          <p className="mt-2 text-xs font-medium text-sky-100 sm:text-sm">De juiste film voor vanavond</p>
          <svg viewBox="0 0 140 14" className="mx-auto mt-2 h-3 w-28 text-rose-400" fill="none" aria-hidden="true"><path d="M4 10Q70-4 136 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
        </header>
        <section aria-labelledby="fm-register-title" className={`w-full rounded-3xl border border-sky-200/25 bg-[#244d6d]/85 p-5 shadow-[0_20px_70px_rgba(5,24,42,.3)] backdrop-blur-md sm:p-8 ${registerStep === 2 ? 'max-w-6xl' : 'max-w-xl'}`}>
          <header className="mb-6">
            <ol className={`mx-auto mb-6 grid max-w-sm gap-2 ${isLoggedIn ? 'grid-cols-2' : 'grid-cols-3'}`} aria-label="Registratievoortgang">
              {stepLabels.map((label, index) => (
                <li key={label} aria-current={registerStep === index + 1 ? 'step' : undefined} className="min-w-0 text-center">
                  <span className={`block h-1.5 rounded-full ${registerStep >= index + 1 ? 'bg-rose-400' : 'bg-sky-100/15'}`} aria-hidden="true" />
                  <span className={`mt-2 block text-[10px] font-medium sm:text-xs ${registerStep === index + 1 ? 'text-white' : 'text-sky-100/75'}`}>
                    <span className="sr-only">Stap {index + 1}: </span>{label}
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-rose-200">Stap {registerStep} van {stepLabels.length}</p>
            <h2 id="fm-register-title" className="mt-2 text-center text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl">
              {registerStep === 1 && <><span aria-hidden="true">📺 </span>Waar kijk jij?</>}
              {registerStep === 2 && <><span aria-hidden="true">🎬 </span>Welke films passen bij jou?</>}
              {registerStep === 3 && (emailSent ? <><span aria-hidden="true">📬 </span>Check je mail</> : <><span aria-hidden="true">🍿 </span>Bewaar je smaak</>)}
            </h2>
          </header>

        <div className="min-w-0">
          {authError && <p role="alert" className="mb-5 rounded-lg border border-rose-300/20 bg-rose-300/10 px-3 py-2 text-xs text-rose-100">{authError}</p>}
          {authNotice && <p role="status" className="mb-5 rounded-lg border border-emerald-300/20 bg-emerald-300/10 px-3 py-2 text-xs text-emerald-100">{authNotice}</p>}

          {registerStep === 1 && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-sky-100 text-center">
                Kies de diensten waarop je een abonnement hebt. Je kunt dit later aanpassen.
              </p>

              <div className="grid grid-cols-2 gap-2.5 pt-2 sm:gap-3" role="group" aria-label="Jouw streamingdiensten">
                {platforms.map((p) => {
                  const active = chosenPlatforms.includes(p.name);
                  return (
                    <button
                      type="button"
                      key={p.name}
                      onClick={() => toggleRegisterPlatform(p.name)}
                      aria-pressed={active}
                      className={`min-h-16 w-full p-2.5 rounded-2xl border-2 transition flex items-center justify-between text-left sm:min-h-24 sm:p-4 ${
                        active
                          ? 'bg-sky-300/20 border-sky-200 text-white shadow-md shadow-sky-950/15'
                          : 'bg-[#173b57]/70 border-sky-200/20 text-sky-100/80 hover:border-sky-200/50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                        <StreamingLogo name={p.name} logoPath={p.logo_path} mark={p.mark} color={p.color} className="h-9 w-9 shrink-0 rounded-lg sm:h-12 sm:w-12 sm:rounded-xl" />
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold leading-tight sm:text-sm">{p.name}</span>
                          <span className="mt-1 hidden text-xs text-sky-100/80 sm:block">{active ? 'Geselecteerd' : 'Niet geselecteerd'}</span>
                        </span>
                      </div>
                      <div
                        className={`ml-1 w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-bold sm:ml-2 sm:h-7 sm:w-7 sm:text-sm ${
                          active ? 'bg-sky-200 text-[#173553]' : 'border border-sky-200/35 text-sky-100/60'
                        }`}
                      >
                        <span aria-hidden="true">{active ? '✓' : '−'}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div role="status" aria-live="polite" className="pt-1 text-center text-sm leading-relaxed text-sky-100">
                {chosenPlatforms.length > 0 ? (
                  <p>{chosenPlatforms.length} {chosenPlatforms.length === 1 ? 'dienst geselecteerd' : 'diensten geselecteerd'}</p>
                ) : (
                  <p>Kies minimaal één dienst om verder te gaan.</p>
                )}
              </div>
            </div>
          )}

          {registerStep === 2 && (
            <div className="space-y-6">
              <OnboardingFilmPicker movies={onboardingFavorites} savedMovies={savedTasteMovies} likedIds={selectedFavorites} dislikedIds={dislikedMovieIds} unseenIds={unseenMovieIds} onReact={onMovieReaction} onMetadata={onMovieMetadata} />
              <div className="mx-auto max-w-2xl space-y-3 border-t border-sky-200/20 pt-5">
                <p className="text-center text-sm font-semibold text-white"><span aria-hidden="true">🙅 </span>Genres die je liever overslaat <span className="font-normal text-sky-100/75">(mag je leeg laten)</span></p>
                <div role="group" aria-label="Genres die je minder vaak wilt zien" className="flex flex-wrap justify-center gap-2">
                  {[...new Set([...onboardingGenres, ...dislikedGenres])].map((genre) => {
                    const selected = dislikedGenres.includes(genre);
                    return (
                      <button key={genre} type="button" aria-pressed={selected} disabled={authLoading} onClick={() => onToggleDislikedGenre(genre)}
                        className="min-h-9 rounded-full border border-sky-100/30 bg-[#133650]/70 px-3.5 py-1.5 text-xs font-semibold text-sky-50 transition hover:border-sky-100/60 aria-pressed:border-rose-300 aria-pressed:bg-rose-300/20">
                        {selected && <span aria-hidden="true" className="mr-1">✓</span>}{genre}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {registerStep === 3 && !isLoggedIn && !emailSent && (
            <form onSubmit={onSignUp} aria-busy={authLoading} className="mx-auto max-w-md space-y-4">
              <p className="text-center text-sm leading-relaxed text-sky-100">
                Nog één stap: maak een account aan, dan bewaren we je smaak en staan je filmtips klaar.
              </p>
              <label className="block space-y-2 text-left text-sm font-medium text-sky-100">
                Gebruikersnaam
                <input
                  autoComplete="nickname"
                  placeholder="Hoe mogen we je noemen?"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="fm-register-input min-h-12 w-full rounded-xl border border-sky-200/35 bg-[#133650]/80 px-4 py-3 text-base text-white outline-none transition focus:ring-2 focus:ring-rose-300/25 focus:border-rose-300/60"
                />
              </label>
              <label className="block space-y-2 text-left text-sm font-medium text-sky-100">
                E-mailadres
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={accountEmail}
                  onChange={(e) => setAccountEmail(e.target.value)}
                  placeholder="jij@voorbeeld.nl"
                  className="fm-register-input min-h-12 w-full rounded-xl border border-sky-200/35 bg-[#133650]/80 px-4 py-3 text-base text-white outline-none transition focus:ring-2 focus:ring-rose-300/25 placeholder:text-sky-100/60 focus:border-rose-300/60"
                />
              </label>
              <RegistrationPasswordField label="Wachtwoord" value={accountPassword} onChange={setAccountPassword} hint="Minimaal 8 tekens." />
              <RegistrationPasswordField label="Herhaal wachtwoord" value={confirmPassword} onChange={setConfirmPassword} />
              {confirmPassword && !passwordsMatch && (
                <p role="status" className="text-xs text-rose-200">Wachtwoorden komen niet overeen.</p>
              )}
              <button
                type="submit"
                disabled={authLoading || !canCreateAccount}
                className="min-h-12 w-full rounded-full bg-rose-500 px-5 py-3 text-base font-bold text-white shadow-lg shadow-rose-950/20 transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {authLoading ? 'Account aanmaken…' : 'Account aanmaken en tips bekijken'}
              </button>
              {!supabaseConfigured && (
                <p className="text-center text-[10px] leading-relaxed text-amber-100/80">
                  Account aanmaken is tijdelijk niet beschikbaar. Probeer het later opnieuw.
                </p>
              )}
            </form>
          )}


          {registerStep === 3 && emailSent && (
            <div className="mx-auto max-w-md space-y-4 text-center">
              <p className="text-5xl" aria-hidden="true">📬</p>
              <p className="text-sm leading-relaxed text-sky-100">
                We hebben een mail gestuurd naar <strong className="text-white">{accountEmail}</strong>. Klik op de link in die mail, dan staan je filmtips meteen klaar.
              </p>
              <div className="rounded-xl border border-sky-200/25 bg-[#133650]/65 p-4 text-left text-xs leading-relaxed text-sky-100">
                <p><span aria-hidden="true">📱 </span>Bevestig je gerust op je telefoon. Deze pagina merkt het vanzelf en gaat dan verder met je filmtips.</p>
                <p className="mt-2"><span aria-hidden="true">🔎 </span>Geen mail gezien? Kijk ook even in je spam of ongewenste e-mail.</p>
              </div>
              {onCheckConfirmed && (
                <button
                  type="button"
                  disabled={checking}
                  onClick={async () => { setChecking(true); try { await onCheckConfirmed(); } finally { setChecking(false); } }}
                  className="min-h-12 w-full rounded-full bg-rose-500 px-5 py-3 text-base font-bold text-white shadow-lg shadow-rose-950/20 transition hover:bg-rose-400 disabled:cursor-wait disabled:opacity-60"
                >
                  {checking ? 'Even kijken…' : 'Ik heb mijn mail bevestigd →'}
                </button>
              )}
            </div>
          )}
        </div>

        {!(registerStep === 3 && emailSent) && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-sky-200/20 pt-4">
          {registerStep > 1 ? (
            <button onClick={previous} type="button" className="min-h-11 rounded-full px-3 py-2 text-sm font-semibold text-sky-100 transition hover:bg-white/10 hover:text-white">
              &larr; Vorige
            </button>
          ) : !isLoggedIn ? (
            <button onClick={onCancel} type="button" className="min-h-11 rounded-full px-3 py-2 text-sm font-semibold text-sky-100 transition hover:bg-white/10 hover:text-white">
              Annuleren
            </button>
          ) : <span />}

          {registerStep === 1 || (registerStep === 2 && !isLoggedIn) ? (
            <button
              disabled={!canContinue}
              onClick={next}
              type="button" className={`min-h-12 rounded-full px-6 py-3 text-sm font-bold transition ${canContinue ? 'bg-rose-500 text-white shadow-lg shadow-rose-950/20 hover:bg-rose-400' : 'cursor-not-allowed bg-sky-100/10 text-sky-100/45'}`}
            >
              {registerStep === 2 && !tasteReady ? tasteHint : 'Verder →'}
            </button>
          ) : registerStep === 2 && isLoggedIn ? (
            <button
              disabled={authLoading || !tasteReady}
              onClick={onCompleteOnboarding}
              type="button" className="min-h-12 rounded-full bg-rose-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-rose-950/20 transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {authLoading ? 'Profiel opslaan…' : tasteReady ? 'Bekijk mijn filmtips →' : tasteHint}
            </button>
          ) : null}
        </div>
        )}
        </section>
        <p className="mt-5 text-center text-[11px] font-medium text-sky-100/75">Jouw smaak. Jouw filmavond.</p>
      </main>
      <style jsx>{`
        .fm-register :global(button:focus-visible) { outline: 2px solid #fda4af; outline-offset: 3px; }
        .fm-register-input:-webkit-autofill,
        .fm-register-input:-webkit-autofill:hover,
        .fm-register-input:-webkit-autofill:focus {
          -webkit-text-fill-color: #fff;
          caret-color: #fff;
          -webkit-box-shadow: 0 0 0 1000px #193f5b inset;
          box-shadow: 0 0 0 1000px #193f5b inset;
        }
        @media (prefers-reduced-motion: reduce) {
          .fm-register :global(*) { transition: none; }
        }
      `}</style>
    </div>
  );
}