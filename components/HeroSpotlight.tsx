'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import FilmServiceLinks from './FilmServiceLinks';
import { ratingBadge } from './ui';
import { formatRating } from '../lib/friends/useFriendData';
import Icon from './Icon';
import MatchInfo from './MatchInfo';
import TrailerTheater from './TrailerTheater';
import FriendScores from './FriendScores';
import type { FriendActivityItem, Movie } from './types';
import { calculateMatchScore, getMatchColorBand, type MatchPreferences } from '../lib/recommendations/matchScore';
import { formatFilmLanguage } from './filmRuntime';
import { isChristmasWeek } from '../lib/christmas';
import { CHRISTMAS_TIPS, CINEMA_TIPS, MIN_TIP_COUNT, MIN_TIP_SCORE, STREAMING_TIP_COUNT, cinemaTips, extraSpareTips, isGoodTip, pickTips, spareTips, tipWeek, weekTips, type EditorialTip } from '../lib/filmTips';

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

// Apart ophalen: bioscoopfilms laden soms traag en mogen de andere tips niet ophouden.
const fetchTipMovies = (tips: readonly EditorialTip[]) => fetch(`/api/movies?metadataIds=${tips.map((tip) => tip.tmdbId).join(',')}`)
  .then((res) => (res.ok ? res.json() : { movies: [] }))
  .then((data): Movie[] => data.movies || [])
  .catch((err): Movie[] => {
    console.warn('Kon tips niet laden:', err);
    return [];
  });
const tipGroups = (week: number) => [isChristmasWeek() ? CHRISTMAS_TIPS : [...weekTips(week), ...spareTips(week)], CINEMA_TIPS];

interface HeroSpotlightProps {
  movie?: Movie | null;
  allMovies?: Movie[];
  watchlistIds?: number[];
  watchedIds?: number[];
  matchPreferences?: MatchPreferences;
  // Cijfers van vrienden per film, voor een korte regel onder de filminfo.
  friendRatingsByMovie?: Record<number, Array<{ id: string; name: string; avatarId: string | null; rating: number }>>;
  // Streamingdiensten van de gebruiker: bepaalt welke tips hij ziet.
  selectedPlatforms?: string[];
  friendActivity?: Pick<FriendActivityItem, 'name' | 'initial' | 'avatarGradient' | 'rating'>;
  // Knop bij het cijfer van een vriend, om er samen over te praten.
  friendAction?: ReactNode;
  onToggleWatchlist: (movie: Movie) => void;
  onToggleWatched: (movie: Movie) => void;
  // "Niks voor mij" aan- of uitzetten; zonder deze functie staat de knop er niet.
  onToggleDismissed?: (movie: Movie, dismissed: boolean) => void;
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
  onToggleDismissed,

  onSelectMovie,
  backLabel,
  onSelectPerson,
}: HeroSpotlightProps) {
  // Vast zolang de pagina openstaat, zodat de tips niet wegvallen als het intussen zondag wordt.
  const [week] = useState(() => tipWeek());
  const [tipIndex, setTipIndex] = useState(0);
  // Volgorde van de tips vanaf het moment dat je bladert of een tip bewaart: bewaren verandert je matchscores,
  // en zonder vaste volgorde zou er dan ineens een andere film staan.
  const [fixedTips, setFixedTips] = useState<EditorialTip[] | null>(null);
  const [editorialMovies, setEditorialMovies] = useState<Record<number, Movie> | null>(null);
  // De extra reservelijsten zijn opgehaald (alleen nodig als je deze week al veel zag of weinig goed past).
  const [extraLoaded, setExtraLoaded] = useState(false);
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
    const [regular, cinema] = tipGroups(week).map(fetchTipMovies);
    void regular.then(addMovies).then(() => cinema).then(addMovies);

    return () => {
      isMounted = false;
    };
  }, [week]);

  const { availableTips, needsExtra } = (() => {
    // Ook films die je bij het registreren (of later) een ❤️ of 💔 gaf, ken je al.
    const knownIds = new Set([...watchedIds, ...[matchPreferences?.favoriteMovies, matchPreferences?.dislikedMovies, matchPreferences?.ratedMovies].flatMap((movies) => (movies ?? []).map((movie) => movie.id))]);
    const dismissedIds = new Set((matchPreferences?.dislikedMovies ?? []).map((movie) => movie.id));
    const christmas = isChristmasWeek();
    const spareLists = [spareTips(week), ...extraSpareTips(week)];
    const spareRank = new Map(spareLists.flatMap((list, index) => list.map((tip) => [tip.tmdbId, index + 1] as const)));
    const toCandidates = (tips: readonly EditorialTip[], skipSeen = true) => tips.flatMap((tip) => {
      const movie = editorialMovies?.[tip.tmdbId];
      return movie ? [{
        tip,
        onMyServices: Boolean(movie.providers?.some((provider) => selectedPlatforms.includes(provider.provider_name))),
        seen: skipSeen && knownIds.has(movie.id),
        spare: christmas ? 0 : spareRank.get(movie.id) ?? 0,
        recent: Number(movie.release_date?.slice(0, 4)) >= new Date().getFullYear() - 2,
        score: matchPreferences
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
          : MIN_TIP_SCORE,
      }] : [];
    });
    const streamingTips = christmas ? CHRISTMAS_TIPS : [...weekTips(week), ...spareLists.flat()];
    const candidates = toCandidates(streamingTips);
    const needsExtra = !christmas && editorialMovies !== null && !extraLoaded && candidates.filter(isGoodTip).length < STREAMING_TIP_COUNT;
    // Zolang de extra reserve nog onderweg is, liever even wachten dan een zwakke tip tonen.
    const chosen = pickTips(candidates, STREAMING_TIP_COUNT, needsExtra ? 0 : MIN_TIP_COUNT);
    // De bioscoopfilm van deze week, of de volgende als je die al zag.
    const cinemaTip = cinemaTips(week).find((tip) => editorialMovies?.[tip.tmdbId] && !knownIds.has(tip.tmdbId));
    const cinema = cinemaTip ? [cinemaTip] : [];
    if (fixedTips) {
      // Tips weggeklikt? Dan achteraan aanvullen, zodat er minstens twee overblijven.
      const missing = MIN_TIP_COUNT - fixedTips.filter((tip) => !CINEMA_TIPS.includes(tip)).length;
      const refill = missing > 0 ? chosen.filter((tip) => !fixedTips.includes(tip)).slice(0, missing) : [];
      return { needsExtra, availableTips: [...fixedTips, ...refill, ...(fixedTips.some((tip) => CINEMA_TIPS.includes(tip)) ? [] : cinema)] };
    }
    const tips = [...chosen, ...cinema];
    // Alles al gezien? Dan liever een bekende film dan een leeg vak, maar nooit een film die niks voor je is.
    if (tips.length || needsExtra) return { needsExtra, availableTips: tips };
    return { needsExtra, availableTips: pickTips(toCandidates(streamingTips.filter((tip) => !dismissedIds.has(tip.tmdbId)), false), STREAMING_TIP_COUNT) };
  })();

  // Alleen ophalen als er tips in beeld komen; bij een film die je zelf opende is het niet nodig.
  const loadExtra = needsExtra && !activeMovieProp;
  useEffect(() => {
    if (!loadExtra) return;
    let isMounted = true;
    // Vier lijsten in twee vragen: de films-API geeft er hooguit 25 per keer.
    const [first, second, third, fourth] = extraSpareTips(week);
    void Promise.all([fetchTipMovies([...first, ...second]), fetchTipMovies([...third, ...fourth])]).then((groups) => {
      if (!isMounted) return;
      setEditorialMovies((current) => ({ ...current, ...Object.fromEntries(groups.flat().map((movie) => [movie.id, movie])) }));
      setExtraLoaded(true);
    });
    return () => { isMounted = false; };
  }, [loadExtra, week]);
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

  const isSelectedByUser = Boolean(activeMovieProp);
  const displayedMovie = activeMovieProp || activeTipMovie;
  // Er staat een weektip in beeld (niet een film die je zelf koos).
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

  if (!displayedMovie) {
    return editorialMovies === null || needsExtra ? (
      <div role="status" className="flex min-h-40 items-center rounded-[1.75rem] bg-white/10 px-5 text-sm text-sky-100 lg:min-h-64">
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

  const isDismissed = Boolean(matchPreferences?.dislikedMovies?.some((movie) => movie.id === displayedMovie.id));

  // Een film met een ❤️ of een cijfer kan niet ook "niks voor mij" zijn.
  const isJudged = [matchPreferences?.favoriteMovies, matchPreferences?.ratedMovies].some((movies) => movies?.some((movie) => movie.id === displayedMovie.id));
  const canDismiss = isDismissed || (!isWatched && !isWatchlisted && !isJudged);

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

  // Een tip die niks voor je is, verdwijnt meteen; de andere tips blijven staan waar ze stonden.
  const toggleDismissed = () => {
    if (!isDismissed && showingTip) {
      const left = availableTips.filter((tip) => tip.tmdbId !== displayedMovie.id);
      setFixedTips(left.length ? left : null);
      setTipIndex(left.length ? (tipIndex % tipCount) % left.length : 0);
      setUserPausedTips(true);
      setShowFullOverview(false);
    }
    onToggleDismissed?.(displayedMovie, !isDismissed);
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
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-rose-300">Filmtips van deze week</p>
                {tipCount > 1 && <div className="fm-hero-pager flex items-center rounded-full bg-white/10 px-0.5" role="group" aria-label="Weektips bladeren">
                  <button type="button" onClick={handlePrevTip} aria-label="Vorige tip" className="flex h-7 w-7 items-center justify-center rounded-full text-base text-sky-100 transition hover:bg-white/10 hover:text-white">‹</button>
                  <span className="min-w-8 text-center text-xs font-semibold tabular-nums text-sky-100" aria-live="polite">{(tipIndex % tipCount) + 1} / {tipCount}</span>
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

            {/* Korte reden voor de weektip */}
            {showingTip && currentTipConfig?.reason && (
              <p className="max-w-2xl text-[0.9375rem] leading-relaxed text-sky-50/90">
                <strong className="font-bold text-white">{currentTipConfig.headline}</strong> {currentTipConfig.reason}
              </p>
            )}

            {/* Synopsis (bij een weektip vervangt de tip-uitleg de samenvatting, zodat de kop compact blijft) */}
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
                <FilmServiceLinks key={displayedMovie.id} movieId={displayedMovie.id} title={displayedMovie.title} providers={displayedMovie.providers.slice(0, 4)} />
              )}
            </div>

            {!friendActivity && (
              <FriendScores key={displayedMovie.id} friends={friendRatingsByMovie?.[displayedMovie.id] ?? []} onOpen={() => setUserPausedTips(true)} />
            )}

            {friendActivity && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-sm text-sky-100">
                <span aria-hidden="true" className={`flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr text-xs font-black text-white ${friendActivity.avatarGradient || 'from-sky-500 to-indigo-600'}`}>
                  {friendActivity.initial}
                </span>
                {friendActivity.rating > 0 ? (
                  <>
                    <span>{friendActivity.name} gaf</span>
                    <strong className={`${ratingBadge(friendActivity.rating)} h-8 min-w-8 text-base`}>{formatRating(friendActivity.rating)}</strong>
                  </>
                ) : <span>{friendActivity.name} heeft deze film gezien</span>}
                {friendAction && <span className="min-w-32">{friendAction}</span>}
              </div>
            )}

            {isSelectedByUser && onSelectMovie && (
              <button type="button" onClick={() => onSelectMovie(undefined)} className="justify-self-start text-xs font-semibold text-sky-200 hover:text-white">← {backLabel ?? (friendActivity ? 'Terug naar Recent gekeken' : 'Terug naar de weektips')}</button>
            )}

            {/* Knoppen. "Niks voor mij" staat op een telefoon op een eigen regel. */}
            <div className="pt-1 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5 sm:pt-2">
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              <button
                onClick={() => trailerKey && setShowTrailerModal(true)}
                disabled={!trailerKey || loadingTrailer}
                type="button" aria-label="Trailer bekijken" className="fm-hero-action bg-[#e11d48] text-white hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" /></svg>
                <span>Trailer</span>
              </button>

              <button
                type="button" aria-pressed={isWatchlisted}
                onClick={() => { keepTipOrder(); onToggleWatchlist(displayedMovie); }}
                className={`fm-hero-action backdrop-blur-md ${
                  isWatchlisted
                    ? 'bg-[#f1f5f9] text-[#173553] hover:bg-white'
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
                {/* Pas een vinkje als je hem echt gezien hebt; anders lijkt het alsof dat al zo is. */}
                {isWatched && <Icon name="check" className="h-[18px] w-[18px]" />}
                <span>{isWatched ? 'Gezien' : 'Al gezien?'}</span>
              </button>
            </div>
            {onToggleDismissed && canDismiss && (
              <div className="mt-2.5 flex sm:mt-0">
                <button
                  type="button" aria-pressed={isDismissed}
                  onClick={toggleDismissed}
                  className={`fm-hero-action backdrop-blur-md ${isDismissed ? 'bg-[#f1f5f9] text-[#173553] hover:bg-white' : 'bg-white/10 text-white hover:bg-white/20'}`}
                >
                  <Icon name="close" className="h-4 w-4" />
                  <span>Niks voor mij</span>
                </button>
              </div>
            )}
            </div>
          </div>

        </div>
      </section>

      <style jsx>{`
        /* Drie rustige knoppen op één rij; het tikvlak is hoger dan je ziet. */
        .fm-hero-action { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; padding: 0 16px; border-radius: 999px; font-size: .875rem; font-weight: 700; white-space: nowrap; transition: background-color 150ms ease-out, color 150ms ease-out; }
        .fm-hero-action::before { content: ''; position: absolute; inset: -4px 0; }
        @media (max-width: 639px) { .fm-hero-action { flex: 1 1 auto; gap: 5px; padding: 0 8px; font-size: .8125rem; } }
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
          /* Niet "relative", zodat het bladeren door de weektips rechtsboven op de foto kan staan. */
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

      {showTrailerModal && trailerKey && (
        <TrailerTheater title={displayedMovie.title} youtubeKey={trailerKey} posterPath={displayedMovie.poster_path} onClose={() => setShowTrailerModal(false)} />
      )}
    </>
  );
}










 