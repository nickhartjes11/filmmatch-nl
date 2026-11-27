'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import LibraryBannerArt from './LibraryBannerArt';
import { MovieCard } from './MovieGrid';
import type { FriendActivityItem, Movie } from './types';
import { calculateMatchScore, type MatchPreferences } from '../lib/recommendations/matchScore';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import {
  buildDisagreements,
  buildFriendInsights,
  buildFriendPicks,
  MIN_SHARED_FOR_MATCH,
  type FriendRatingRow,
} from '../lib/friends/friendInsights';

interface FriendsOverviewProps {
  currentUserName: string;
  friends: Array<{ id: string; display_name: string }>;
  myRatings: Record<number, number>;
  myWatchedIds: number[];
  myWatchlistIds: number[];
  myStreamingServices: string[];
  allMovies: Movie[];
  matchPreferences?: MatchPreferences;
  recentActivities: FriendActivityItem[];
  onShowAllActivity: () => void;
  onWatchTogether?: (friendId: string) => void;
  onToggleWatchlist: (movie: Movie) => void;
  onToggleWatched?: (movie: Movie) => void;
  // Toon een film groot bovenaan, met het cijfer van de vriend erbij.
  // movie is null als we de filmgegevens nog niet hebben; dan haalt de pagina ze zelf op.
  onOpenMovie: (item: FriendActivityItem, movie: Movie | null) => void;
  // Vriend toevoegen en verzoeken.
  sidePanel: ReactNode;
  // Verberg de banner als er al een film groot bovenaan staat.
  hideBanner?: boolean;
}

const AVATAR_GRADIENTS = [
  'from-sky-500 to-indigo-600',
  'from-rose-500 to-amber-500',
  'from-emerald-500 to-teal-600',
  'from-violet-500 to-fuchsia-600',
  'from-orange-500 to-rose-600',
];
const SITE_URL = 'https://www.filmmatch.nl';

function avatarGradient(id: string): string {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?';
}

function formatRating(rating: number): string {
  return String(Math.round(rating * 10) / 10).replace('.', ',');
}

function timeAgo(createdAt: string | null): string {
  const time = Date.parse(createdAt || '');
  if (!Number.isFinite(time)) return '';
  const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
  if (minutes < 60) return 'zojuist';
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} uur geleden`;
  const days = Math.floor(minutes / (24 * 60));
  if (days === 1) return 'gisteren';
  if (days < 30) return `${days} dagen geleden`;
  return new Date(time).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });
}

function matchColors(score: number): string {
  if (score >= 75) return 'bg-emerald-400 text-slate-950';
  if (score >= 50) return 'bg-amber-300 text-slate-950';
  return 'bg-rose-500 text-white';
}

function Poster({ movie, className = '' }: { movie?: Movie; className?: string }) {
  return movie?.poster_path ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`https://image.tmdb.org/t/p/w185${movie.poster_path}`} alt="" loading="lazy" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <div className={`flex h-full w-full items-center justify-center bg-[#10283e] text-lg ${className}`} aria-hidden="true">🎬</div>
  );
}

export default function FriendsOverview({
  currentUserName,
  friends,
  myRatings,
  myWatchedIds,
  myWatchlistIds,
  myStreamingServices,
  allMovies,
  matchPreferences,
  recentActivities,
  onShowAllActivity,
  onWatchTogether,
  onToggleWatchlist,
  onToggleWatched,
  onOpenMovie,
  sidePanel,
  hideBanner = false,
}: FriendsOverviewProps) {
  const [rows, setRows] = useState<FriendRatingRow[]>([]);
  const [services, setServices] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [metadata, setMetadata] = useState<Record<number, Movie>>({});
  const [inviteStatus, setInviteStatus] = useState('');
  const requestedIds = useRef(new Set<number>());

  const friendKey = friends.map((friend) => friend.id).sort().join(',');
  const namesById = useMemo(() => new Map(friends.map((friend) => [friend.id, friend.display_name.trim() || 'Vriend'])), [friends]);
  const moviesById = useMemo(() => new Map(allMovies.map((movie) => [movie.id, movie])), [allMovies]);
  const movieFor = (id: number): Movie | undefined => metadata[id] ?? moviesById.get(id);

  // 1. Cijfers en streamingdiensten van alle vrienden ophalen.
  useEffect(() => {
    if (!friendKey) {
      setRows([]);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void (async () => {
      try {
        const supabase = createSupabaseBrowserClient();
        if (!supabase) return;
        const ids = friendKey.split(',');
        const [ratingsResult, profilesResult] = await Promise.all([
          supabase.from('movie_ratings').select('user_id, movie_id, rating, created_at').in('user_id', ids).order('created_at', { ascending: false }).limit(2000),
          supabase.from('profiles').select('id, streaming_services').in('id', ids),
        ]);
        if (!active) return;
        const ratingRows: Array<{ user_id: string; movie_id: number | string; rating: number | string; created_at: string | null }> = ratingsResult.data ?? [];
        setRows(ratingRows.map((row) => ({ user_id: row.user_id, movie_id: Number(row.movie_id), rating: Number(row.rating), created_at: row.created_at ?? null })));
        const profiles: Array<{ id: string; streaming_services: string[] | null }> = profilesResult.data ?? [];
        setServices(Object.fromEntries(profiles.map((profile) => [profile.id, Array.isArray(profile.streaming_services) ? profile.streaming_services : []])));
      } catch {
        // Zonder deze gegevens tonen we de vrienden gewoon met minder details.
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [friendKey]);

  // 2. Berekeningen.
  const insights = useMemo(() => buildFriendInsights(rows, myRatings, friends.map((friend) => friend.id)), [rows, myRatings, friends]);
  const disagreements = useMemo(() => buildDisagreements(rows, myRatings), [rows, myRatings]);
  const picks = useMemo(() => buildFriendPicks(rows, myRatings, new Set(myWatchedIds)), [rows, myRatings, myWatchedIds]);

  // 3. Filmgegevens (poster, genres, IMDb) ophalen voor alles wat we tonen.
  useEffect(() => {
    const needed = new Set<number>();
    insights.forEach((insight) => {
      if (insight.latest) needed.add(insight.latest.movieId);
      insight.topRecentIds.forEach((id) => needed.add(id));
    });
    disagreements.forEach((item) => needed.add(item.movieId));
    picks.forEach((pick) => needed.add(pick.movieId));
    const missing = [...needed].filter((id) => !requestedIds.current.has(id) && !moviesById.get(id)?.genres?.length);
    if (!missing.length) return;
    missing.forEach((id) => requestedIds.current.add(id));
    void (async () => {
      for (let offset = 0; offset < missing.length; offset += 25) {
        try {
          const response = await fetch(`/api/movies?metadataIds=${missing.slice(offset, offset + 25).join(',')}`);
          if (!response.ok) continue;
          const data = await response.json();
          const movies: Movie[] = Array.isArray(data.movies) ? data.movies : [];
          setMetadata((current) => ({ ...current, ...Object.fromEntries(movies.map((movie) => [movie.id, movie])) }));
        } catch {
          // Zonder poster tonen we een plaatshouder.
        }
      }
    })();
  }, [insights, disagreements, picks, moviesById]);

  const firstName = (id: string) => (namesById.get(id) ?? 'Vriend').split(/\s+/)[0];

  const openForFriend = (friendId: string, movie: Movie, rating: number) => {
    const name = namesById.get(friendId) ?? 'Vriend';
    onOpenMovie({
      id: -movie.id,
      friendId,
      name,
      initial: initialOf(name),
      avatarGradient: avatarGradient(friendId),
      recentFilm: movie.title,
      movieId: movie.id,
      poster_path: movie.poster_path,
      rating,
      minutesAgo: 0,
    }, movie);
  };

  // Aanraders: alleen films waarvan we de gegevens hebben, gesorteerd op jouw matchscore.
  const pickMovies = picks
    .map((pick) => {
      const movie = movieFor(pick.movieId);
      if (!movie) return null;
      const score = matchPreferences ? calculateMatchScore({ ...movie, genres: movie.genres || [] }, matchPreferences) : undefined;
      return { pick, movie: { ...movie, match_percentage: score } };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => (b.movie.match_percentage ?? 0) - (a.movie.match_percentage ?? 0) || b.pick.fans.length - a.pick.fans.length)
    .slice(0, 20);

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

  return (
    <div className="space-y-6">
      {!hideBanner && <header className="relative isolate flex min-h-24 items-center overflow-hidden rounded-2xl border border-sky-200/20 bg-[#10283e] px-5 py-4 sm:min-h-28 sm:px-8">
        <LibraryBannerArt src="/friends-cinema.png" />
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">Mijn vrienden</h1>
          <p className="mt-1 text-sm text-sky-100/85">
            {friends.length ? `${friends.length} ${friends.length === 1 ? 'vriend' : 'vrienden'} · ` : ''}Samen kies je sneller een goede film.
          </p>
          <button
            type="button"
            onClick={() => void invite()}
            className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full bg-rose-500 px-4 text-sm font-bold text-white shadow-lg shadow-rose-950/25 transition hover:bg-rose-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200"
          >
            <span aria-hidden="true">✉️</span> Nodig een vriend uit
          </button>
          {inviteStatus && <p role="status" className="mt-2 text-xs text-emerald-200">{inviteStatus}</p>}
        </div>
      </header>}

      {pickMovies.length > 0 && (
        <section aria-labelledby="aanraders-titel" className="space-y-3">
          <div className="flex flex-wrap items-baseline gap-x-2.5">
            <h2 id="aanraders-titel" className="text-lg font-bold tracking-tight text-white">Aanraders van je vrienden</h2>
            <span className="text-xs text-slate-400">films die zij een 8 of hoger gaven en jij nog niet zag</span>
          </div>
          <div className="flex snap-x gap-3 overflow-x-auto pb-2 sm:gap-4">
            {pickMovies.map(({ pick, movie }) => (
              <MovieCard
                key={movie.id}
                movie={movie}
                railCard
                watchlistIds={myWatchlistIds}
                watchedIds={myWatchedIds}
                onSelectMovie={() => openForFriend(pick.fans[0].friendId, movie, pick.fans[0].rating)}
                onToggleWatchlist={onToggleWatchlist}
                onToggleWatched={onToggleWatched}
                showMatchScore={typeof movie.match_percentage === 'number'}
                releaseLabel={{ text: pick.fans.slice(0, 2).map((fan) => `${firstName(fan.friendId)} ${formatRating(fan.rating)}`).join(' · '), tone: 'new' }}
              />
            ))}
          </div>
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-6">
          {!friends.length ? (
            <div className="rounded-2xl border border-sky-200/20 bg-[#17354f] p-5 text-sm leading-relaxed text-sky-50">
              <p className="text-base font-bold text-white">Nog geen vrienden</p>
              <p className="mt-1">Voeg vrienden toe om te zien wat zij goed vinden, hoe goed jullie smaak overeenkomt en om samen een film te kiezen. Nodig iemand uit met de knop hierboven, of zoek op gebruikersnaam.</p>
            </div>
          ) : (
            <ul aria-label="Vriendenlijst" className="space-y-4">
              {sortedFriends.map((friend) => {
                const insight = insights.get(friend.id);
                const name = namesById.get(friend.id) ?? 'Vriend';
                const latestMovie = insight?.latest ? movieFor(insight.latest.movieId) : undefined;
                const sharedServices = (services[friend.id] ?? []).filter((service) => myStreamingServices.includes(service));
                return (
                  <li key={friend.id} className="rounded-2xl border border-sky-200/20 bg-[#17354f] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center gap-3">
                      <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr text-lg font-black text-white ${avatarGradient(friend.id)}`}>{initialOf(name)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-lg font-black text-white">{name}</p>
                        <p className="text-xs text-sky-100/75">{loading ? 'Gegevens laden…' : `${insight?.ratedCount ?? 0} films beoordeeld`}</p>
                      </div>
                      {onWatchTogether && (
                        <button type="button" onClick={() => onWatchTogether(friend.id)} className="rounded-full bg-rose-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200">
                          Samen kijken
                        </button>
                      )}
                    </div>

                    {!loading && insight && (
                      <div className="mt-4 space-y-3 text-sm text-sky-50">
                        {insight.tasteMatch !== null ? (
                          <p className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-2.5 py-1 text-sm font-black ${matchColors(insight.tasteMatch)}`}>{insight.tasteMatch}%</span>
                            <span><strong className="text-white">dezelfde smaak</strong> · {insight.sharedCount} films allebei beoordeeld</span>
                          </p>
                        ) : (
                          <p className="text-sky-100/80">
                            Nog geen smaakmatch: jullie hebben {insight.sharedCount === 0 ? 'nog geen films' : insight.sharedCount === 1 ? 'pas 1 film' : `pas ${insight.sharedCount} films`} allebei beoordeeld (vanaf {MIN_SHARED_FOR_MATCH} zie je hier jullie match).
                          </p>
                        )}

                        {insight.latest && (
                          <p>
                            Laatst: gaf <strong className="text-white">{latestMovie?.title ?? 'een film'}</strong> een <strong className="text-white">{formatRating(insight.latest.rating)}</strong>
                            {timeAgo(insight.latest.createdAt) && <span className="text-sky-100/70"> · {timeAgo(insight.latest.createdAt)}</span>}
                          </p>
                        )}

                        {insight.topRecentIds.length > 0 && (
                          <div>
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-sky-100/70">Onlangs hoog beoordeeld</p>
                            <div className="flex gap-2">
                              {insight.topRecentIds.map((movieId) => {
                                const movie = movieFor(movieId);
                                const rating = rows.find((row) => row.user_id === friend.id && row.movie_id === movieId)?.rating ?? 0;
                                return (
                                  <button
                                    key={movieId}
                                    type="button"
                                    disabled={!movie}
                                    onClick={() => movie && openForFriend(friend.id, movie, rating)}
                                    title={movie ? `${movie.title}: ${name} gaf een ${formatRating(rating)}` : undefined}
                                    className="relative aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10 transition hover:ring-sky-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 sm:w-20"
                                  >
                                    <Poster movie={movie} />
                                    <span className="absolute bottom-1 right-1 rounded-md bg-emerald-400 px-1.5 py-0.5 text-[11px] font-black text-slate-950">{formatRating(rating)}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <p className="text-xs text-sky-100/80">
                          {sharedServices.length
                            ? <>Jullie hebben allebei: <strong className="text-white">{sharedServices.join(', ')}</strong></>
                            : 'Jullie hebben geen streamingdienst gemeen.'}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {disagreements.length > 0 && (
            <section aria-labelledby="oneens-titel" className="space-y-3">
              <div>
                <h2 id="oneens-titel" className="text-lg font-bold tracking-tight text-white">Hier zijn jullie het oneens over</h2>
                <p className="text-xs text-slate-400">Films waar jullie cijfers 3 punten of meer verschillen. Genoeg om over te praten.</p>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {disagreements.map((item) => {
                  const movie = movieFor(item.movieId);
                  return (
                    <li key={`${item.friendId}-${item.movieId}`}>
                      <button
                        type="button"
                        disabled={!movie}
                        onClick={() => movie && openForFriend(item.friendId, movie, item.theirs)}
                        className="flex w-full items-center gap-3 rounded-xl border border-sky-200/20 bg-[#17354f] p-3 text-left transition hover:border-sky-300/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
                      >
                        <span className="aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-md"><Poster movie={movie} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-white">{movie?.title ?? 'Film'}</span>
                          <span className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-black">
                            <span className={`rounded-full px-2 py-0.5 ${item.mine >= item.theirs ? 'bg-emerald-400 text-slate-950' : 'bg-rose-500 text-white'}`}>Jij {formatRating(item.mine)}</span>
                            <span className={`rounded-full px-2 py-0.5 ${item.theirs > item.mine ? 'bg-emerald-400 text-slate-950' : 'bg-rose-500 text-white'}`}>{firstName(item.friendId)} {formatRating(item.theirs)}</span>
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          {sidePanel}
          {recentActivities.length > 0 && (
            <section aria-labelledby="recent-titel" className="space-y-3 rounded-2xl border border-sky-200/20 bg-[#17354f] p-4">
              <h2 id="recent-titel" className="text-lg font-bold text-white">Recente activiteit</h2>
              <ul className="space-y-2.5">
                {recentActivities.slice(0, 5).map((item) => {
                  const movie = movieFor(item.movieId);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onOpenMovie(item, movie ?? null)}
                        className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left text-sm text-sky-50 transition hover:bg-sky-200/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
                      >
                        <span className="relative aspect-[2/3] w-10 shrink-0 overflow-hidden rounded-md ring-1 ring-white/10">
                          {movie?.poster_path || item.poster_path ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={`https://image.tmdb.org/t/p/w92${movie?.poster_path || item.poster_path}`} alt="" loading="lazy" className="h-full w-full object-cover" />
                          ) : <span className="flex h-full w-full items-center justify-center bg-[#10283e]" aria-hidden="true">🎬</span>}
                        </span>
                        <span className="min-w-0 flex-1">
                          <strong className="text-white">{item.name}</strong> gaf <strong className="text-white">{item.recentFilm}</strong>
                          {item.rating > 0 && <> een <strong className="text-white">{formatRating(item.rating)}</strong></>}
                        </span>
                        <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr text-[11px] font-black text-white ${avatarGradient(String(item.friendId))}`}>{initialOf(item.name)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button type="button" onClick={onShowAllActivity} className="text-sm font-semibold text-sky-200 hover:text-white hover:underline">
                Bekijk alle activiteit →
              </button>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
 