'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import StreamingLogo from './StreamingLogo';
import MatchInfo from './MatchInfo';
import FilmAvatar from './FilmAvatar';
import type { FriendActivityItem, Movie } from './types';
import { calculateMatchScore, getMatchColorBand, type MatchPreferences } from '../lib/recommendations/matchScore';
import { formatFilmLanguage } from './filmRuntime';
import { isChristmasWeek } from '../lib/christmas';

// Standard theatrical runtimes for the curated monthly tips, used only
// when the movie metadata does not include a usable runtime.
const MONTHLY_RUNTIME_MINUTES: Record<number, number> = {
  671: 152,
  299534: 181,
  438631: 155,
  693134: 167,
  771: 103,
  772: 120,
  360920: 86,
  10719: 97,
  508: 135,
  1581: 136,
  5255: 100,
  508965: 97,
  845781: 123,
};

function formatFilmRuntime(runtime: unknown, movieId: number): string | null {
  let minutes: number | undefined;
  if (typeof runtime === 'number' && Number.isFinite(runtime) && runtime > 0) {
    minutes = runtime;
  } else if (typeof runtime === 'string') {
    const value = runtime.trim();
    const plain = value.match(/^(\d+)\s*(?:m|min|mins|minuten|minutes)?$/i);
    const hours = value.match(/^(\d+)\s*(?:h|u|uur)\s*(?:(\d+)\s*(?:m|min|minuten)?)?$/i);
    if (plain) minutes = Number(plain[1]);
    else if (hours) minutes = Number(hours[1]) * 60 + Number(hours[2] || 0);
  }
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) {
    minutes = MONTHLY_RUNTIME_MINUTES[movieId];
  }
  return minutes ? `${Math.round(minutes)} min` : null;
}

// Onder dit aantal IMDb-stemmen is een cijfer nog niet betrouwbaar (vaak bij nieuwe films).
const FEW_VOTES = 1000;

// Bijvoorbeeld 1.260.529 -> "1,3 mln", 28.485 -> "28k", 640 -> "640".
function formatVotes(votes: number): string {
  if (votes >= 1_000_000) return `${(votes / 1_000_000).toFixed(1).replace('.', ',')} mln`;
  if (votes >= 1_000) return `${Math.round(votes / 1_000)}k`;
  return String(votes);
}

export interface EditorialTip {
  tmdbId: number;
  headline: string;
  reason: string;
}

// Films die nu in de bioscoop draaien: die ziet iedereen, als laatste twee tips.
export const CINEMA_TIPS: EditorialTip[] = [
  {
    tmdbId: 1170608, // Dune: Part Three
    headline: 'Nu in de bioscoop 🍿',
    reason: 'Paul Atreides is keizer, maar zijn macht heeft een hoge prijs. Het vervolg op Dune: Part Two, gemaakt voor het grote doek.',
  },
  {
    tmdbId: 1003596, // Avengers: Doomsday
    headline: 'Nu in de bioscoop 🍿',
    reason: 'Helden uit drie universums staan tegenover één enorme dreiging, met Robert Downey Jr. terug bij Marvel.',
  },
];

// Vaste tips: die ziet iedereen buiten de kerstweek, vóór de bioscooptips.
export const MONTHLY_TIPS: EditorialTip[] = [
  {
    tmdbId: 671, // Harry Potter and the Philosopher's Stone
    headline: 'De nieuwe Harry Potter-serie staat op HBO Max.',
    reason: 'Kijk nog eens waar de magie begon, en beleef Hogwarts opnieuw.',
  },
  {
    tmdbId: 299534, // Avengers: Endgame
    headline: 'Avengers: Doomsday draait nu in de bioscoop.',
    reason: 'Zie eerst hoe het vorige hoofdstuk eindigde, dan ben je helemaal klaar voor het nieuwe avontuur.',
  },
  {
    tmdbId: 693134, // Dune: Part Two
    headline: 'Dune: Part Three draait nu in de bioscoop.',
    reason: 'Fris het verhaal op met deel twee, zodat je precies weet waar Paul Atreides staat.',
  },
];

// Kersttips (alleen in de kerstweek): per gebruiker de 3 beste, liefst op zijn eigen streamingdiensten.
export const CHRISTMAS_TIP_COUNT = 3;
export const CHRISTMAS_TIPS: EditorialTip[] = [
  { tmdbId: 771, headline: 'Al zin in kerst? 🎄', reason: 'Een huis vol kerstversiering, twee onhandige inbrekers en Kevin die ze te slim af is. Dé kerstklassieker.' },
  { tmdbId: 772, headline: 'Kevin is terug, nu in New York 🎄', reason: 'Alleen in de grote stad met een creditcard van papa. Minstens zo grappig als deel één.' },
  { tmdbId: 360920, headline: 'Kerst met een mopperkont 🎄', reason: 'De Grinch wil kerst stelen van de vrolijke Who\'s. Hartverwarmend en leuk voor jong en oud.' },
  { tmdbId: 10719, headline: 'De vrolijkste kerstfilm ooit? 🎄', reason: 'Will Ferrell als opgegroeide elf in New York. Gegarandeerd lachen met een kop warme chocomel.' },
  { tmdbId: 508, headline: 'Kerst en de liefde 🎄', reason: 'Tien liefdesverhalen in de weken voor kerst in Londen. De ultieme feelgood-kerstfilm.' },
  { tmdbId: 1581, headline: 'Huisje ruilen met kerst 🎄', reason: 'Twee vrouwen ruilen rond de feestdagen van huis en vinden onverwacht de liefde. Knus en romantisch.' },
  { tmdbId: 5255, headline: 'Instappen voor de kerstexpress 🎄', reason: 'Een magische treinreis naar de Noordpool. Perfect voor een kerstavond met het hele gezin.' },
  { tmdbId: 508965, headline: 'Hoe de Kerstman ontstond 🎄', reason: 'Prachtig getekend verhaal over een postbode, een houtbewerker en een besneeuwd eiland. Een moderne klassieker.' },
  { tmdbId: 845781, headline: 'Actie op de Noordpool 🎄', reason: 'De Kerstman is ontvoerd, en Dwayne Johnson moet hem redden. Kerst met knallen.' },
];

// Apart ophalen: bioscoopfilms laden soms traag en mogen de andere tips niet ophouden.
const TIP_ID_GROUPS = [[...MONTHLY_TIPS, ...CHRISTMAS_TIPS], CINEMA_TIPS].map((tips) => tips.map((tip) => tip.tmdbId));

interface HeroSpotlightProps {
  movie?: Movie | null;
  allMovies?: Movie[];
  watchlistIds?: number[];
  watchedIds?: number[];
  matchPreferences?: MatchPreferences;
  // Cijfers van vrienden per film, voor een korte regel onder de filminfo.
  friendRatingsByMovie?: Record<number, Array<{ id: string; name: string; avatarId: string | null; rating: number }>>;
  // Streamingdiensten van de gebruiker: bepaalt welke kersttips hij ziet.
  selectedPlatforms?: string[];
  friendActivity?: Pick<FriendActivityItem, 'name' | 'initial' | 'avatarGradient' | 'rating'>;
  // Knop bij het cijfer van een vriend, om er samen over te praten.
  friendAction?: ReactNode;
  onToggleWatchlist: (movie: Movie) => void;
  onToggleWatched: (movie: Movie) => void;
  onSelectMovie?: (movie: Movie | undefined) => void;
  backLabel?: string;
  onSelectPerson?: (name: string, department: 'Acting' | 'Directing') => void;
}

export default function HeroSpotlight({
  movie: activeMovieProp,
  watchlistIds = [],
  watchedIds = [],
  matchPreferences,
  selectedPlatforms = [],
  friendRatingsByMovie,
  friendActivity,
  friendAction,
  onToggleWatchlist,
  onToggleWatched,

  onSelectMovie,
  backLabel,
  onSelectPerson,
}: HeroSpotlightProps) {
  const trailerButtonRef = useRef<HTMLButtonElement>(null);
  const trailerDialogRef = useRef<HTMLDivElement>(null);
  const [tipIndex, setTipIndex] = useState(0);
  // Volgorde van de tips vanaf het moment dat je bladert of een tip bewaart: bewaren verandert je matchscores,
  // en zonder vaste volgorde zou er dan ineens een andere film staan.
  const [fixedTips, setFixedTips] = useState<EditorialTip[] | null>(null);
  const [editorialMovies, setEditorialMovies] = useState<Record<number, Movie> | null>(null);
  const [trailerKey, setTrailerKey] = useState<string | null>(null);
  const [loadingTrailer, setLoadingTrailer] = useState(false);
  const [showTrailerModal, setShowTrailerModal] = useState(false);
  const [userPausedTips, setUserPausedTips] = useState(false);
  const [showFullOverview, setShowFullOverview] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const addMovies = (movies: Movie[]) => {
      if (isMounted) setEditorialMovies((current) => ({ ...current, ...Object.fromEntries(movies.map((movie) => [movie.id, movie])) }));
    };

    // Eerst de gewone tips tonen; de bioscooptips sluiten achteraan aan zodra ze er zijn.
    const [regular, cinema] = TIP_ID_GROUPS.map((ids) => fetch(`/api/movies?metadataIds=${ids.join(',')}`)
      .then((res) => (res.ok ? res.json() : { movies: [] }))
      .then((data): Movie[] => data.movies || [])
      .catch((err): Movie[] => {
        if (isMounted) console.warn('Kon tips niet laden:', err);
        return [];
      }));
    void regular.then(addMovies).then(() => cinema).then(addMovies);

    return () => {
      isMounted = false;
    };
  }, []);

  const availableTips = (() => {
    const loaded = ({ tmdbId }: EditorialTip) => Boolean(editorialMovies?.[tmdbId]);
    const cinema = CINEMA_TIPS.filter(loaded);
    if (fixedTips) return [...fixedTips, ...cinema.filter((tip) => !fixedTips.includes(tip))];
    if (!isChristmasWeek()) return [...MONTHLY_TIPS.filter(loaded), ...cinema];
    // Kersttips: liefst op jouw diensten en nog niet gezien, daarna de beste matchscore.
    const christmas = CHRISTMAS_TIPS
      .map((tip, order) => ({ tip, order, movie: editorialMovies?.[tip.tmdbId] }))
      .filter(({ movie }) => movie)
      .map(({ tip, order, movie }) => ({
        tip,
        order,
        priority: !movie?.providers?.some((provider) => selectedPlatforms.includes(provider.provider_name)) ? 2
          : watchedIds.includes(movie.id) ? 1 : 0,
        score: matchPreferences && movie
          ? calculateMatchScore({
              id: movie.id,
              genres: movie.genres || [],
              director: movie.director,
              cast: movie.cast,
              rating: movie.rating,
              rating_source: movie.rating_source,
              imdb_votes: movie.imdb_votes,
              collection_movie_ids: movie.collection_movie_ids,
            }, matchPreferences)
          : 0,
      }))
      .sort((a, b) => a.priority - b.priority || b.score - a.score || a.order - b.order)
      .slice(0, CHRISTMAS_TIP_COUNT)
      .map(({ tip }) => tip);
    return [...christmas, ...cinema];
  })();
  const tipCount = availableTips.length;
  const currentTipConfig = tipCount ? availableTips[tipIndex % tipCount] : undefined;
  const activeTipMovie = currentTipConfig ? editorialMovies?.[currentTipConfig.tmdbId] : undefined;

  useEffect(() => {
    if (activeMovieProp || userPausedTips || showTrailerModal || tipCount <= 1) return;

    const interval = setInterval(() => {
      setTipIndex((current) => (current + 1) % tipCount);
    }, 10_000);

    return () => clearInterval(interval);
  }, [activeMovieProp, userPausedTips, showTrailerModal, tipCount]);

  const tipMonth = new Intl.DateTimeFormat('nl-NL', {
    month: 'long',
    timeZone: 'Europe/Amsterdam',
  }).format(new Date());

  const isSelectedByUser = Boolean(activeMovieProp);
  const displayedMovie = activeMovieProp || activeTipMovie;
  // Er staat een maandtip in beeld (niet een film die je zelf koos).
  const showingTip = !isSelectedByUser && Boolean(activeTipMovie) && activeTipMovie?.id === displayedMovie?.id;

  useEffect(() => {
    if (!displayedMovie?.id) {
      setTrailerKey(null);
      return;
    }

    let isMounted = true;
    setTrailerKey(null);
    setShowTrailerModal(false);
    setLoadingTrailer(true);

    fetch(`/api/movies?trailerMovieId=${displayedMovie.id}`)
      .then((res) => (res.ok ? res.json() : { youtubeKey: null }))
      .then((data) => {
        if (!isMounted) return;
        setTrailerKey(data.youtubeKey || null);
      })
      .catch(() => {
        if (!isMounted) return;
        setTrailerKey(null);
      })
      .finally(() => {
        if (isMounted) setLoadingTrailer(false);
      });

    return () => {
      isMounted = false;
    };
  }, [displayedMovie?.id]);

  useEffect(() => {
    if (!showTrailerModal) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    trailerDialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowTrailerModal(false);
      if (event.key !== 'Tab') return;
      const elements = trailerDialogRef.current?.querySelectorAll<HTMLElement>('button, iframe');
      if (!elements?.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      (previousFocus || trailerButtonRef.current)?.focus();
    };
  }, [showTrailerModal]);

  if (!displayedMovie) {
    return editorialMovies === null ? (
      <div role="status" className="flex min-h-40 items-center rounded-3xl border border-blue-200/15 bg-[#274c6b] px-5 text-sm text-sky-100 lg:min-h-64">
        Filmtips laden…
      </div>
    ) : null;
  }

  const overview = displayedMovie.overview || 'Geen beschrijving beschikbaar.';
  // Lange beschrijvingen inkorten tot ongeveer twee zinnen, met "Lees meer" voor de rest.
  const OVERVIEW_LIMIT = 200;
  const compactOverview = overview.length > OVERVIEW_LIMIT + 40;
  const shortOverview = (() => {
    const head = overview.slice(0, OVERVIEW_LIMIT + 40);
    const sentenceEnd = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
    if (sentenceEnd >= 90) return head.slice(0, sentenceEnd + 1);
    return overview.slice(0, OVERVIEW_LIMIT).replace(/\s+\S*$/, '') + '…';
  })();
  const preview = compactOverview && !showFullOverview ? shortOverview : overview;
  const runtimeLabel = formatFilmRuntime(displayedMovie.runtime_minutes || displayedMovie.runtime, displayedMovie.id);
  const languageLabel = formatFilmLanguage(displayedMovie.original_language);
  const isWatchlisted = Boolean(watchlistIds?.includes(displayedMovie.id));
  const isWatched = Boolean(watchedIds?.includes(displayedMovie.id));
  // Eén rustig label: bij één vriend zijn naam, bij meer het aantal en het gemiddelde.
  const movieFriends = friendRatingsByMovie?.[displayedMovie.id] ?? [];
  const friendAverage = String(Math.round((movieFriends.reduce((sum, friend) => sum + friend.rating, 0) / (movieFriends.length || 1)) * 10) / 10).replace('.', ',');

  const matchScore = matchPreferences
    ? calculateMatchScore(
        {
          id: displayedMovie.id,
          genres: displayedMovie.genres || [],
          director: displayedMovie.director,
          cast: displayedMovie.cast,
          rating: displayedMovie.rating,
          rating_source: displayedMovie.rating_source,
          imdb_votes: displayedMovie.imdb_votes,
          collection_movie_ids: displayedMovie.collection_movie_ids,
        },
        matchPreferences
      )
    : displayedMovie.match_percentage ?? (friendActivity ? null : 88);

  const matchBand = matchScore === null ? null : getMatchColorBand(matchScore);

  // Ook niet meer vanzelf doorbladeren: anders schuift de tip weg terwijl je een cijfer geeft.
  const keepTipOrder = () => {
    setFixedTips(availableTips);
    setUserPausedTips(true);
  };

  const handlePrevTip = () => {
    keepTipOrder();
    setShowFullOverview(false);
    setTipIndex((current) => (current + tipCount - 1) % tipCount);
  };

  const handleNextTip = () => {
    keepTipOrder();
    setShowFullOverview(false);
    setTipIndex((current) => (current + 1) % tipCount);
  };

  const backdropSrc = displayedMovie.backdrop_path
    ? `https://image.tmdb.org/t/p/w1280${displayedMovie.backdrop_path}`
    : displayedMovie.poster_path
      ? `https://image.tmdb.org/t/p/w780${displayedMovie.poster_path}`
      : null;

  return (
    <>
      <section aria-label="Film in de spotlight" data-still={Boolean(displayedMovie.backdrop_path)} className="fm-hero relative isolate overflow-hidden rounded-[2rem] bg-[#21476a] text-white shadow-[0_30px_60px_-20px_rgba(0,0,0,.55)] p-5 sm:p-7 lg:p-10">
        {backdropSrc && (
          <div className="fm-hero-backdrop pointer-events-none absolute inset-0 -z-10 opacity-90">
            <Image
              src={backdropSrc}
              alt=""
              fill
              priority
              unoptimized
              className="object-cover object-[65%_20%]"
            />
            <div className="fm-hero-shade absolute inset-0 bg-gradient-to-t from-[#244967]/70 via-[#244967]/10 to-[#244967]/5" />
            <div className="fm-hero-shade absolute inset-0 bg-gradient-to-r from-[#274c6b] via-[#274c6b]/85 to-[#274c6b]/10" />
          </div>
        )}

        <div className="fm-hero-layout relative z-10" data-poster={Boolean(displayedMovie.poster_path)} data-still={Boolean(displayedMovie.backdrop_path)}>
          {/* Filmposter LINKS */}
          {displayedMovie.poster_path && (
            <div className="fm-hero-poster w-full">
              <div className="fm-hero-poster-frame relative aspect-[2/3] w-full overflow-hidden rounded-2xl shadow-[0_30px_50px_-15px_rgba(0,0,0,.7)] lg:rounded-[1.25rem]">
                <Image
                  src={`https://image.tmdb.org/t/p/w500${displayedMovie.poster_path}`}
                  alt={displayedMovie.title}
                  fill
                  priority
                  unoptimized
                  className="object-cover"
                />
              </div>
            </div>
          )}

          {/* Informatie en acties RECHTS */}
          <div className="fm-hero-info min-w-0">
            <div className={`fm-hero-heading ${isSelectedByUser ? 'space-y-3' : 'space-y-1.5'}`}>
            {!isSelectedByUser && activeTipMovie && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-rose-300">Filmtips van {tipMonth}</p>
                {tipCount > 1 && <div className="fm-hero-pager flex items-center rounded-full bg-white/10 px-0.5" role="group" aria-label="Maandtips bladeren">
                  <button type="button" onClick={handlePrevTip} aria-label="Vorige tip" className="flex h-7 w-7 items-center justify-center rounded-full text-base text-sky-100 transition hover:bg-white/10 hover:text-white">‹</button>
                  <span className="min-w-8 text-center text-xs font-semibold tabular-nums text-sky-100" aria-live="polite">{tipIndex + 1} / {tipCount}</span>
                  <button type="button" onClick={handleNextTip} aria-label="Volgende tip" className="flex h-7 w-7 items-center justify-center rounded-full text-base text-sky-100 transition hover:bg-white/10 hover:text-white">›</button>
                </div>}
              </div>
            )}

            {/* Titel van de film (lange titels iets kleiner, zodat ze op één regel passen) */}
            <h1 className={`max-w-3xl font-black leading-[1.02] tracking-[-0.035em] text-white ${displayedMovie.title.length > 28 ? 'text-[1.75rem] sm:text-[2rem] xl:text-[2.5rem]' : 'text-[2rem] sm:text-[2.5rem] xl:text-[3.25rem]'}`}>
              {displayedMovie.title}
            </h1>

            {/* Filminformatie */}
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.8125rem] font-medium text-sky-100/85 sm:gap-x-2 sm:text-sm">
              {displayedMovie.release_date && (
                <span>{displayedMovie.release_date.split('-')[0]}</span>
              )}
              {displayedMovie.genres?.[0] && (
                <span>{displayedMovie.release_date ? '• ' : ''}{displayedMovie.genres[0]}</span>
              )}
              {runtimeLabel && (
                <span>{displayedMovie.release_date || displayedMovie.genres?.[0] ? '• ' : ''}{runtimeLabel}</span>
              )}
              {languageLabel && (
                <span>{displayedMovie.release_date || displayedMovie.genres?.[0] || runtimeLabel ? '• ' : ''}{languageLabel}</span>
              )}
            </div>

            </div>

            {/* Korte reden voor de maandtip */}
            {showingTip && currentTipConfig?.reason && (
              <p className="max-w-2xl text-[0.9375rem] leading-relaxed text-sky-50/90">
                <strong className="font-bold text-white">{currentTipConfig.headline}</strong> {currentTipConfig.reason}
              </p>
            )}

            {/* Synopsis (bij een maandtip vervangt de tip-uitleg de samenvatting, zodat de kop compact blijft) */}
            {!showingTip && <p className={`max-w-2xl text-sm text-slate-200 ${isSelectedByUser ? 'leading-6' : 'leading-5'}`}>
              {preview}
              {compactOverview && (
                <button
                  type="button"
                  aria-expanded={showFullOverview}
                  onClick={() => {
                    setUserPausedTips(true);
                    setShowFullOverview(!showFullOverview);
                  }}
                  className="ml-2 font-semibold text-sky-100 underline underline-offset-2 hover:text-white"
                >
                  {showFullOverview ? 'Lees minder' : 'Lees meer'}
                </button>
              )}
            </p>}

            {/* Regisseur & Cast (klikbaar) */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs sm:gap-x-4 sm:gap-y-1.5 sm:text-[0.8125rem]">
              {displayedMovie.director && (
                <div className="flex items-center gap-1.5">
                  <span className="text-sky-100/80">Regie:</span>
                  <button
                    type="button"
                    onClick={() => onSelectPerson?.(displayedMovie.director!, 'Directing')}
                    className="font-semibold text-white underline decoration-transparent underline-offset-4 transition hover:text-sky-200 hover:decoration-sky-200/60"
                  >
                    {displayedMovie.director}
                  </button>
                </div>
              )}

              {displayedMovie.cast && displayedMovie.cast.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sky-100/80">Cast:</span>
                  {displayedMovie.cast.slice(0, 4).map((actor, idx) => (
                    <span key={actor} className={`items-center ${idx >= 2 ? 'hidden sm:inline-flex' : 'inline-flex'}`}>
                      <button
                        type="button"
                        onClick={() => onSelectPerson?.(actor, 'Acting')}
                        className="font-semibold text-white underline decoration-transparent underline-offset-4 transition hover:text-sky-200 hover:decoration-sky-200/60"
                      >
                        {actor}
                      </button>
                      {idx < Math.min(displayedMovie.cast!.length, 4) - 1 && (
                        <span className={`text-sky-100/80 ml-1 ${idx >= 1 ? 'hidden sm:inline' : ''}`}>,</span>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Match score, Rating & Streamingdiensten */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 sm:pt-1">
              {matchScore !== null && <span
                className={`inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3.5 text-[0.8125rem] font-bold backdrop-blur-md ${
                  matchBand === 'strong'
                    ? 'bg-emerald-400/15 text-emerald-200'
                    : matchBand === 'medium'
                      ? 'bg-amber-400/15 text-amber-200'
                      : 'bg-rose-400/15 text-rose-200'
                }`}
              >
                <svg viewBox="0 0 36 36" className="h-7 w-7 -rotate-90" aria-hidden="true">
                  <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
                  <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(Math.max(0, Math.min(100, matchScore)) / 100) * 88} 88`} />
                </svg>
                {matchScore}% FilmMatch
              </span>}
              {matchScore !== null && <MatchInfo />}

              {displayedMovie.rating && displayedMovie.rating_source === 'IMDb' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[0.8125rem] font-bold text-white backdrop-blur-md">
                  <span className="rounded bg-[#f5c518] px-1 text-[10px] font-black text-black">
                    IMDb
                  </span>
                  <span>{String(displayedMovie.rating).replace('.', ',')}</span>
                  {typeof displayedMovie.imdb_votes === 'number' && displayedMovie.imdb_votes > 0 && (
                    <span className="hidden font-medium text-sky-100/80 sm:inline">· {formatVotes(displayedMovie.imdb_votes)} stemmen</span>
                  )}
                  {typeof displayedMovie.imdb_votes === 'number' && displayedMovie.imdb_votes < FEW_VOTES && (
                    <span className="font-semibold text-amber-200" title="Dit cijfer kan de komende tijd nog flink veranderen">· nog weinig stemmen</span>
                  )}
                </span>
              )}

              {displayedMovie.providers && displayedMovie.providers.length > 0 && (
                <div className="flex items-center gap-1.5 sm:pl-1">
                  {displayedMovie.providers.slice(0, 4).map((provider) => (
                    <StreamingLogo
                      key={provider.provider_id}
                      name={provider.provider_name}
                      logoPath={provider.logo_path}
                      className="h-7 w-7 rounded-lg"
                    />
                  ))}
                </div>
              )}
            </div>

            {!friendActivity && movieFriends.length > 0 && (
              <div className="pt-1">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3.5 text-[0.8125rem] font-medium text-sky-50 backdrop-blur-md">
                  <span className="flex shrink-0 -space-x-2">
                    {movieFriends.slice(0, 3).map((friend) => (
                      <FilmAvatar key={friend.id} avatarId={friend.avatarId} name={friend.name} seed={friend.id} className="h-6 w-6 shrink-0 text-[10px]" />
                    ))}
                  </span>
                  <span>
                    {movieFriends.length === 1 ? `${movieFriends[0].name} gaf een ` : `${movieFriends.length} vrienden · gemiddeld `}
                    <strong className="font-black text-rose-300">{friendAverage}</strong>
                  </span>
                </span>
              </div>
            )}

            {friendActivity && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-sm text-sky-100">
                <span aria-hidden="true" className={`flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr text-xs font-black text-white ${friendActivity.avatarGradient || 'from-sky-500 to-indigo-600'}`}>
                  {friendActivity.initial}
                </span>
                {friendActivity.rating > 0 ? (
                  <>
                    <span>{friendActivity.name} gaf</span>
                    <strong className="rounded-lg bg-sky-200 px-2 py-0.5 text-base font-black text-[#15354f]">{friendActivity.rating.toFixed(1).replace('.', ',')}</strong>
                  </>
                ) : <span>{friendActivity.name} heeft deze film gezien</span>}
                {friendAction && <span className="min-w-32">{friendAction}</span>}
              </div>
            )}

            {isSelectedByUser && onSelectMovie && (
              <button type="button" onClick={() => onSelectMovie(undefined)} className="justify-self-start text-xs font-semibold text-sky-200 hover:text-white">← {backLabel ?? (friendActivity ? 'Terug naar Recent gekeken' : 'Terug naar de maandtips')}</button>
            )}

            {/* Knoppen */}
            <div className="flex items-center gap-2 pt-1 sm:gap-2.5 sm:pt-2">
              <button
                onClick={() => trailerKey && setShowTrailerModal(true)}
                disabled={!trailerKey || loadingTrailer}
                ref={trailerButtonRef} type="button" aria-label="Trailer bekijken" className="fm-hero-action bg-[#e11d48] text-white hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" /></svg>
                <span>Trailer</span>
              </button>

              <button
                type="button" aria-pressed={isWatchlisted}
                onClick={() => { keepTipOrder(); onToggleWatchlist(displayedMovie); }}
                className={`fm-hero-action backdrop-blur-md ${
                  isWatchlisted
                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <svg viewBox="0 0 24 24" className={`h-4 w-4 ${isWatchlisted ? 'fill-current' : 'fill-none'}`} stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5h12v17l-6-4-6 4z" /></svg>
                <span>Watchlist</span>
              </button>

              <button
                type="button" aria-pressed={isWatched}
                onClick={() => { keepTipOrder(); onToggleWatched(displayedMovie); }}
                className={`fm-hero-action backdrop-blur-md ${
                  isWatched
                    ? 'bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400/30'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                <span>{isWatched ? 'Gezien' : 'Al gezien'}</span>
              </button>
            </div>
          </div>

        </div>
      </section>

      <style jsx>{`
        /* Drie rustige knoppen op één rij; het tikvlak is hoger dan je ziet. */
        .fm-hero-action { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; padding: 0 16px; border-radius: 999px; font-size: .875rem; font-weight: 700; white-space: nowrap; transition: background-color 150ms ease-out, color 150ms ease-out; }
        .fm-hero-action::before { content: ''; position: absolute; inset: -4px 0; }
        @media (max-width: 639px) { .fm-hero-action { flex: 1 1 auto; padding: 0 10px; font-size: .8125rem; } }
        @media (max-width: 359px) { .fm-hero-action { padding: 0 6px; } .fm-hero-action :global(svg) { display: none; } }
        .fm-hero-layout { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 16px; }
        .fm-hero-layout[data-poster="true"] { grid-template-columns: 80px minmax(0, 1fr); }
        .fm-hero-poster { grid-column: 1; grid-row: 1; }
        .fm-hero-info { display: contents; }
        .fm-hero-info > :global(*) { grid-column: 1 / -1; }
        .fm-hero-layout[data-poster="true"] .fm-hero-heading { grid-column: 2; grid-row: 1; align-self: center; }
        /* Telefoon: de foto helder bovenaan, de poster half eroverheen met de titel ernaast, de rest eronder. */
        @media (max-width: 639px) {
          .fm-hero[data-still="true"] .fm-hero-backdrop { position: relative; inset: auto; z-index: -1; margin: -20px -20px 10px; aspect-ratio: 16 / 9; opacity: 1; --fade: linear-gradient(to bottom, #000 72%, transparent 100%); -webkit-mask-image: var(--fade); mask-image: var(--fade); }
          .fm-hero[data-still="true"] .fm-hero-backdrop :global(img) { object-position: center; }
          .fm-hero[data-still="true"] .fm-hero-shade { display: none; }
          /* Niet "relative", zodat het bladeren door de maandtips rechtsboven op de foto kan staan. */
          .fm-hero-layout[data-still="true"] { position: static; gap: 12px 14px; }
          .fm-hero-layout[data-still="true"][data-poster="true"] { grid-template-columns: 92px minmax(0, 1fr); }
          .fm-hero-layout[data-still="true"] .fm-hero-poster { margin-top: -66px; }
          .fm-hero-layout[data-still="true"] .fm-hero-poster-frame { border-radius: 12px; box-shadow: 0 0 0 1px rgba(255, 255, 255, .16), 0 16px 28px -8px rgba(0, 0, 0, .75); }
          .fm-hero-layout[data-still="true"][data-poster="true"] .fm-hero-heading { align-self: start; }
          .fm-hero-layout[data-still="true"] .fm-hero-pager { position: absolute; top: 14px; right: 14px; background: rgba(11, 29, 48, .72); }
        }
        @media (min-width: 640px) {
          .fm-hero-layout[data-poster="true"] { grid-template-columns: 112px minmax(0, 1fr); gap: 20px; }
        }
        @media (min-width: 1024px) {
          .fm-hero-layout { min-height: 330px; gap: 32px; align-items: center; }
          .fm-hero-layout[data-poster="true"] { grid-template-columns: 220px minmax(0, 1fr); gap: 32px; }
          /* Rechts ruimte vrijlaten, zodat de tekst niet over een lichte foto loopt. */
          .fm-hero-layout[data-still="true"][data-poster="true"] { grid-template-columns: 220px minmax(0, 1.7fr) minmax(0, 1fr); }
          .fm-hero-info { display: block; }
          /* Het blok is hier veel breder dan de foto. Alleen het rechterdeel vullen, zodat je meer van de hoogte (en de
             gezichten) ziet; links loopt de foto over in het blauw achter de tekst. */
          .fm-hero-backdrop { left: 40%; opacity: 1; --fade: linear-gradient(to right, transparent 0%, rgba(0, 0, 0, .25) 42%, #000 78%); -webkit-mask-image: var(--fade); mask-image: var(--fade); }
          .fm-hero-backdrop .fm-hero-shade { display: none; }
          .fm-hero-info > :global(* + *) { margin-top: 12px; }
        }
        @media (min-width: 1280px) {
          .fm-hero-layout[data-poster="true"] { grid-template-columns: 240px minmax(0, 1fr); }
        }
        @media (min-width: 1440px) {
          .fm-hero-layout[data-still="true"] { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); }
          .fm-hero-layout[data-still="true"][data-poster="true"] { grid-template-columns: 220px minmax(0, 1.2fr) minmax(0, 1fr); }
          .fm-hero-backdrop { left: 42%; --fade: linear-gradient(to right, transparent 0%, rgba(0, 0, 0, .35) 28%, #000 58%); }
        }
        @media (min-width: 1024px) {
          .fm-hero-poster-frame { transform: rotate(-2deg); }
        }
        @media (prefers-reduced-motion: no-preference) and (min-width: 1024px) {
          .fm-hero-poster-frame { transition: transform 400ms cubic-bezier(.16,1,.3,1); }
          .fm-hero-poster-frame:hover { transform: rotate(0deg) scale(1.02); }
        }
        .fm-hero :global(button:focus-visible) { outline: 2px solid #7dd3fc; outline-offset: 4px; }
        .fm-hero :global(button) { touch-action: manipulation; }
      `}</style>

      {/* Trailer Modal */}
      {showTrailerModal && trailerKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md" onClick={(event) => { if (event.target === event.currentTarget) setShowTrailerModal(false); }}>
          <div ref={trailerDialogRef} role="dialog" aria-modal="true" aria-labelledby="fm-trailer-title" className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-black border border-white/20 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h3 id="fm-trailer-title" className="text-sm font-bold text-white">{displayedMovie.title} — Officiële Trailer</h3>
              <button
                onClick={() => setShowTrailerModal(false)}
                className="rounded-lg p-1 text-sky-100/80 hover:text-white"
                aria-label="Sluit trailer"
              >
                ✕
              </button>
            </div>
            <div className="relative aspect-video w-full">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${trailerKey}?autoplay=1`}
                title={`${displayedMovie.title} Trailer`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}










 