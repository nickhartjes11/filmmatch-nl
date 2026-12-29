'use client';

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import MovieRatingControl from './MovieRatingControl';
import StreamingLogo from './StreamingLogo';
import FilmAvatar from './FilmAvatar';
import DiscoverChips from './DiscoverChips';
import { isFeatureFilm } from '../lib/featureFilms';
import type { DiscoveryMode, LibraryView, Movie } from './types';
import { calculateMatchScore, getMatchColorBand, type MatchPreferences, type MovieTasteSignals } from '../lib/recommendations/matchScore';
import { rankBySimilarity } from '../lib/recommendations/similarity';
import Icon from './Icon';
import { diversifyRanking } from '../lib/recommendations/diversity';
import { isLittleKnown, obscurityPenalty } from '../lib/recommendations/popularity';
import { buildSimilarSources, parseSimilarTurn, resolveSimilarTurn } from '../lib/recommendations/similarTurn';
import { CHRISTMAS_MOVIE_IDS, CHRISTMAS_PAGE_SIZE, isChristmasWeek } from '../lib/christmas';
import { resetTilt, tiltPoster } from '../lib/effects/posterEffects';
import { fitsDayTheme, getDayTheme } from '../lib/dayTheme';

// Standard theatrical runtimes for the curated monthly tips, used only
// when the movie metadata does not include a usable runtime.
const MONTHLY_RUNTIME_MINUTES: Record<number, number> = {
  671: 152,
  299534: 181,
  438631: 155,
  693134: 167,
  771: 103,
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

interface MovieGridProps {
  movies: Movie[];
  libraryView: LibraryView;
  discoveryMode: DiscoveryMode;
  searchQuery: string;
  referenceMovie?: Movie;
  watchlistIds: number[];
  watchedIds: number[];
  // Alles wat je zag, nieuwste eerst.
  watchedMovies: Movie[];
  preferredGenres: string[];
  selectedPlatforms: string[];
  // Knoppen (bijvoorbeeld sorteren) rechts naast het eerste kopje van de lijst.
  sectionAction?: ReactNode;
  // Extra rij (bijvoorbeeld "Aanraders van je vrienden") direct onder de eerste aanbevelingsrij.
  insertAfterFirstRail?: ReactNode;
  minimumImdbRating: number;
  releaseYearBefore: number | null;
  maxRuntimeMinutes: number | null;
  matchPreferences: MatchPreferences;
  recommendationUserId?: string;
  hasMoreMovies: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onSelectMovie: (movie: Movie) => void;
  ratings: Record<number, number>;
  onEditRating: (movie: Movie) => void;
  onToggleWatchlist: (movie: Movie) => void;
  onToggleWatched: (movie: Movie) => void;
  onSelectPerson?: (name: string, department: 'Acting' | 'Directing') => void;
}

interface MovieCardProps extends Pick<MovieGridProps, 'watchlistIds' | 'watchedIds' | 'onSelectMovie' | 'onToggleWatchlist' | 'onSelectPerson'>, Partial<Pick<MovieGridProps, 'ratings' | 'onEditRating' | 'onToggleWatched'>> {
  movie: Movie;
  railCard?: boolean;
  highlightUserRating?: boolean;
  compactPoster?: boolean;
  showWatchedBadge?: boolean;
  showMatchScore?: boolean;
  onDismissRecommendation?: (id: number) => void;
  // 'watchlist': duidelijke × om te verwijderen en een zichtbare knop "Gezien".
  // 'watched': jouw eigen cijfer linksboven (klikbaar) in plaats van de matchscore.
  // 'friend': het cijfer van een vriend linksboven, met jouw cijfer (of de matchscore) eronder.
  variant?: 'default' | 'watchlist' | 'watched' | 'friend';
  friendRating?: { name: string; rating: number } | null;
  // Staat niet op de streamingdiensten die de gebruiker heeft aangevinkt.
  unavailable?: boolean;
  // Rijen met alleen films op jouw diensten: de logo's staan dan pas in de geopende film.
  hideProviders?: boolean;
  // Bioscoop: "Nieuw deze week" of "Vanaf 4 december".
  releaseLabel?: { text: string; tone: 'new' | 'upcoming' } | null;
  // Aanraders van vrienden: rustige regel boven de titel, met avatar.
  friendNote?: { name: string; avatarId?: string | null; seed?: string; rating: string } | null;
}

interface MovieRailProps extends Omit<MovieCardProps, 'movie' | 'railCard'> {
  title: string;
  movies: Movie[];
  headerAction?: ReactNode;
  compactHeader?: boolean;
}

interface DynamicMovieRailRequest {
  key: string;
  title: string;
  parameter: 'genre' | 'similarTo' | 'imdb' | 'popular' | 'short' | 'christmas' | 'theme';
  value: string;
  excludedMovieId?: number;
  // Rij "Meer zoals …": de film waar de rij op moet lijken.
  similarSource?: MovieTasteSignals;
}

interface RecommendationRail {
  id: string;
  title: string;
  movies: Movie[];
  loading: boolean;
  headerAction?: ReactNode;
  failed?: boolean;
}

const TARGET_RAIL_COUNT = 25;
const MAX_RAIL_PAGES = 20;
const MATCH_DISCOVERY_PAGES = 4;
// Genoeg pagina's om de films die echt op de bronfilm lijken eruit te kunnen kiezen.
const SIMILAR_PAGES = 5;
// Genoeg pagina's om bij het dagthema de beste matches te kunnen kiezen.
const THEME_PAGES = 4;
// Volgorde in de rijen: hoge match eerst, maar films die bijna niemand kent zakken.
const rankValue = (movie: Movie) => (movie.match_percentage ?? 0) - obscurityPenalty(movie);
// Knopjes in "Ontdek meer" die geen genre zijn.
const TOP_CHOICE = 'Topfilms';
const SHORT_CHOICE = 'Korte films';
// "Korte films": films tot zoveel minuten.
const SHORT_RUNTIME_MINUTES = 100;
const SHORT_MIN_IMDB = 6.5;
// Genres die als knopjes boven de genrerij staan.
const GENRE_CHIPS = ['Actie', 'Komedie', 'Drama', 'Thriller', 'Sciencefiction', 'Horror', 'Romantiek', 'Misdaad', 'Animatie', 'Avontuur', 'Fantasy', 'Familie', 'Oorlog'];
type RailPool = { movies: Movie[]; nextPage: number; lastPage: number; failed?: boolean };

function hasImdbRating(movie: Movie) {
  const rating = Number(movie.rating);
  return movie.rating_source === 'IMDb' && rating > 0 && rating <= 10;
}

// Bioscoop: label op basis van de Nederlandse premièredatum. Oudere films krijgen geen label.
function cinemaReleaseLabel(movie: Movie): { text: string; tone: 'new' | 'upcoming' } | null {
  const date = movie.nl_release_date || movie.release_date;
  if (!date || !/^\d{4}-\d{2}-\d{2}/.test(date)) return null;
  const release = new Date(`${date.slice(0, 10)}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((release.getTime() - today.getTime()) / 86_400_000);
  if (days > 0) return { text: `Vanaf ${release.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })}`, tone: 'upcoming' };
  if (days >= -6) return { text: 'Nieuw deze week', tone: 'new' };
  return null;
}

// Jouw cijfer als schoolcijfer: onvoldoende rood, 8+ groen, 9,5 en 10 donkergroen, daartussen geel.
function userRatingColors(rating?: number): string {
  if (rating === undefined) return 'bg-amber-300 text-slate-950 hover:bg-amber-200';
  if (rating < 5.5) return 'bg-rose-500 text-white hover:bg-rose-400';
  if (rating >= 9.5) return 'bg-emerald-700 text-white hover:bg-emerald-600';
  if (rating >= 8) return 'bg-emerald-400 text-slate-950 hover:bg-emerald-300';
  return 'bg-amber-300 text-slate-950 hover:bg-amber-200';
}

function RatingBadge({ rating, source }: { rating?: string | null; source?: Movie['rating_source'] }) {
  if (!rating || source !== 'IMDb') return null;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <span className="rounded-[3px] bg-[#f5c518] px-1 text-[9px] font-black leading-[14px] text-black">
        IMDb
      </span>
      <span className="text-xs font-bold text-amber-100">{String(rating).replace('.', ',')}</span>
    </span>
  );
}

export function MovieCard({
  movie,
  watchlistIds,
  watchedIds,
  onSelectMovie,
  ratings,
  onEditRating,
  onToggleWatchlist,
  onToggleWatched,
  railCard = false,
  highlightUserRating = false,
  showWatchedBadge = false,
  showMatchScore = true,
  onDismissRecommendation,
  variant = 'default',
  unavailable = false,
  hideProviders = false,
  releaseLabel = null,
  friendRating = null,
  friendNote = null,
}: MovieCardProps) {
  const [imageError, setImageError] = useState(false);
  useEffect(() => setImageError(false), [movie.poster_path]);
  const isWatchlisted = watchlistIds.includes(movie.id);
  const isWatched = watchedIds.includes(movie.id);
  const userRating = ratings?.[movie.id];
  const matchScore = movie.match_percentage ?? 0;
  const matchBand = getMatchColorBand(matchScore);

  const hasValidPoster = Boolean(
    movie.poster_path &&
    typeof movie.poster_path === 'string' &&
    movie.poster_path.trim() !== '' &&
    movie.poster_path !== 'null' &&
    movie.poster_path !== 'undefined' &&
    !imageError
  );

  const releaseYear = movie.release_date?.split('-')[0];
  const runtimeLabel = hideProviders ? formatFilmRuntime(movie.runtime_minutes || movie.runtime, movie.id) : null;

  return (
    <article onPointerMove={tiltPoster} onPointerLeave={resetTilt} className={`fm-movie-card group relative flex flex-col ${railCard ? 'w-[140px] shrink-0 snap-start sm:w-[196px] lg:w-[212px]' : 'w-full'}`}>
      {/* Knop over de hele kaart (poster en tekst); de losse knopjes liggen erboven. */}
      <button
        type="button"
        onClick={() => onSelectMovie(movie)}
        title={movie.title}
        aria-label={`Toon ${movie.title} als uitgelichte poster`}
        className="absolute inset-0 z-[1] block h-full w-full rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300"
      />
      <div className="fm-tilt relative aspect-[2/3] overflow-hidden rounded-2xl bg-[#244967] shadow-[0_16px_28px_-16px_rgba(0,0,0,.75)] ring-1 ring-inset ring-white/10 transition duration-300 group-hover:shadow-[0_24px_36px_-14px_rgba(0,0,0,.85)]">
        {hasValidPoster ? (
          <img
            src={`https://image.tmdb.org/t/p/w500${movie.poster_path}`}
            alt={movie.title}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setImageError(true)}
            className={`h-full w-full object-cover transition duration-500 group-hover:scale-[1.04] motion-reduce:transform-none ${unavailable ? 'opacity-40 grayscale' : ''}`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#172f50] via-[#10213b] to-[#081222] p-3 text-center">
            <span className="mb-1 text-2xl opacity-40" aria-hidden="true">🎬</span>
            <span className="line-clamp-2 text-xs font-bold leading-tight text-sky-100/80">{movie.title}</span>
          </div>
        )}
      <div className="pointer-events-none absolute inset-x-2 top-2 z-[2]">
        {/* Matchscore en IMDb altijd naast elkaar, ook op een smal mobiel kaartje. */}
        <div className="flex flex-nowrap items-start justify-between gap-1">
          {variant === 'friend' ? (
            // Matchscore op dezelfde plek en in dezelfde kleur als overal; het cijfer van de vriend rustig eronder.
            <div className="flex flex-col items-start gap-1">
              {showMatchScore && (
                <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-extrabold leading-none shadow-md sm:px-2.5 sm:text-xs ${matchBand === 'strong' ? 'bg-emerald-400 text-emerald-950' : matchBand === 'medium' ? 'bg-amber-300 text-amber-950' : 'bg-rose-400 text-rose-950'}`}>
                  {matchScore}%<span className="max-[480px]:hidden"> match</span>
                </span>
              )}
              {friendRating && (
                <span className="inline-flex max-w-[9.5rem] items-center gap-1 whitespace-nowrap rounded-full bg-[#0b1d30]/80 py-0.5 pl-2 pr-2 text-[11px] font-bold text-white shadow-md backdrop-blur-sm">
                  <span className="truncate font-semibold text-sky-100/85">{friendRating.name}</span>
                  <span aria-hidden="true" className="text-amber-300">★</span>
                  {friendRating.rating.toFixed(1).replace('.', ',')}
                </span>
              )}
            </div>
          ) : variant === 'watched' ? (
            <button
              type="button"
              onClick={() => onEditRating?.(movie)}
              aria-label={userRating === undefined ? `Geef ${movie.title} een cijfer` : `Jouw cijfer voor ${movie.title}: ${userRating.toFixed(1)}. Klik om te wijzigen`}
              title={userRating === undefined ? 'Geef een cijfer' : 'Wijzig je cijfer'}
              className={`pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-2 pr-2.5 text-sm font-black shadow-md transition focus-visible:outline ${userRatingColors(userRating)} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200`}
            >
              <span aria-hidden="true">★</span>
              {userRating === undefined ? 'Beoordeel' : userRating.toFixed(1).replace('.', ',')}
            </button>
          ) : showMatchScore && <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-extrabold leading-none shadow-md sm:px-2.5 sm:text-xs ${matchBand === 'strong' ? 'bg-emerald-400 text-emerald-950' : matchBand === 'medium' ? 'bg-amber-300 text-amber-950' : 'bg-rose-400 text-rose-950'}`}>
            {matchScore}%<span className="max-[480px]:hidden"> match</span>
          </span>}
        </div>

        {/* Knoppen rechtsboven; bij Gezien staan ze onder het cijfer. */}
        <div className={variant === 'watched' ? 'flex flex-col items-end gap-1.5 pt-1.5' : 'absolute right-0 top-0 flex flex-col items-end gap-1.5'}>
          {variant === 'watched' ? null : variant === 'watchlist' ? (
            <button
              type="button"
              onClick={() => onToggleWatchlist(movie)}
              title="Verwijder uit watchlist"
              aria-label={`Verwijder ${movie.title} uit je watchlist`}
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#173553]/85 text-xl font-bold leading-none text-white shadow-md backdrop-blur-md transition hover:bg-rose-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200"
            >
              <span aria-hidden="true">×</span>
            </button>
          ) : (<>
          <button
            type="button"
            onClick={() => onToggleWatchlist(movie)}
            title={isWatchlisted ? 'Verwijder uit watchlist' : 'Bewaar voor later'}
            aria-label={isWatchlisted ? `Verwijder ${movie.title} uit watchlist` : `Bewaar ${movie.title} voor later`}
            aria-pressed={isWatchlisted}
            className={`fm-card-action pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border text-lg font-semibold shadow-md backdrop-blur-md transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200 ${isWatchlisted ? 'border-rose-300/50 bg-rose-500 text-white' : 'border-transparent bg-[#132c46]/65 text-white hover:bg-[#376c92]'}`}
          >
            <svg viewBox="0 0 24 24" className={`h-4 w-4 ${isWatchlisted ? 'fill-current' : 'fill-none'}`} stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5h12v17l-6-4-6 4z" /></svg>
          </button>
          {onToggleWatched && variant !== 'friend' && <button
            type="button"
            onClick={() => onToggleWatched(movie)}
            title={isWatched ? 'Verwijder markering gezien' : 'Markeer als gezien'}
            aria-label={isWatched ? `Verwijder markering gezien voor ${movie.title}` : `Markeer ${movie.title} als gezien`}
            aria-pressed={isWatched}
            className={`fm-card-action fm-card-secondary pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border text-sm font-bold shadow-md backdrop-blur-md transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200 ${isWatched ? 'border-emerald-200/50 bg-emerald-400 text-slate-950' : 'border-transparent bg-[#132c46]/65 text-white hover:bg-[#376c92]'}`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
          </button>}
          </>)}
          {onDismissRecommendation && (
            <button
              type="button"
              onClick={() => onDismissRecommendation(movie.id)}
              title="Verberg uit Aanbevolen"
              aria-label={`Verberg ${movie.title} uit Aanbevolen`}
              aria-pressed={false}
              className="fm-card-action fm-card-secondary pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-[#132c46]/65 text-lg font-bold text-white shadow-md backdrop-blur-md transition hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-sky-200"
            >
              <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
      </div>

      {(releaseLabel || friendNote || unavailable) && (
      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-col items-start gap-1.5">
        {releaseLabel && (
          <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold shadow-md ${releaseLabel.tone === 'new' ? 'bg-rose-500 text-white' : 'bg-sky-200 text-[#10283e]'}`}>
            {releaseLabel.text}
          </span>
        )}
        {unavailable && (
          <span className="max-w-full rounded-lg bg-[#0b1d30]/85 px-2 py-1 text-[11px] font-semibold leading-tight text-amber-200 shadow-md">
            {movie.watch_note || 'Niet op jouw diensten'}
          </span>
        )}
        {friendNote && (
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-[#0f2a41]/75 py-0.5 pl-0.5 pr-2.5 text-[11px] font-semibold text-sky-50 shadow-md backdrop-blur-md">
            <FilmAvatar avatarId={friendNote.avatarId} name={friendNote.name} seed={friendNote.seed} className="h-5 w-5 shrink-0 text-[9px]" />
            <span className="truncate">{friendNote.name}</span>
          </span>
        )}
      </div>
      )}
      </div>

      <div className="pointer-events-none flex flex-1 flex-col gap-1 px-0.5 pt-2.5">
        <h3 className="truncate text-sm font-bold leading-snug tracking-[-0.01em] text-white sm:text-[0.9375rem]">{movie.title}</h3>
        <div className="flex min-h-5 items-center gap-1.5 text-xs text-sky-100/75">
          {!hideProviders && movie.providers?.slice(0, 2).map((provider) => (
            <StreamingLogo key={provider.provider_id} name={provider.provider_name} logoPath={provider.logo_path} className="h-5 w-5 rounded-md" />
          ))}
          {/* Zonder logo's is er plek voor de speelduur; op een telefoon komt die in plaats van het jaartal. */}
          <span className="whitespace-nowrap tabular-nums">
            {releaseYear && <span className={runtimeLabel ? 'max-sm:hidden' : ''}>{releaseYear}{runtimeLabel && ' · '}</span>}
            {runtimeLabel}
          </span>
          <span className="ml-auto"><RatingBadge rating={movie.rating} source={movie.rating_source} /></span>
        </div>
        {showWatchedBadge && isWatched && <span className="text-xs font-semibold text-emerald-200">Gezien</span>}
        {variant === 'watchlist' && onToggleWatched && (
          <button
            type="button"
            onClick={() => onToggleWatched(movie)}
            aria-label={`Markeer ${movie.title} als gezien`}
            className="pointer-events-auto relative z-[2] mt-1 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-emerald-400 hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
            Gezien
          </button>
        )}
        {variant !== 'watched' && highlightUserRating && onEditRating && (isWatched || userRating !== undefined) && (
          <div className="pointer-events-auto relative z-[2] rounded-lg bg-[#173553]/65 p-1.5 backdrop-blur-md">
            <MovieRatingControl rating={userRating} onEdit={() => onEditRating(movie)} prominent={highlightUserRating} />
          </div>
        )}
      </div>
      <style jsx>{`
        @media (hover: hover) and (pointer: fine) {
          .fm-card-action[aria-pressed="false"] { opacity: 0; pointer-events: none; transform: translateY(-4px); }
          .fm-movie-card:hover .fm-card-action,
          .fm-movie-card:focus-within .fm-card-action { opacity: 1; pointer-events: auto; transform: translateY(0); }
        }
        /* Telefoon en tablet: alleen de knop "bewaren" op de poster, zodat die niet vol knoppen staat. */
        @media (hover: none) {
          .fm-card-secondary[aria-pressed="false"] { display: none; }
          .fm-card-action { height: 2rem; width: 2rem; }
        }
        @media (prefers-reduced-motion: reduce) {
          .fm-card-action { transition: none; transform: none; }
        }
      `}</style>
    </article>
  );
}

const isSimilarRail = (id: string) => id.startsWith('similar:');

// Titel van een rij met iets erachter. Compact: een klein knopje blijft naast de titel, ook als die over twee regels loopt.
function RailHeading({ title, action, compact = false }: { title: string; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center gap-2 ${compact ? '' : 'flex-wrap'}`}>
      <h2 className="min-w-0 text-xl font-extrabold tracking-[-0.025em] text-white md:text-2xl">{title}</h2>
      {action}
    </div>
  );
}

function MovieRail({
  title,
  movies,
  watchlistIds,
  watchedIds,
  onSelectMovie,
  ratings,
  onEditRating,
  onToggleWatchlist,
  onToggleWatched,
  onSelectPerson,
  headerAction,
  compactHeader = false,
  onDismissRecommendation,
  showMatchScore,
  showWatchedBadge,
  hideProviders,
}: MovieRailProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const userScrolled = useRef(false);
  const drag = useRef({ active: false, dragged: false, startX: 0, startScroll: 0 });

  useLayoutEffect(() => {
    if (railRef.current && !userScrolled.current) railRef.current.scrollLeft = 0;
  }, [movies]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' || event.target === event.currentTarget) userScrolled.current = true;
    if (event.pointerType !== 'mouse' || event.button !== 0 || !railRef.current) return;
    drag.current = { active: true, dragged: false, startX: event.clientX, startScroll: railRef.current.scrollLeft };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current.active || !railRef.current) return;
    if (event.buttons === 0) { drag.current.active = false; return; }
    const distance = event.clientX - drag.current.startX;
    if (Math.abs(distance) > 4 && !drag.current.dragged) {
      drag.current.dragged = true;
      userScrolled.current = true;
      railRef.current.setPointerCapture(event.pointerId);
    }
    if (drag.current.dragged) railRef.current.scrollLeft = drag.current.startScroll - distance;
  };

  const handlePointerUp = () => {
    drag.current.active = false;
  };

  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!drag.current.dragged) return;
    event.preventDefault();
    event.stopPropagation();
    drag.current.dragged = false;
  };

  const scrollRail = (direction: -1 | 1) => {
    if (!railRef.current) return;
    userScrolled.current = true;
    railRef.current.scrollBy({ left: direction * railRef.current.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <RailHeading title={title} action={headerAction} compact={compactHeader} />
        <div className="hidden shrink-0 gap-2 md:flex">
          <button type="button" onClick={() => scrollRail(-1)} aria-label={`Vorige films: ${title}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[.07] text-sm text-sky-50 transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">←</button>
          <button type="button" onClick={() => scrollRail(1)} aria-label={`Volgende films: ${title}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[.07] text-sm text-sky-50 transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">→</button>
        </div>
      </div>
      <div
        ref={railRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handlePointerUp}
        onWheel={(event) => {
          if (event.deltaX !== 0 || (event.shiftKey && event.deltaY !== 0)) userScrolled.current = true;
        }}
        onKeyDown={(event) => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab'].includes(event.key)) userScrolled.current = true;
        }}
        tabIndex={0}
        role="region"
        aria-label={`Filmrij: ${title}`}
        onClickCapture={handleClickCapture}
        className="flex snap-x snap-proximity gap-3 overflow-x-auto overscroll-x-contain px-1 pb-4 pt-2 max-sm:-mx-4 max-sm:scroll-px-4 max-sm:px-4 sm:gap-4 [overflow-anchor:none] [scrollbar-color:rgba(96,165,250,0.3)_transparent] [scrollbar-width:thin]"
      >
        {movies.map((movie) => (
          <MovieCard
            key={movie.id}
            movie={movie}
            railCard
            hideProviders={hideProviders}
            watchlistIds={watchlistIds}
            watchedIds={watchedIds}
            onSelectMovie={onSelectMovie}
            ratings={ratings}
            onEditRating={onEditRating}
            onToggleWatchlist={onToggleWatchlist}
            onToggleWatched={onToggleWatched}
            onSelectPerson={onSelectPerson}
            onDismissRecommendation={onDismissRecommendation}
            showMatchScore={showMatchScore}
            showWatchedBadge={showWatchedBadge}
          />
        ))}
      </div>
    </section>
  );
}

export default function MovieGrid({
  movies,
  libraryView,
  discoveryMode,
  searchQuery,
  watchlistIds,
  watchedIds,
  onSelectMovie,
  ratings,
  onEditRating,
  onToggleWatchlist,
  onToggleWatched,
  onSelectPerson,
  watchedMovies,
  preferredGenres,
  selectedPlatforms,
  sectionAction,
  insertAfterFirstRail,
  minimumImdbRating,
  releaseYearBefore,
  maxRuntimeMinutes,
  matchPreferences,
  recommendationUserId,
}: MovieGridProps) {
  const [railPools, setRailPools] = useState<Record<string, RailPool>>({});
  // Laatst van de watchlist verwijderde film, zodat je dat ongedaan kunt maken.
  const [removedFromWatchlist, setRemovedFromWatchlist] = useState<Movie | null>(null);
  useEffect(() => setRemovedFromWatchlist(null), [libraryView]);
  const storageKey = recommendationUserId ? 'filmmatch:hidden-recommendations:' + recommendationUserId : '';
  const [hidden, setHidden] = useState<{ key: string; ids: number[]; last: number | null }>({ key: '', ids: [], last: null });
  useEffect(() => {
    let ids: number[] = [];
    if (storageKey) {
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
        if (Array.isArray(stored)) ids = stored.filter((id) => Number.isSafeInteger(id) && id > 0);
      } catch { /* The list can still be used for this visit. */ }
    }
    setHidden({ key: storageKey, ids, last: null });
  }, [storageKey]);
  useEffect(() => {
    if (!storageKey || hidden.key !== storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(hidden.ids));
    } catch { /* Keep the selection in memory if storage is unavailable. */ }
  }, [hidden, storageKey]);
  const dismissRecommendation = (id: number) => {
    setHidden((current) => current.ids.includes(id) ? current : { ...current, ids: [...current.ids, id], last: id });
  };
  const defaultGenre = preferredGenres.find((genre) => isFeatureFilm({ genres: [genre, 'Drama'] })) || 'Drama';
  // Wat er in de rij "Ontdek meer" staat: topfilms, korte films of een genre.
  const [discoverChoice, setDiscoverChoice] = useState<string>(TOP_CHOICE);

  // Bron voor de rij 'Meer zoals …' (één rij, om de pagina kort te houden). Elke dag een andere film,
  // en met het verversknopje wissel je zelf.
  const similar = useMemo(
    () => buildSimilarSources(watchedMovies, ratings ?? {}, matchPreferences.favoriteMovies),
    [watchedMovies, ratings, matchPreferences.favoriteMovies]
  );
  const similarTurnKey = recommendationUserId ? 'filmmatch:similar-turn:' + recommendationUserId : '';
  const storedSimilarTurn = useMemo(() => {
    if (!similarTurnKey) return null;
    try { return parseSimilarTurn(localStorage.getItem(similarTurnKey)); } catch { return null; }
  }, [similarTurnKey]);
  const [similarSkips, setSimilarSkips] = useState<{ newest: number | null; count: number }>({ newest: null, count: 0 });
  const similarTurn = resolveSimilarTurn(storedSimilarTurn, similar.newest, new Date().toLocaleDateString('sv-SE'));
  const similarPosition = similarTurn.turn + (similarSkips.newest === similar.newest ? similarSkips.count : 0);
  const similarTurnValue = JSON.stringify({ ...similarTurn, turn: similarPosition });
  useEffect(() => {
    if (!similarTurnKey || !similar.sources.length) return;
    try { localStorage.setItem(similarTurnKey, similarTurnValue); } catch { /* Dan begint de rij volgende keer vooraan. */ }
  }, [similarTurnKey, similarTurnValue, similar.sources.length]);
  const showNextSimilar = () => setSimilarSkips((current) => ({
    newest: similar.newest,
    count: (current.newest === similar.newest ? current.count : 0) + 1,
  }));
  const similarSource = similar.sources[similarPosition % (similar.sources.length || 1)];
  const similarSourceMovies: Array<MovieTasteSignals & { title: string }> = similarSource
    ? [{ ...similarSource, genres: similarSource.genres || [], title: similarSource.title ?? '' }]
    : [];

  const selectedPlatformKey = selectedPlatforms.join(',');
  const watchedMovieKey = watchedIds.join(',');

  const railFilterKey = [
    selectedPlatformKey,
    minimumImdbRating,
    releaseYearBefore ?? '',
    maxRuntimeMinutes ?? '',
    watchedMovieKey,
  ].join('|');

  const similarRailRequests: DynamicMovieRailRequest[] = similarSourceMovies.map((movie) => ({
    key: 'similar:' + movie.id + ':' + railFilterKey,
    title: `Meer zoals ${movie.title}`,
    parameter: 'similarTo',
    value: String(movie.id),
    excludedMovieId: movie.id,
    similarSource: movie,
  }));

  // Eén rij waarin je zelf wisselt. Alleen de gekozen lijst wordt opgehaald.
  const discoverRailRequest: DynamicMovieRailRequest = {
    title: 'Ontdek meer',
    ...(discoverChoice === TOP_CHOICE
      ? { key: 'imdb:' + railFilterKey, parameter: 'imdb', value: 'imdbCatalog' }
      : discoverChoice === SHORT_CHOICE
        ? { key: 'short:' + railFilterKey, parameter: 'short', value: String(SHORT_RUNTIME_MINUTES) }
        : { key: 'genre:' + discoverChoice + ':' + railFilterKey, parameter: 'genre', value: discoverChoice }),
  };
  const discoverChips = (
    <DiscoverChips
      options={[...new Set([TOP_CHOICE, SHORT_CHOICE, defaultGenre, ...GENRE_CHIPS])]}
      selected={discoverChoice}
      onSelect={setDiscoverChoice}
    />
  );

  // Alleen als er iets te wisselen valt.
  const refreshSimilar = similar.sources.length > 1 && (
    <button
      type="button"
      onClick={showNextSimilar}
      aria-label="Tips bij een andere film die je goed vond"
      title="Andere film"
      className="group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[.07] text-sky-50 transition before:absolute before:-inset-1 before:content-[''] hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
    >
      <Icon name="refresh" className="h-[18px] w-[18px] transition-transform duration-300 group-active:rotate-180 motion-reduce:transition-none" />
    </button>
  );

  const baseMatchMap = useMemo(() => {
    const map = new Map<number, number>();
    movies.forEach((movie) => {
      const score = calculateMatchScore(
        {
          id: movie.id,
          genres: movie.genres || [],
          director: movie.director,
          cast: movie.cast,
          rating: movie.rating,
          rating_source: movie.rating_source,
          imdb_votes: movie.imdb_votes,
          collection_movie_ids: movie.collection_movie_ids,
        },
        matchPreferences
      );
      map.set(movie.id, score);
    });
    return map;
  }, [movies, matchPreferences]);

  const synchronizedMovies = useMemo(() => {
    return movies.map((movie) => ({
      ...movie,
      match_percentage: baseMatchMap.get(movie.id) ?? calculateMatchScore(
        {
          id: movie.id,
          genres: movie.genres || [],
          director: movie.director,
          cast: movie.cast,
          rating: movie.rating,
          rating_source: movie.rating_source,
          imdb_votes: movie.imdb_votes,
          collection_movie_ids: movie.collection_movie_ids,
        },
        matchPreferences
      ),
    }));
  }, [movies, baseMatchMap, matchPreferences]);

  const showRecommendations = libraryView === 'discover' && !searchQuery.trim();
  const [pageBudget, setPageBudget] = useState(MAX_RAIL_PAGES);
  const hitsRequest: DynamicMovieRailRequest = {
    key: 'hits:' + railFilterKey,
    title: 'Beste matches voor jou',
    parameter: 'popular',
    value: '',
  };
  // Tijdelijke rij bovenaan, verdwijnt vanzelf na de kerstweek.
  const christmasRailRequest: DynamicMovieRailRequest | null = isChristmasWeek()
    ? { key: 'christmas:' + railFilterKey, title: 'Kerstfilms 🎄', parameter: 'christmas', value: '' }
    : null;
  // Elke dag een ander thema. In de kerstweek neemt de kerstrij deze plek in, zodat de pagina kort blijft.
  const dayTheme = getDayTheme();
  const themeRailRequests: DynamicMovieRailRequest[] = christmasRailRequest
    ? []
    : [{ key: 'theme:' + dayTheme.id + ':' + railFilterKey, title: dayTheme.title, parameter: 'theme', value: dayTheme.genres.join('|') }];
  const firstRequests = [...(christmasRailRequest ? [christmasRailRequest] : []), hitsRequest];
  // Volgorde op de pagina.
  const requests = [...firstRequests, ...themeRailRequests, ...similarRailRequests, discoverRailRequest];
  // Volgorde van films verdelen: "Meer zoals …" kiest vóór het dagthema, want die rij heeft minder keus.
  const fillOrder = [...firstRequests, ...similarRailRequests, ...themeRailRequests, discoverRailRequest];
  const railByKey = new Map<string, RecommendationRail>();
  const loadingPlan: Array<{ request: DynamicMovieRailRequest; page: number }> = [];
  if (showRecommendations && hidden.key === storageKey) {
    // Films met een ❤️ of ✕ ken je al: die tellen mee voor je smaak, maar zijn geen tip meer.
    const excluded = new Set([
      ...watchedIds,
      ...hidden.ids,
      ...matchPreferences.favoriteMovies.map((movie) => movie.id),
      ...(matchPreferences.dislikedMovies ?? []).map((movie) => movie.id),
    ]);
    const used = new Set(excluded);
    const hiddenIds = new Set(hidden.ids);
    const christmasOrder = new Map(CHRISTMAS_MOVIE_IDS.map((id, index) => [id, index]));
    const platformNames = new Set(selectedPlatforms);
    for (const request of fillOrder) {
      const pool = railPools[request.key];
      const candidates = request.parameter === 'popular' ? [...(pool?.movies ?? []), ...synchronizedMovies] : pool?.movies ?? [];
      const candidatesById = new Map(candidates.map((movie) => [movie.id, movie]));
      const row: Movie[] = [];
      for (const movie of candidatesById.values()) {
        // Kerstfilms kijk je elk jaar opnieuw: die mogen er ook staan als je ze al zag.
        if ((request.parameter === 'christmas' ? hiddenIds : request.parameter === 'imdb' ? excluded : used).has(movie.id) || movie.id === request.excludedMovieId) continue;
        if (request.parameter === 'imdb' && (!platformNames.size || movie.rating_source !== 'IMDb' || !Number.isFinite(Number.parseFloat(movie.rating ?? '')))) continue;
        // Beste IMDb: alleen films waar genoeg mensen op hebben gestemd (als we het aantal kennen).
        if (request.parameter === 'imdb' && isLittleKnown(movie)) continue;
        if (platformNames.size && !movie.providers?.some((provider) => platformNames.has(provider.provider_name))) continue;
        const year = Number.parseInt(movie.release_date?.slice(0, 4), 10);
        const runtime = movie.runtime_minutes ?? Number.parseInt(formatFilmRuntime(movie.runtime, movie.id) ?? '', 10);
        const imdb = Number.parseFloat(movie.rating ?? '');
        if (request.parameter !== 'imdb') {
          if (minimumImdbRating > 0 && (movie.rating_source !== 'IMDb' || !(imdb >= minimumImdbRating))) continue;
          if (releaseYearBefore !== null && year > releaseYearBefore) continue;
          if (maxRuntimeMinutes !== null && runtime > maxRuntimeMinutes) continue;
        }
        // Korte films: niet te lang en een goed IMDb-cijfer (als we die kennen).
        if (request.parameter === 'short') {
          if (Number.isFinite(runtime) && (runtime > SHORT_RUNTIME_MINUTES || runtime < 60)) continue;
          if (movie.rating_source === 'IMDb' && Number.isFinite(imdb) && imdb < SHORT_MIN_IMDB) continue;
        }
        // Dagthema: past bij de sfeer, en geen kerstfilms buiten de kerstweek.
        if (request.parameter === 'theme' && (christmasOrder.has(movie.id) || !fitsDayTheme(movie, dayTheme))) continue;
        const score = baseMatchMap.get(movie.id) ?? calculateMatchScore({ ...movie, genres: movie.genres || [] }, matchPreferences);
        row.push({ ...movie, match_percentage: score });
      }
      // De rij "Meer zoals …" houdt hier de volgorde van TMDB en wordt hieronder op gelijkenis gesorteerd.
      if (!request.similarSource) row.sort((a, b) => {
        if (request.parameter === 'christmas') return (christmasOrder.get(a.id) ?? 0) - (christmasOrder.get(b.id) ?? 0);
        if (request.parameter === 'imdb') return Number(b.rating) - Number(a.rating);
        if (request === hitsRequest) {
          const imdbPriority = Number(hasImdbRating(b)) - Number(hasImdbRating(a));
          if (imdbPriority) return imdbPriority;
        }
        return rankValue(b) - rankValue(a);
      });
      // Beste matches: kies een gevarieerde groep, dus niet vijf delen uit dezelfde reeks of steeds tips van dezelfde favoriet.
      const ordered = request === hitsRequest
        ? [...diversifyRanking(row.filter(hasImdbRating), matchPreferences.recommendedBy, obscurityPenalty), ...diversifyRanking(row.filter((movie) => !hasImdbRating(movie)), matchPreferences.recommendedBy, obscurityPenalty)]
        : request.similarSource ? rankBySimilarity(request.similarSource, row).sort((a, b) => Number(isLittleKnown(a)) - Number(isLittleKnown(b))) : row;
      const selected = ordered.slice(0, TARGET_RAIL_COUNT);
      // Daarna gewoon van hoog naar laag tonen.
      if (request === hitsRequest) selected.sort((a, b) => rankValue(b) - rankValue(a));
      selected.forEach((movie) => used.add(movie.id));
      const page = pool?.nextPage ?? 1;
      const needsMore = selected.length < TARGET_RAIL_COUNT || request.parameter === 'christmas' || (request.parameter === 'popular' && page <= MATCH_DISCOVERY_PAGES) || (request.parameter === 'theme' && page <= THEME_PAGES) || (request.similarSource !== undefined && page <= SIMILAR_PAGES);
      const canLoad = needsMore && page <= (pool?.lastPage ?? 1) && (request.parameter !== 'imdb' || platformNames.size > 0);
      const loading = canLoad && !pool?.failed && page <= pageBudget;
      if (loading) loadingPlan.push({ request, page });
      railByKey.set(request.key, {
        id: request.key,
        title: request.title,
        movies: selected,
        loading,
        failed: pool?.failed && needsMore,
        headerAction: request === discoverRailRequest ? discoverChips : request.similarSource ? refreshSimilar : undefined,
      });
    }
  }

  const planKey = JSON.stringify(loadingPlan);
  const matchGenresKey = preferredGenres.slice(0, 3).join('|');
  useEffect(() => {
    const plan: typeof loadingPlan = JSON.parse(planKey);
    if (!plan.length) return;
    const controller = new AbortController();

    void Promise.all(plan.map(async ({ request, page }) => {
      const params = new URLSearchParams({ page: String(page), providers: selectedPlatformKey, rail: '1' });
      if (request.parameter === 'imdb') params.set('sortBy', request.value);
      else if (request.parameter === 'christmas') params.set('metadataIds', CHRISTMAS_MOVIE_IDS.slice((page - 1) * CHRISTMAS_PAGE_SIZE, page * CHRISTMAS_PAGE_SIZE).join(','));
      else if (request.parameter === 'theme') params.set('genre', request.value);
      else if (request.parameter !== 'popular') params.set(request.parameter, request.value);

      try {
        const fetchPage = async (search: URLSearchParams) => {
          const response = await fetch('/api/movies?' + search, { signal: controller.signal });
          if (!response.ok) throw new Error('Filmrij kon niet worden opgehaald');
          const data = await response.json();
          if (!Array.isArray(data.movies)) throw new Error('Ongeldige filmresultaten');
          return { movies: data.movies as Movie[], lastPage: Math.min(500, Number(data.totalPages) || page) };
        };
        const extra = request.parameter === 'popular' && page <= 2 && matchGenresKey
          ? fetchPage(new URLSearchParams({ ...Object.fromEntries(params), genre: matchGenresKey })).catch(() => null)
          : Promise.resolve(null);
        const [primary, genrePage] = await Promise.all([fetchPage(params), extra]);
        return { key: request.key, page, movies: [...primary.movies, ...(genrePage?.movies ?? [])], lastPage: request.parameter === 'christmas' ? Math.ceil(CHRISTMAS_MOVIE_IDS.length / CHRISTMAS_PAGE_SIZE) : primary.lastPage, failed: false };
      } catch {
        return { key: request.key, page, movies: [], lastPage: page, failed: true };
      }
    })).then((results) => {
      if (controller.signal.aborted) return;
      setRailPools((current) => {
        const next = { ...current };
        for (const result of results) {
          const pool = next[result.key];
          const movies = [...new Map([...(pool?.movies ?? []), ...result.movies].map((movie) => [movie.id, movie])).values()];
          next[result.key] = {
            movies,
            nextPage: result.failed ? result.page : result.page + 1,
            lastPage: result.failed ? pool?.lastPage ?? result.page : result.lastPage,
            failed: result.failed,
          };
        }
        return next;
      });
    });
    return () => controller.abort();
  }, [planKey, selectedPlatformKey, matchGenresKey]);

  const displayedMovies = synchronizedMovies;

  const heading = libraryView === 'watchlist'
    ? null
    : libraryView === 'watched'
      ? null
      : libraryView === 'cinema'
        ? null
        : searchQuery
          ? 'Alle resultaten'
          : discoveryMode === 'new_releases'
            ? 'Nieuwe releases'
            : discoveryMode === 'popular'
              ? 'Populair in NL'
              : 'Aanbevolen op basis van jouw smaak';

  if (showRecommendations) {
    const rails = requests
      .flatMap((request) => railByKey.get(request.key) ?? []);
    const visibleRails = rails.filter((rail) => rail.id === discoverRailRequest.key || (isSimilarRail(rail.id) && similar.sources.length > 1) || rail.movies.length > 0 || rail.loading || rail.failed);
    // Het vriendenblok blijft onder 'Beste matches voor jou', ook met de kerstrij erboven.
    const insertIndex = Math.max(0, visibleRails.findIndex((rail) => rail.id === hitsRequest.key));
    const canSearchMore = rails.some((rail) => {
      const pool = railPools[rail.id];
      return rail.movies.length < TARGET_RAIL_COUNT && pool && !pool.failed && pool.nextPage > pageBudget && pool.nextPage <= pool.lastPage;
    });

    return (
      <div className="min-w-0 space-y-10 rounded-2xl bg-transparent py-3 text-slate-100 sm:p-5 lg:space-y-12 lg:p-6">
        {hidden.key === storageKey && hidden.last !== null && (
          <div role="status" className="flex items-center gap-3 text-xs text-sky-100/85">
            <span>Film verborgen</span>
            <button type="button" className="font-bold underline underline-offset-2" onClick={() => setHidden((current) => ({ ...current, ids: current.ids.filter((id) => id !== current.last), last: null }))}>Ongedaan maken</button>
          </div>
        )}
        {visibleRails.length === 0 && insertAfterFirstRail}
        {visibleRails.map((rail, railIndex) => (
          <Fragment key={rail.id}>
            {rail.movies.length > 0 ? (
              <MovieRail
                key={rail.id}
                title={rail.title}
                movies={rail.movies}
                headerAction={rail.headerAction}
                compactHeader={isSimilarRail(rail.id)}
                watchlistIds={watchlistIds}
                watchedIds={watchedIds}
                onSelectMovie={onSelectMovie}
                ratings={ratings}
                onEditRating={onEditRating}
                onToggleWatchlist={onToggleWatchlist}
                onToggleWatched={onToggleWatched}
                onSelectPerson={onSelectPerson}
                onDismissRecommendation={dismissRecommendation}
                showMatchScore={rail.id !== christmasRailRequest?.key}
                showWatchedBadge={rail.id === christmasRailRequest?.key}
                hideProviders={selectedPlatforms.length > 0}
              />
            ) : rail.loading ? (
              <section key={rail.id} className="space-y-3" aria-label={rail.title}>
                <RailHeading title={rail.title} action={rail.headerAction} compact={isSimilarRail(rail.id)} />
                <div className="flex gap-3 overflow-hidden py-1 max-sm:-mr-4">
                  {[1, 2, 3, 4, 5].map((skeletonId) => (
                    <div
                      key={skeletonId}
                      className="w-[140px] sm:w-[196px] lg:w-[212px] aspect-[2/3] shrink-0 rounded-2xl bg-[#2c5274] motion-safe:animate-pulse border border-blue-200/10"
                    />
                  ))}
                </div>
              </section>
            ) : (
              <section className="space-y-2" aria-label={rail.title}>
                <RailHeading title={rail.title} action={rail.headerAction} compact={isSimilarRail(rail.id)} />
                {isSimilarRail(rail.id) && !rail.failed && <p className="text-sm text-sky-100/80">Hier vonden we nu geen films bij op jouw diensten. Ververs voor een andere film.</p>}
              </section>
            )}
            {rail.failed && (
              <div className="flex items-center gap-2 text-xs text-sky-100/80">
                <p role="status">Films ophalen is niet gelukt.</p>
                {rail.failed && (
                  <button type="button" className="font-bold underline" onClick={() => setRailPools((current) => ({ ...current, [rail.id]: { ...current[rail.id], failed: false } }))}>Opnieuw proberen</button>
                )}
              </div>
            )}
            {railIndex === insertIndex && insertAfterFirstRail}
          </Fragment>
        ))}
        {canSearchMore && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setPageBudget((limit) => limit + MAX_RAIL_PAGES)}
              className="rounded-full border border-blue-400/30 bg-blue-500/15 px-6 py-3 text-sm font-semibold text-blue-100 transition hover:bg-blue-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:cursor-wait disabled:opacity-60"
            >
              Verder zoeken
            </button>
          </div>
        )}
      </div>
    );
  }

  const availablePlatforms = new Set(selectedPlatforms);
  // Zoeken toont ook films die niet op jouw diensten staan, in een aparte groep.
  const isSearchView = libraryView === 'discover' && Boolean(searchQuery.trim());
  const isUnavailable = (movie: Movie) => {
    if (libraryView === 'watchlist') return availablePlatforms.size > 0 && !movie.providers?.some((provider) => availablePlatforms.has(provider.provider_name));
    if (isSearchView) return !movie.providers?.some((provider) => availablePlatforms.size === 0 || availablePlatforms.has(provider.provider_name));
    return false;
  };
  // Watchlist: eerst wat je nu kunt kijken, daaronder apart wat niet op jouw diensten staat.
  const unavailableMovies = displayedMovies.filter(isUnavailable);
  const movieSections: Array<{ key: string; title?: string; hint?: string; movies: Movie[] }> =
    (libraryView === 'watchlist' || isSearchView) && unavailableMovies.length
      ? [
          { key: 'available', title: isSearchView ? 'Te zien op jouw diensten' : 'Nu te kijken', movies: displayedMovies.filter((movie) => !isUnavailable(movie)) },
          isSearchView
            ? { key: 'unavailable', title: 'Andere resultaten', hint: 'niet op jouw diensten, wel te bewaren of te beoordelen', movies: unavailableMovies }
            : { key: 'unavailable', title: 'Niet op jouw diensten', hint: 'vink een dienst aan in de menubalk om ze te kunnen kijken', movies: unavailableMovies },
        ].filter((section) => section.movies.length > 0)
      : [{ key: 'all', title: sectionAction && libraryView === 'watchlist' ? 'Bewaarde films' : undefined, movies: displayedMovies }];
  const removeFromWatchlist = (movie: Movie) => {
    onToggleWatchlist(movie);
    setRemovedFromWatchlist(movie);
  };

  return (
    <section className="min-w-0 space-y-4 text-slate-100">
      {libraryView === 'watchlist' && removedFromWatchlist && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-sky-200/20 bg-[#173553]/80 px-3 py-2 text-xs text-sky-50">
          <span><strong className="text-white">{removedFromWatchlist.title}</strong> is van je watchlist gehaald.</span>
          <button
            type="button"
            onClick={() => { onToggleWatchlist(removedFromWatchlist); setRemovedFromWatchlist(null); }}
            className="font-bold text-white underline underline-offset-2 hover:text-sky-200"
          >
            Ongedaan maken
          </button>
        </div>
      )}
      {heading && (
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight text-slate-100">{heading}</h2>
          <span className="text-xs text-neutral-100">{displayedMovies.length} films</span>
        </div>
      )}

      {movieSections.map((section) => (
      <div key={section.key} className="space-y-3">
      {(section.title || (section === movieSections[0] && sectionAction)) && (
        <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 ${section.key === 'unavailable' && movieSections.length > 1 ? 'border-t border-sky-200/15 pt-6' : ''}`}>
          {section.title ? (
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h2 className="text-lg font-bold tracking-tight text-slate-100">{section.title}</h2>
              <span className="text-xs text-slate-400">{section.movies.length} {section.movies.length === 1 ? 'film' : 'films'}</span>
              {section.hint && <span className="text-xs text-slate-400">· {section.hint}</span>}
            </div>
          ) : <span className="text-xs text-slate-400">{section.movies.length} {section.movies.length === 1 ? 'film' : 'films'}</span>}
          {section === movieSections[0] && sectionAction}
        </div>
      )}
      <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:gap-x-4">
        {section.movies.map((movie) => (
          <MovieCard
            key={movie.id}
            movie={movie}
            watchlistIds={watchlistIds}
            watchedIds={watchedIds}
            onSelectMovie={onSelectMovie}
            ratings={ratings}
            onEditRating={onEditRating}
            onToggleWatchlist={libraryView === 'watchlist' ? removeFromWatchlist : onToggleWatchlist}
            onToggleWatched={onToggleWatched}
            onSelectPerson={onSelectPerson}
            variant={libraryView === 'watchlist' ? 'watchlist' : libraryView === 'watched' ? 'watched' : 'default'}
            unavailable={isUnavailable(movie)}
            releaseLabel={libraryView === 'cinema' ? cinemaReleaseLabel(movie) : null}
            highlightUserRating={libraryView === 'watched'}
            compactPoster={libraryView === 'watched' || libraryView === 'watchlist'}
            showWatchedBadge={libraryView === 'discover' && Boolean(searchQuery.trim())}
          />
        ))}
      </div>
      </div>
      ))}
    </section>
  );
}