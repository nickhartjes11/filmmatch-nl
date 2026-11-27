'use client';

import { useMemo, useState, type ReactNode } from 'react';
import LibraryBannerArt from './LibraryBannerArt';
import { buildFriendInsights, MIN_SHARED_FOR_MATCH } from '../lib/friends/friendInsights';
import { avatarGradient, useFriendRatings } from '../lib/friends/useFriendData';

// "Mijn vrienden" gaat over mensen: wie je vrienden zijn, hoe goed jullie smaak past en hoe je
// nieuwe vrienden toevoegt. Wat vrienden gekeken hebben staat op "Vriendenactiviteit".
interface FriendsOverviewProps {
  currentUserName: string;
  friends: Array<{ id: string; display_name: string }>;
  myRatings: Record<number, number>;
  myStreamingServices: string[];
  onWatchTogether?: (friendId: string) => void;
  onShowFriendActivity: (friendId: string) => void;
  // Vriend zoeken en verzoeken.
  addFriendPanel: ReactNode;
}

const SITE_URL = 'https://www.filmmatch.nl';

const STEPS = [
  { emoji: '✉️', title: 'Nodig je vrienden uit', text: 'Stuur een uitnodiging via WhatsApp of zoek iemand op gebruikersnaam.', colors: 'from-rose-500/30 to-amber-400/20' },
  { emoji: '🎯', title: 'Ontdek jullie smaakmatch', text: 'Hoe meer films jullie allebei beoordelen, hoe beter je ziet of jullie dezelfde smaak hebben.', colors: 'from-sky-500/30 to-indigo-500/20' },
  { emoji: '🍿', title: 'Kies samen een film', text: 'Met Samen kijken vind je films die jullie allebei leuk vinden, op diensten die jullie allebei hebben.', colors: 'from-emerald-500/30 to-teal-400/20' },
];

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?';
}

function matchLabel(score: number): { text: string; colors: string } {
  if (score >= 85) return { text: 'Smaaktweeling 🎯', colors: 'bg-emerald-400 text-slate-950' };
  if (score >= 70) return { text: 'Veel dezelfde smaak', colors: 'bg-emerald-400 text-slate-950' };
  if (score >= 50) return { text: 'Soms eens, soms niet', colors: 'bg-amber-300 text-slate-950' };
  return { text: 'Tegenpolen 🙃', colors: 'bg-rose-500 text-white' };
}

export default function FriendsOverview({
  currentUserName,
  friends,
  myRatings,
  myStreamingServices,
  onWatchTogether,
  onShowFriendActivity,
  addFriendPanel,
}: FriendsOverviewProps) {
  const [inviteStatus, setInviteStatus] = useState('');
  const friendIds = useMemo(() => friends.map((friend) => friend.id), [friends]);
  const { rows, services, loading } = useFriendRatings(friendIds);
  const insights = useMemo(() => buildFriendInsights(rows, myRatings, friendIds), [rows, myRatings, friendIds]);

  const sortedFriends = [...friends].sort((a, b) =>
    (insights.get(b.id)?.tasteMatch ?? -1) - (insights.get(a.id)?.tasteMatch ?? -1) ||
    a.display_name.localeCompare(b.display_name, 'nl')
  );

  const invite = async () => {
    const text = `Ik gebruik FilmMatch om te kiezen welke film we kijken. Maak ook een account en voeg me toe, mijn gebruikersnaam is ${currentUserName}.`;
    setInviteStatus('');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'FilmMatch.nl', text, url: SITE_URL });
      } catch {
        // Gebruiker heeft het delen geannuleerd.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${SITE_URL}`);
      setInviteStatus('Uitnodiging gekopieerd. Plak hem in een bericht.');
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${SITE_URL}`)}`, '_blank', 'noopener,noreferrer');
    }
  };

  const copyUsername = async () => {
    try {
      await navigator.clipboard.writeText(currentUserName);
      setInviteStatus('Gebruikersnaam gekopieerd.');
    } catch {
      setInviteStatus(`Je gebruikersnaam is ${currentUserName}.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Vrolijke kop met foto */}
      <header className="relative isolate overflow-hidden rounded-3xl border border-sky-200/20 bg-gradient-to-br from-[#1d4a6e] via-[#173553] to-[#3b1d3f] px-5 py-7 sm:px-9 sm:py-9">
        <LibraryBannerArt src="/friends-cinema.png" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-10 -top-16 -z-10 h-56 w-56 rounded-full bg-rose-500/25 blur-3xl" />
        <div className="max-w-xl">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-rose-200">
            Mijn vrienden{friends.length ? ` · ${friends.length} ${friends.length === 1 ? 'vriend' : 'vrienden'}` : ''}
          </p>
          <h1 className="mt-2 text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl">
            Film kijken is leuker samen <span aria-hidden="true">🍿</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-sky-50 sm:text-base">
            Voeg vrienden toe, ontdek hoe goed jullie smaak overeenkomt en kies samen een film voor vanavond.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void invite()}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-rose-500 px-5 text-sm font-bold text-white shadow-lg shadow-rose-950/30 transition hover:bg-rose-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200"
            >
              <span aria-hidden="true">✉️</span> Nodig een vriend uit
            </button>
            <button
              type="button"
              onClick={() => void copyUsername()}
              title="Kopieer je gebruikersnaam"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 text-sm text-sky-50 backdrop-blur-md transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
            >
              Jouw naam: <strong className="text-white">{currentUserName}</strong> <span aria-hidden="true">📋</span>
            </button>
          </div>
          {inviteStatus && <p role="status" className="mt-2 text-xs text-emerald-200">{inviteStatus}</p>}
        </div>
      </header>

      {/* Vriend zoeken en verzoeken staan bovenaan: dat is het belangrijkste op deze pagina. */}
      {addFriendPanel}

      {friends.length > 0 && (
        <section aria-labelledby="vrienden-titel" className="space-y-3">
          <h2 id="vrienden-titel" className="flex items-baseline gap-2.5 text-lg font-bold tracking-tight text-white">
            Jouw vrienden <span className="text-xs font-normal text-slate-400">{friends.length}</span>
          </h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sortedFriends.map((friend) => {
              const insight = insights.get(friend.id);
              const name = friend.display_name.trim() || 'Vriend';
              const firstName = name.split(/\s+/)[0];
              const sharedServices = (services[friend.id] ?? []).filter((service) => myStreamingServices.includes(service));
              const label = insight?.tasteMatch != null ? matchLabel(insight.tasteMatch) : null;
              return (
                <li key={friend.id} className="overflow-hidden rounded-2xl border border-sky-200/20 bg-[#17354f]">
                  <div aria-hidden="true" className={`h-16 bg-gradient-to-r opacity-80 ${avatarGradient(friend.id)}`} />
                  <div className="-mt-9 px-4 pb-4 sm:px-5">
                    <span aria-hidden="true" className={`flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#17354f] bg-gradient-to-tr text-2xl font-black text-white ${avatarGradient(friend.id)}`}>
                      {initialOf(name)}
                    </span>
                    <p className="mt-2 truncate text-xl font-black text-white">{name}</p>
                    <p className="text-xs text-sky-100/75">{loading ? 'Gegevens laden…' : `${insight?.ratedCount ?? 0} films beoordeeld`}</p>

                    <div className="mt-4 space-y-2.5 text-sm text-sky-50">
                      {loading ? null : insight && insight.tasteMatch !== null && label ? (
                        <div>
                          <p className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-3 py-1 text-base font-black ${label.colors}`}>{insight.tasteMatch}%</span>
                            <strong className="text-white">{label.text}</strong>
                          </p>
                          <p className="mt-1 text-xs text-sky-100/70">Op basis van {insight.sharedCount} films die jullie allebei beoordeelden.</p>
                        </div>
                      ) : (
                        <p className="text-sky-100/80">
                          <span aria-hidden="true">🎯 </span>
                          Jullie smaakmatch verschijnt zodra jullie {MIN_SHARED_FOR_MATCH} dezelfde films hebben beoordeeld
                          {insight ? ` (nu ${insight.sharedCount})` : ''}.
                        </p>
                      )}
                      <p className="text-xs text-sky-100/85">
                        <span aria-hidden="true">📺 </span>
                        {sharedServices.length
                          ? <>Jullie hebben allebei <strong className="text-white">{sharedServices.join(', ')}</strong></>
                          : 'Jullie hebben geen streamingdienst gemeen'}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {onWatchTogether && (
                        <button type="button" onClick={() => onWatchTogether(friend.id)} className="rounded-full bg-rose-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200">
                          Samen kijken
                        </button>
                      )}
                      <button type="button" onClick={() => onShowFriendActivity(friend.id)} className="rounded-full border border-sky-200/30 px-4 py-2 text-sm font-semibold text-sky-50 transition hover:bg-sky-200/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">
                        Bekijk wat {firstName} kijkt
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Uitleg met illustraties zolang je nog weinig vrienden hebt. */}
      {friends.length < 3 && (
        <section aria-labelledby="stappen-titel" className="relative isolate overflow-hidden rounded-3xl border border-sky-200/20 bg-[#10283e] p-5 sm:p-8">
          <picture aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20">
            <source media="(max-width: 639px)" srcSet="/auth/cinema-mobile.webp" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/auth/cinema-desktop.webp" alt="" loading="lazy" className="h-full w-full object-cover opacity-30" />
          </picture>
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-[#10283e]/70 to-[#10283e]/95" />
          <h2 id="stappen-titel" className="text-center text-xl font-black tracking-tight text-white sm:text-2xl">
            {friends.length ? 'Hoe meer vrienden, hoe leuker' : 'Zo werkt FilmMatch met vrienden'}
          </h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className={`rounded-2xl border border-white/10 bg-gradient-to-br ${step.colors} p-5 backdrop-blur-sm`}>
                <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 text-3xl shadow-inner">{step.emoji}</span>
                <p className="mt-4 text-xs font-bold uppercase tracking-wider text-sky-100/80">Stap {index + 1}</p>
                <h3 className="mt-1 text-lg font-bold text-white">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-sky-50">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
 