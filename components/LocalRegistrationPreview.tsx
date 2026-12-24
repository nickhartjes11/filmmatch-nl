'use client';

// Alleen lokaal (npm run dev): de registratie bekijken zonder account, via /?preview=register&step=1.
import { useState } from 'react';
import RegisterFlow from './RegisterFlow';
import { ONBOARDING_MOVIES, type MovieReaction, type OnboardingMovie } from '../lib/recommendations/onboardingCatalog';
import { FIVE_PLATFORMS } from '../lib/filmmatch/catalog';

export default function LocalRegistrationPreview({ initialStep }: { initialStep: 1 | 2 | 3 | 4 | 5 }) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(initialStep);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [services, setServices] = useState<string[]>(['Netflix', 'Prime Video', 'Disney+']);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [negatives, setNegatives] = useState<number[]>([]);
  const [unseen, setUnseen] = useState<number[]>([]);
  const [details, setDetails] = useState<Record<number, OnboardingMovie>>({});
  const remember = (items: OnboardingMovie[]) => setDetails((current) => ({ ...current, ...Object.fromEntries(items.map((movie) => [movie.id, movie])) }));
  const reactToMovie = (movie: OnboardingMovie, reaction: MovieReaction | null) => {
    remember([movie]);
    setFavorites((ids) => [...ids.filter((id) => id !== movie.id), ...(reaction === 'like' ? [movie.id] : [])]);
    setNegatives((ids) => [...ids.filter((id) => id !== movie.id), ...(reaction === 'dislike' ? [movie.id] : [])]);
    setUnseen((ids) => [...ids.filter((id) => id !== movie.id), ...(reaction === 'unseen' ? [movie.id] : [])]);
  };
  const changeStep = (next: 1 | 2 | 3 | 4 | 5) => {
    setStep(next);
    const url = new URL(window.location.href);
    url.searchParams.set('preview', 'register');
    url.searchParams.set('step', String(next));
    window.history.replaceState(null, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  const leavePreview = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('preview');
    url.searchParams.delete('step');
    window.location.assign(url.toString());
  };
  const matching = password.length > 0 && password === confirmation;
  return (
    <div className="min-h-screen bg-[#173553] text-white">
      <nav aria-label="Lokale registratiepreview" className="relative z-50 flex flex-wrap items-center justify-center gap-2 border-b border-sky-200/25 bg-[#173553] px-4 py-3">
        <p className="w-full text-center text-xs text-sky-100">Lokale preview — geen account- of profielgegevens opgeslagen</p>
        <button type="button" disabled={step === 1} onClick={() => changeStep((step - 1) as 1 | 2 | 3 | 4 | 5)} className="min-h-11 rounded-full border border-sky-200/30 px-3 text-sm disabled:opacity-40">← Vorige</button>
        {[1, 2, 3].map((number) => (
          <button key={number} type="button" aria-label={`Bekijk stap ${number}`} aria-pressed={step === number} onClick={() => changeStep(number as 1 | 2 | 3 | 4 | 5)} className={`h-11 w-11 rounded-full text-sm font-semibold ${step === number ? 'bg-rose-500 text-white' : 'bg-sky-100/10 text-sky-100'}`}>{number}</button>
        ))}
        <button type="button" disabled={step === 3} onClick={() => changeStep((step + 1) as 1 | 2 | 3 | 4 | 5)} className="min-h-11 rounded-full border border-sky-200/30 px-3 text-sm disabled:opacity-40">Volgende →</button>
        <button type="button" onClick={leavePreview} className="min-h-11 rounded-full px-3 text-xs text-sky-100 underline underline-offset-4">Preview sluiten</button>
      </nav>
      <RegisterFlow
        registerStep={step}
        setRegisterStep={changeStep}
        displayName={name}
        setDisplayName={setName}
        avatarId={avatar}
        setAvatarId={setAvatar}
        accountEmail={email}
        setAccountEmail={setEmail}
        accountPassword={password}
        setAccountPassword={setPassword}
        confirmPassword={confirmation}
        setConfirmPassword={setConfirmation}
        passwordsMatch={matching}
        canCreateAccount={Boolean(name.trim() && email.trim() && password.length >= 8 && matching)}
        authError=""
        authNotice=""
        authLoading={false}
        supabaseConfigured={true}
        platforms={FIVE_PLATFORMS}
        chosenPlatforms={services}
        toggleRegisterPlatform={(platform) => setServices((current) => current.includes(platform) ? current.filter((item) => item !== platform) : [...current, platform])}
        onboardingFavorites={ONBOARDING_MOVIES}
        selectedFavorites={favorites}
        dislikedMovieIds={negatives}
        unseenMovieIds={unseen}
        savedTasteMovies={Object.values(details)}
        onMovieReaction={reactToMovie}
        onMovieMetadata={remember}
        toggleFavorite={(id) => setFavorites((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])}
        onSignUp={(event) => { event.preventDefault(); leavePreview(); }}
        onCompleteOnboarding={leavePreview}
        onOpenDashboard={leavePreview}
        onCancel={leavePreview}
      />
    </div>
  );
}
