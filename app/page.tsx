'use client';

import { startTransition, useCallback, useState, useEffect, useMemo, useRef, type FormEvent } from 'react';
import { isAuthRetryableFetchError, type User } from '@supabase/supabase-js';
import LandingView from '../components/LandingView';
import SiteFooter from '../components/SiteFooter';
import RegisterFlow from '../components/RegisterFlow';
import { ONBOARDING_MOVIES as ONBOARDING_FAVORITES, canFinishTasteSelection, toOnboardingMovie, type OnboardingMovie, type MovieReaction } from '../lib/recommendations/onboardingCatalog';
import ProfileView from '../components/ProfileView';
import { StampCelebration } from '../components/StampPassport';
import RatingMoment from '../components/RatingMoment';
import { buildStamps, newlyEarned, type Stamp } from '../lib/filmmatch/stamps';
import DashboardHeader from '../components/DashboardHeader';
import FriendActivityPage from '../components/FriendActivityPage';
import WatchTogetherPage from '../components/WatchTogetherPage';
import FriendsTabs from '../components/FriendsTabs';
import Top50Page from '../components/Top50Page';
import { useTopMovies } from '../lib/top50/useTopMovies';
import ChatDialog from '../components/ChatDialog';
import ChatList from '../components/ChatList';
import { chatKey, readChatTarget, type ChatTarget } from '../lib/chat/chat';
import { useChats } from '../lib/chat/useChats';
import HeroSpotlight from '../components/HeroSpotlight';
import DismissedToast from '../components/DismissedToast';
import DismissedMovies from '../components/DismissedMovies';
import Icon from '../components/Icon';
import QuickLinks from '../components/QuickLinks';
import { ACCOUNT_INVITE_KEY, readInvite } from '../lib/friends/invite';
import { useInvite } from '../lib/friends/useInvite';
import AuthPage from '../components/AuthPage';
import MovieGrid from '../components/MovieGrid';
import MovieRatingDialog from '../components/MovieRatingDialog';
import TopNavigation from '../components/Topnavigation';
import type { DiscoveryMode, FriendActivityItem, LibraryView, Movie, MovieRating } from '../components/types';
import FriendPicksRail from '../components/FriendPicksRail';
import { InstallAppBanner } from '../components/InstallApp';
import LocalRegistrationPreview from '../components/LocalRegistrationPreview';
import NotificationPrompt from '../components/NotificationPrompt';
import PersonHeader from '../components/PersonHeader';
import { LibraryBanner, LibrarySortControls } from '../components/LibraryBanner';
import { useFriendRatings } from '../lib/friends/useFriendData';
import { groupFriendRatingsByMovie } from '../lib/friends/friendInsights';
import { createSupabaseBrowserClient } from '../lib/supabase/client';
import { calculateMatchScore, type MatchPreferences, type MovieTasteSignals, type RatedMovieTasteSignals } from '@/lib/recommendations/matchScore';
import {
  ALL_PLATFORM_NAMES, FIVE_PLATFORMS, TARGET_DISCOVERY_COUNT, buildWatchedStats, chooseRecommendationSeedIds, computePreferredGenres, mapMovieResults,
  filterLibraryMovies, platformsWithProviderLogos,
  type AppView, currentProviders, type MovieApiResult, type MovieTasteMetadata, type PersonSearchResult,
} from '../lib/filmmatch/catalog';
import { ACCOUNT_DRAFT_KEY, clearOnboardingDraft, packAccountDraft, readAccountDraft, readOnboardingDraft, storeOnboardingDraft, type OnboardingDraft } from '../lib/filmmatch/onboardingDraft';
import { useLibrarySort } from '../lib/filmmatch/useLibrarySort';
import { useDailyFive } from '../lib/filmmatch/useDailyFive';
import { countJudgedGenres, DAILY_FIVE_ENABLED, type DailyFiveAction } from '../lib/filmmatch/dailyFive';
import { DailyFiveBanner, DailyFiveSheet } from '../components/DailyFive';
import HowItWorksContent from '../components/HowItWorks';
import { fetchCatalogMovies, fetchFriendsActivity, fetchSeedRecommendations } from '../lib/filmmatch/requests';

function FilmMatchApp() {
  const [currentView, setCurrentView] = useState<AppView>('landing');
  const [watchTogetherFriendId, setWatchTogetherFriendId] = useState('');
  const [viewHistory, setViewHistory] = useState<AppView[]>([]);
  // Welk tabblad het profiel moet tonen bij openen (tandwiel = Instellingen).
  const [profileTabRequest, setProfileTabRequest] = useState<{ tab: 'taste' | 'stamps' | 'settings'; id: number }>({ tab: 'taste', id: 0 });
  const navigateToView = (view: AppView) => {
    if (view !== currentView) setViewHistory((history) => [...history, currentView]);
    setCurrentView(view);
  };
  // Pagina die geopend moet worden na het tikken op een pushmelding.
  const pendingOpenRef = useRef<'friends' | 'watchlist' | 'help' | 'chat' | { film: number } | null>(null);
  // Vragenpagina binnen de app: welke vraag openklappen.
  const [helpQuestion, setHelpQuestion] = useState<string | null>(null);
  const openHelp = (question: string | null = null) => {
    setHelpQuestion(question);
    navigateToView('help');
  };
  const goBackToPreviousView = () => {
    const prev = viewHistory[viewHistory.length - 1] || 'dashboard';
    setViewHistory((h) => h.slice(0, -1));
    setCurrentView(prev);
  };

  // Registratie: 1 = diensten, 2 = films, 3 = account (alleen als je nog niet bent ingelogd).
  const [registerStep, setRegisterStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [signupEmailSent, setSignupEmailSent] = useState(false);
  // Welkomstbericht op Aanbevolen, direct na het afronden van de registratie.
  const [showWelcome, setShowWelcome] = useState(false);
  const [libraryView, setLibraryView] = useState<LibraryView>('discover');
  // Naar een andere pagina? Dan bovenaan beginnen (vooral op telefoons stond je anders halverwege).
  const pageKey = `${currentView}:${libraryView}`;
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'auto' });
  }, [pageKey]);
  const [previousLibraryView, setPreviousLibraryView] = useState<LibraryView>('discover');
  const [discoveryMode, setDiscoveryMode] = useState<DiscoveryMode>('recommended');
  const { librarySort, chooseLibrarySort } = useLibrarySort(libraryView);
  // Bioscoop: wat nu draait, of wat binnenkort uitkomt.
  const [cinemaMode, setCinemaMode] = useState<'now' | 'upcoming'>('now');
  const [library, setLibrary] = useState<{ watchlist: Movie[]; watched: Movie[] }>({ watchlist: [], watched: [] });

  const [loadedMovies, setLoadedMovies] = useState<Movie[]>([]);
  // Slim zoeken: titel waarvan we denken dat je hem bedoelde (bij een typfout).
  const [searchSuggestion, setSearchSuggestion] = useState<{ query: string; title: string } | null>(null);
  const [friendsActivity, setFriendsActivity] = useState<FriendActivityItem[]>([]);
  const [friendsList, setFriendsList] = useState<Array<{ id: string; display_name: string }>>([]);
  // Aantal open vriendschapsverzoeken aan jou (rood bolletje bij Mijn Vrienden).
  const [friendRequestCount, setFriendRequestCount] = useState(0);
  // Cijfers van vrienden, zodat de filmspotlight kan laten zien wat je vrienden ervan vonden.
  const friendIdsForRatings = useMemo(() => friendsList.map((friend) => friend.id), [friendsList]);
  const { rows: friendRatingRows, avatars: friendAvatarIds } = useFriendRatings(friendIdsForRatings);
  const friendRatingsByMovie = useMemo(
    () => groupFriendRatingsByMovie(friendRatingRows, friendsList, friendAvatarIds),
    [friendRatingRows, friendAvatarIds, friendsList]
  );
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [movieLoadError, setMovieLoadError] = useState('');
  const [visibleMovieLimit, setVisibleMovieLimit] = useState(TARGET_DISCOVERY_COUNT);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(ALL_PLATFORM_NAMES);
  const [minimumImdbRating, setMinimumImdbRating] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPerson, setSelectedPerson] = useState<PersonSearchResult | null>(null);

  const handleSearchQueryChange = (val: string) => {
    if (val.trim() !== '') {
      // Een geopende film dicht en naar boven, anders staan de resultaten buiten beeld.
      setSpotlightMovieId(null);
      setSelectedSpotlightMovie(null);
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'instant' });
      if (currentView !== 'dashboard') setCurrentView('dashboard');
      if (libraryView !== 'discover') {
        setPreviousLibraryView(libraryView);
        setLibraryView('discover');
      }
    } else if (previousLibraryView !== libraryView) {
      setLibraryView(previousLibraryView);
    }
    setSearchQuery(val);
  };

  useEffect(() => {
    if (!selectedPerson) return;
    const controller = new AbortController();
    fetch(`/api/movies?personDetails=${selectedPerson.id}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.person) return;
        setSelectedPerson((cur) => (cur?.id === selectedPerson.id ? { ...cur, ...data.person } : cur));
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') console.error('Persoonsgegevens konden niet worden geladen:', err);
      });
    return () => controller.abort();
  }, [selectedPerson?.id]);

  const [spotlightMovieId, setSpotlightMovieId] = useState<number | null>(null);
  const [selectedSpotlightMovie, setSelectedSpotlightMovie] = useState<Movie | null>(null);
  const [chosenPlatforms, setChosenPlatforms] = useState<string[]>([]);
  const [selectedFavorites, setSelectedFavorites] = useState<number[]>([]);
  const [dislikedMovieIds, setDislikedMovieIds] = useState<number[]>([]);
  const [unseenMovieIds, setUnseenMovieIds] = useState<number[]>([]);
  const [movieRatings, setMovieRatings] = useState<MovieRating[]>([]);
  const [ratingMovie, setRatingMovie] = useState<{ movie: Movie; alreadyWatched: boolean } | null>(null);
  const [draftMovieRating, setDraftMovieRating] = useState<number | null>(null);
  const [ratingSaving, setRatingSaving] = useState(false);
  // Bioscoopkaartje na het geven van een cijfer; daarna pas de stempels die je ermee verdiende.
  const [ratingMoment, setRatingMoment] = useState<{ title: string; rating: number } | null>(null);
  const [newStamps, setNewStamps] = useState<Stamp[]>([]);
  // TMDB-aanbevelingen op basis van films die de gebruiker goed vond.
  const [seedRecommendations, setSeedRecommendations] = useState<{ movies: Movie[]; recommendedBy: Map<number, number[]> }>(
    () => ({ movies: [], recommendedBy: new Map() })
  );
  const [tasteMovieMetadata, setTasteMovieMetadata] = useState<Record<number, MovieTasteMetadata>>({});
  const [releaseYearBefore, setReleaseYearBefore] = useState<number | null>(null);
  const [maxRuntimeMinutes, setMaxRuntimeMinutes] = useState<number | null>(null);
  const [dislikedGenres, setDislikedGenres] = useState<string[]>([]);
  const toggleDislikedGenre = (genre: string) => setDislikedGenres((current) =>
    current.includes(genre) ? current.filter((item) => item !== genre) : [...current, genre]);
  const [favoriteDirectors, setFavoriteDirectors] = useState<string[]>([]);
  const [favoriteCast, setFavoriteCast] = useState<string[]>([]);
  const [favoritePersonQuery, setFavoritePersonQuery] = useState('');
  const [favoritePersonMatches, setFavoritePersonMatches] = useState<PersonSearchResult[]>([]);
  const [favoritePersonLoading, setFavoritePersonLoading] = useState(false);

  useEffect(() => {
    const query = favoritePersonQuery.trim();
    if (query.length < 2 || currentView !== 'profile') return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setFavoritePersonLoading(true);
      try {
        const response = await fetch('/api/movies?people=' + encodeURIComponent(query), { signal: controller.signal });
        const data = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setFavoritePersonMatches(Array.isArray(data?.people) ? data.people : []);
      } catch {
        if (!controller.signal.aborted) setFavoritePersonMatches([]);
      } finally {
        if (!controller.signal.aborted) setFavoritePersonLoading(false);
      }
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [favoritePersonQuery, currentView]);

  const updateFavoritePersonQuery = (query: string) => {
    setFavoritePersonQuery(query);
    setFavoritePersonMatches([]);
    setFavoritePersonLoading(query.trim().length >= 2);
  };
  const addFavoritePerson = (person: PersonSearchResult) => {
    const update = (names: string[]) => names.includes(person.name) ? names : [...names, person.name];
    if (person.known_for_department === 'Directing') setFavoriteDirectors(update);
    else setFavoriteCast(update);
    updateFavoritePersonQuery('');
  };
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  // Gesprekken met vrienden, en welk gesprek nu open is.
  const chatState = useChats(authUserId);
  const refreshChats = chatState.refresh;
  // FilmMatch Top 50: de best beoordeelde films van alle gebruikers.
  const top50 = useTopMovies(authUserId);
  const [chatTarget, setChatTarget] = useState<ChatTarget | null>(null);
  const chatSentRef = useRef(false);
  const [notificationTopic, setNotificationTopic] = useState<'watchlist' | 'chat'>('watchlist');
  const [chatPrompts, setChatPrompts] = useState(0);
  const openChat = useCallback((friendId: string, movieId: number) => { chatSentRef.current = false; setChatTarget({ friendId, movieId }); }, []);
  const closeChat = useCallback(() => {
    setChatTarget(null);
    // Net iets gestuurd? Dan is dit het moment om een seintje bij een antwoord aan te bieden.
    if (chatSentRef.current) { setNotificationTopic('chat'); setChatPrompts((count) => count + 1); }
  }, []);
  const [authReady, setAuthReady] = useState(false);
  const authUserRef = useRef<string | null>(null);
  const authRevision = useRef(0);
  const onboardingDraftRef = useRef(false);
  const [displayName, setDisplayName] = useState('');
  // Gekozen filmavatar (zie components/FilmAvatar.tsx).
  const [avatarId, setAvatarId] = useState<string | null>(null);
  // Poppetje dat je tijdens de registratie kiest.
  const [registerAvatarId, setRegisterAvatarId] = useState<string | null>(null);
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
  const passwordsMatch = accountPassword.length > 0 && accountPassword === confirmPassword;
  const canCreateAccount = Boolean(displayName.trim() && accountEmail.trim() && accountPassword.length >= 8 && passwordsMatch);

  const resetAuthenticatedState = () => {
    authUserRef.current = null;
    onboardingDraftRef.current = false;
    setShowWelcome(false);
    setAuthUserId(null);
    setAccountEmail('');
    setDisplayName('');
    setAvatarId(null);
    setLibrary({ watchlist: [], watched: [] });
    setMovieRatings([]);
    setNewStamps([]);
    setRatingMoment(null);
    setFriendsActivity([]);
    setFriendsList([]);
    setFriendRequestCount(0);
    setChosenPlatforms([]);
    setSelectedPlatforms(ALL_PLATFORM_NAMES);
    setSelectedFavorites([]);
    setDislikedMovieIds([]);
    setUnseenMovieIds([]);
    setTasteMovieMetadata({});
    setDislikedGenres([]);
    setFavoriteDirectors([]);
    setFavoriteCast([]);
    setReleaseYearBefore(null);
    setMaxRuntimeMinutes(null);
    setRatingMovie(null);
    setSelectedSpotlightMovie(null);
    setSpotlightMovieId(null);
    setSelectedPerson(null);
    setSearchQuery('');
    setViewHistory([]);
  };

  const handleResetToHome = () => {
    setCurrentView('dashboard');
    setLibraryView('discover');
    setPreviousLibraryView('discover');
    setDiscoveryMode('recommended');
    setSearchQuery('');
    setSelectedPerson(null);
    setSpotlightMovieId(null);
    setSelectedSpotlightMovie(null);
    setMinimumImdbRating(0);
    setReleaseYearBefore(null);
    setMaxRuntimeMinutes(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSelectPerson = async (name: string) => {
    setCurrentView('dashboard');
    if (libraryView !== 'discover') {
      setPreviousLibraryView(libraryView);
      setLibraryView('discover');
    }
    setSpotlightMovieId(null);
    setSelectedSpotlightMovie(null);

    try {
      const res = await fetch(`/api/movies?people=${encodeURIComponent(name)}`);
      if (res.ok) {
        const data = await res.json();
        const match = data.people?.[0];
        if (match) {
          selectPerson(match);
          return;
        }
      }
    } catch (err) {
      console.error(err);
    }
    setSearchQuery(name);
  };

  const rememberOnboardingMovies = (items: OnboardingMovie[]) => {
    setTasteMovieMetadata((current) => ({ ...current, ...Object.fromEntries(items.map((movie) => [movie.id, {
      ...movie, release_date: movie.year ? movie.year + '-01-01' : '', runtime_minutes: null,
    }])) }));
  };
  const recordOnboardingReaction = (movie: OnboardingMovie, reaction: MovieReaction | null) => {
    rememberOnboardingMovies([movie]);
    setSelectedFavorites((ids) => [...ids.filter((id) => id !== movie.id), ...(reaction === 'like' ? [movie.id] : [])]);
    setDislikedMovieIds((ids) => [...ids.filter((id) => id !== movie.id), ...(reaction === 'dislike' ? [movie.id] : [])]);
    setUnseenMovieIds((ids) => [...ids.filter((id) => id !== movie.id), ...(reaction === 'unseen' ? [movie.id] : [])]);
  };
  const onboardingChoices = useMemo(() => ONBOARDING_FAVORITES.map((movie) => ({
    ...movie, ...(toOnboardingMovie(tasteMovieMetadata[movie.id]) || {}),
  })), [tasteMovieMetadata]);
  const savedTasteMovies = useMemo(() => Object.values(tasteMovieMetadata).map(toOnboardingMovie).filter((movie): movie is OnboardingMovie => movie !== null), [tasteMovieMetadata]);
  const tasteById = useMemo(() => new Map<number, MovieTasteSignals>([
    ...ONBOARDING_FAVORITES, ...library.watchlist, ...library.watched, ...Object.values(tasteMovieMetadata),
  ].map((movie) => [movie.id, { ...movie, genres: movie.genres || [] }])), [library, tasteMovieMetadata]);
  const favoriteMovies = useMemo<MovieTasteSignals[]>(
    () => [...new Set(selectedFavorites)].map((id) => tasteById.get(id) || { id, genres: [] }),
    [selectedFavorites, tasteById]
  );
  const dislikedMovies = useMemo<MovieTasteSignals[]>(
    () => [...new Set(dislikedMovieIds)].filter((id) => !selectedFavorites.includes(id)).map((id) => tasteById.get(id) || { id, genres: [] }),
    [dislikedMovieIds, selectedFavorites, tasteById]
  );
  const tasteMetadataIds = [...new Set([...selectedFavorites, ...dislikedMovieIds, ...movieRatings.map((rating) => rating.movie_id), ...library.watched.map((movie) => movie.id), ...library.watchlist.map((movie) => movie.id)])].sort((a, b) => a - b).join(',');
  useEffect(() => {
    if (!authUserId || !tasteMetadataIds) return;
    const controller = new AbortController();
    const ids = tasteMetadataIds.split(',');
    void (async () => {
      const metadata: OnboardingMovie[] = [];
      const imdbRatings = new Map<number, { rating: string; votes: number | null }>();
      // Speelduur en taal: oudere films in je lijsten zijn opgeslagen zonder deze gegevens.
      // Titel en poster: daar staat soms nog de vertaalde versie ("De Leeuwenkoning").
      const movieFacts = new Map<number, { title?: string; poster_path?: string; runtime_minutes: number | null; original_language: string | null }>();
      // Diensten: een film kan intussen ergens af zijn, of er juist bij zijn gekomen.
      const providersNow = new Map<number, Movie['providers']>();
      try {
        for (let offset = 0; offset < ids.length; offset += 25) {
          const response = await fetch(`/api/movies?metadataIds=${ids.slice(offset, offset + 25).join(',')}`, { signal: controller.signal });
          if (!response.ok) continue;
          const data = await response.json();
          if (controller.signal.aborted) return;
          const films: MovieApiResult[] = Array.isArray(data.movies) ? data.movies : [];
          for (const film of films) {
            const providers = currentProviders(film);
            if (providers) providersNow.set(film.id, providers);
            if (film.rating_source === 'IMDb' && film.rating) imdbRatings.set(film.id, { rating: String(film.rating), votes: typeof film.imdb_votes === 'number' ? film.imdb_votes : null });
            if (film.runtime_minutes || film.original_language) movieFacts.set(film.id, { title: film.title, poster_path: film.poster_path, runtime_minutes: film.runtime_minutes ?? null, original_language: film.original_language ?? null });
          }
          const items = films.map(toOnboardingMovie).filter((movie: OnboardingMovie | null): movie is OnboardingMovie => movie !== null);
          metadata.push(...items);
        }
      } catch { /* Existing catalog and saved metadata remain usable. */ }
      if (controller.signal.aborted) return;
      if (metadata.length) rememberOnboardingMovies(metadata);
      if (imdbRatings.size || movieFacts.size || providersNow.size) {
        const updateRatings = (saved: Movie): Movie => {
          const movie = { ...saved, providers: providersNow.get(saved.id) ?? saved.providers };
          const facts = movieFacts.get(movie.id);
          const withFacts = facts ? {
            ...movie,
            title: facts.title || movie.title,
            poster_path: facts.poster_path || movie.poster_path,
            runtime_minutes: movie.runtime_minutes || facts.runtime_minutes,
            original_language: movie.original_language || facts.original_language,
          } : movie;
          const fresh = imdbRatings.get(movie.id);
          return fresh ? { ...withFacts, rating: fresh.rating, rating_source: 'IMDb', imdb_votes: fresh.votes ?? movie.imdb_votes ?? null } : withFacts;
        };
        setLibrary((current) => ({ watchlist: current.watchlist.map(updateRatings), watched: current.watched.map(updateRatings) }));
        setSelectedSpotlightMovie((current) => current ? updateRatings(current) : current);
      }
    })();
    return () => controller.abort();
  }, [authUserId, tasteMetadataIds]);

  const ratedMovies = useMemo<RatedMovieTasteSignals[]>(
    () => movieRatings.map((mr) => ({
      ...(tasteById.get(mr.movie_id) || { id: mr.movie_id, genres: [] }),
      rating: mr.rating,
    })),
    [movieRatings, tasteById]
  );

  const watchlistMovies = useMemo<MovieTasteSignals[]>(
    () => library.watchlist.map((movie) => tasteById.get(movie.id) || { ...movie, genres: movie.genres || [] }),
    [library.watchlist, tasteById]
  );

  const matchPreferences = useMemo<MatchPreferences>(
    () => ({ favoriteMovies, ratedMovies, dislikedMovies, watchlistMovies, offeredMovies: ONBOARDING_FAVORITES, dislikedGenres, favoriteDirectors, favoriteCast, recommendedBy: seedRecommendations.recommendedBy }),
    [favoriteMovies, ratedMovies, dislikedMovies, watchlistMovies, dislikedGenres, favoriteDirectors, favoriteCast, seedRecommendations.recommendedBy]
  );

  // De films waarop de aanbevelingen gebaseerd worden: eerst je hoogste cijfers (8+), daarna je favorieten.
  const recommendationSeedIds = useMemo(
    () => chooseRecommendationSeedIds(movieRatings, selectedFavorites, tasteById),
    [movieRatings, selectedFavorites, tasteById]
  );

  const includeSeedCandidates = libraryView === 'discover' && !searchQuery.trim() && !selectedPerson;
  const movies = useMemo(() => {
    const judgedIds = new Set([...selectedFavorites, ...dislikedMovieIds, ...movieRatings.map((item) => item.movie_id)]);
    const seedCandidates = includeSeedCandidates
      ? seedRecommendations.movies
          .filter((movie) => !judgedIds.has(movie.id))
          .sort((a, b) => (seedRecommendations.recommendedBy.get(b.id)?.length ?? 0) - (seedRecommendations.recommendedBy.get(a.id)?.length ?? 0))
      : [];
    const seenIds = new Set<number>();
    // Aanbevelingen eerst, zodat ze niet wegvallen als de lijst later wordt ingekort.
    return [...seedCandidates, ...loadedMovies]
      .filter((movie) => {
        if (seenIds.has(movie.id)) return false;
        seenIds.add(movie.id);
        return true;
      })
      .map((movie) => ({
        ...movie,
        match_percentage: calculateMatchScore({ ...movie, genres: movie.genres || [] }, matchPreferences),
      }));
  }, [loadedMovies, seedRecommendations, includeSeedCandidates, selectedFavorites, dislikedMovieIds, movieRatings, matchPreferences]);

  const ratingsByMovieId = useMemo(
    () => Object.fromEntries(movieRatings.map((mr) => [mr.movie_id, mr.rating])),
    [movieRatings]
  );

  // Jouw 5 van vandaag: gekozen uit de aanbevelingen, alleen films die je nog niet kent.
  const [dailyFiveOpen, setDailyFiveOpen] = useState(false);
  const dailyFiveJudgedIds = useMemo(() => [
    ...selectedFavorites, ...dislikedMovieIds, ...movieRatings.map((item) => item.movie_id),
    ...library.watched.map((movie) => movie.id), ...library.watchlist.map((movie) => movie.id),
  ], [selectedFavorites, dislikedMovieIds, movieRatings, library]);
  const dailyFiveGenreCounts = useMemo(() => countJudgedGenres([...favoriteMovies, ...ratedMovies, ...dislikedMovies], dislikedGenres), [favoriteMovies, ratedMovies, dislikedMovies, dislikedGenres]);
  const dailyFive = useDailyFive({
    userId: authUserId,
    candidates: movies,
    candidatesReady: DAILY_FIVE_ENABLED && includeSeedCandidates && discoveryMode === 'recommended' && !loading && loadedMovies.length > 0,
    judgedIds: dailyFiveJudgedIds,
    platforms: selectedPlatforms,
    genreCounts: dailyFiveGenreCounts,
  });
  // Na de vijfde film: de beste match van dit moment, met je nieuwste antwoorden meegerekend.
  const dailyFiveTip = useMemo(() => {
    if (!dailyFiveOpen || !dailyFive.state || dailyFive.remaining > 0) return null;
    const known = new Set([...dailyFiveJudgedIds, ...dailyFive.state.movies.map((movie) => movie.id)]);
    return movies
      .filter((movie) => !known.has(movie.id) && movie.poster_path && movie.providers?.some((provider) => selectedPlatforms.includes(provider.provider_name)))
      .reduce<Movie | null>((best, movie) => (!best || (movie.match_percentage ?? 0) > (best.match_percentage ?? 0) ? movie : best), null);
  }, [dailyFiveOpen, dailyFive.state, dailyFive.remaining, dailyFiveJudgedIds, movies, selectedPlatforms]);

  const preferredGenres = useMemo(() => computePreferredGenres(favoriteMovies, ratedMovies), [favoriteMovies, ratedMovies]);

  const profileTasteMovies = useMemo(() => {
    const byId = new Map<number, string[]>();
    [...favoriteMovies, ...ratedMovies].forEach((movie) => {
      const watched = library.watched.find((item) => item.id === movie.id);
      byId.set(movie.id, Array.from(new Set([
        ...(byId.get(movie.id) || []), ...(movie.genres || []), ...(watched?.genres || []),
      ])));
    });
    return byId;
  }, [favoriteMovies, ratedMovies, library.watched]);
  const profileTopGenres = useMemo(() => {
    const counts = new Map<string, number>();
    profileTasteMovies.forEach((genres) => genres.forEach((genre) => counts.set(genre, (counts.get(genre) || 0) + 1)));
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [profileTasteMovies]);
  const genreOptions = useMemo(() => Array.from(new Set([
    'Actie', 'Avontuur', 'Animatie', 'Komedie', 'Misdaad', 'Drama',
    'Familie', 'Fantasy', 'Historisch', 'Horror', 'Muziek', 'Mysterie', 'Romantiek',
    'Sciencefiction', 'Thriller', 'Oorlog', 'Western', ...dislikedGenres,
    ...ONBOARDING_FAVORITES.flatMap((movie) => movie.genres),
  ])).sort((a, b) => a.localeCompare(b, 'nl')), [dislikedGenres]);
  const profileHeaderPosters = useMemo(() => {
    const posters = new Map<number, { id: number; title: string; poster_path: string }>();
    [...library.watched, ...onboardingChoices.filter((movie) => selectedFavorites.includes(movie.id)), ...savedTasteMovies.filter((movie) => selectedFavorites.includes(movie.id))]
      .forEach((movie) => { if (movie.poster_path && !posters.has(movie.id)) posters.set(movie.id, { id: movie.id, title: movie.title, poster_path: movie.poster_path }); });
    return Array.from(posters.values()).slice(0, 5);
  }, [library.watched, selectedFavorites, onboardingChoices, savedTasteMovies]);

  const inviteNotice = useInvite(authUserId, authReady && currentView === 'dashboard');

  const loadFriendRequestCount = async (userId: string) => {
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      const { data, error } = await supabase.rpc('fm_friend_requests');
      if (error || authUserRef.current !== userId) return;
      const requests: Array<{ incoming: boolean }> = data ?? [];
      setFriendRequestCount(requests.filter((request) => request.incoming).length);
    } catch {
      // Zonder teller werkt de rest gewoon.
    }
  };

  const loadFriendsActivity = async (userId: string) => {
    void loadFriendRequestCount(userId);
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      const { data, error } = await supabase.rpc('fm_mutual_friends');
      if (authUserRef.current !== userId) return;
      if (error) throw error;
      const profiles: { id: string; display_name: string }[] = data ?? [];
      setFriendsList(profiles);
      const activity = await fetchFriendsActivity(supabase, profiles);
      if (authUserRef.current !== userId) return;
      setFriendsActivity(activity);
    } catch (e) {
      console.warn('Friends activity load error:', e);
    }
  };

  // Kom je terug naar de site (ander tabblad, telefoon ontgrendeld)? Kijk dan of er nieuwe verzoeken zijn.
  const requestCountLoaderRef = useRef(loadFriendRequestCount);
  useEffect(() => { requestCountLoaderRef.current = loadFriendRequestCount; });
  useEffect(() => {
    if (!authUserId) return;
    const refresh = () => { if (document.visibilityState === 'visible') void requestCountLoaderRef.current(authUserId); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [authUserId]);

  // "Meer uitleg" bij het matchpercentage: vragenpagina binnen de app openen.
  const openHelpRef = useRef(openHelp);
  useEffect(() => { openHelpRef.current = openHelp; });
  useEffect(() => {
    const onOpenHelp = (event: Event) => {
      event.preventDefault();
      openHelpRef.current(event instanceof CustomEvent && typeof event.detail === 'string' ? event.detail : null);
    };
    window.addEventListener('filmmatch:open-help', onOpenHelp);
    return () => window.removeEventListener('filmmatch:open-help', onOpenHelp);
  }, []);

  const loadAuthenticatedUser = async (user: User) => {
    if (authUserRef.current !== user.id) return;
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      const name = profile?.display_name || String(user.user_metadata?.display_name || user.email?.split('@')[0] || 'Gebruiker');
      const services = profile?.streaming_services || ALL_PLATFORM_NAMES;
      const favorites: number[] = [...new Set<number>((profile?.favorite_movie_ids || []).map(Number))];
      const negatives: number[] = [...new Set<number>((profile?.disliked_movie_ids || []).map(Number))].filter((id) => !favorites.includes(id));
      const unseen: number[] = [...new Set<number>((profile?.unseen_movie_ids || []).map(Number))].filter((id) => !favorites.includes(id) && !negatives.includes(id));
      const rawMetadata = profile?.taste_movie_metadata;
      const storedMovies = rawMetadata && typeof rawMetadata === 'object' && !Array.isArray(rawMetadata)
        ? Object.values(rawMetadata).map(toOnboardingMovie).filter((movie): movie is OnboardingMovie => movie !== null) : [];

      const { data: ratingRows } = await supabase.from('movie_ratings').select('movie_id, rating').eq('user_id', user.id);
      const [{ data: watchlistRows }, { data: watchedRows }] = await Promise.all([
        supabase.from('user_watchlist').select('movie_data').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('user_watched').select('movie_data').eq('user_id', user.id).order('created_at', { ascending: false }),
      ]);

      if (authUserRef.current !== user.id) return;
      startTransition(() => {
        setAuthUserId(user.id);
        setAccountEmail(user.email || '');
        setDisplayName(name);
        setChosenPlatforms(services);
        setSelectedPlatforms(services);
        setSelectedFavorites(favorites);
        setDislikedMovieIds(negatives);
        setUnseenMovieIds(unseen);
        setTasteMovieMetadata(Object.fromEntries(storedMovies.map((movie) => [movie.id, { ...movie, release_date: movie.year ? movie.year + '-01-01' : '', runtime_minutes: null }])));
        setLibrary({
          watchlist: (watchlistRows || []).map((r) => r.movie_data as Movie).filter(Boolean),
          watched: (watchedRows || []).map((r) => r.movie_data as Movie).filter(Boolean),
        });
        setMovieRatings((ratingRows || []).map((r) => ({ movie_id: Number(r.movie_id), rating: Number(r.rating) })));
        setDislikedGenres(profile?.disliked_genres || []);
        setAvatarId(typeof profile?.avatar_id === 'string' ? profile.avatar_id : null);
        setFavoriteDirectors(profile?.favorite_directors || []);
        setFavoriteCast(profile?.favorite_cast || []);
        setReleaseYearBefore(profile?.release_year_before ?? null);
        setMaxRuntimeMinutes(profile?.max_runtime_minutes ?? null);
      });
      void loadFriendsActivity(user.id);
      return Boolean(profile?.onboarding_completed);
    } catch (err) {
      console.warn('Profile load error:', err);
    }
  };

  const tasteMetadataFor = (ids: Iterable<number>) => Object.fromEntries([...new Set(ids)].map((id) => {
    const stored = toOnboardingMovie(tasteMovieMetadata[id]) || ONBOARDING_FAVORITES.find((movie) => movie.id === id);
    return [id, stored];
  }).filter((entry) => Boolean(entry[1])));

  const buildOnboardingDraft = (): OnboardingDraft => ({
    savedAt: Date.now(),
    displayName: displayName.trim(),
    avatarId: registerAvatarId,
    services: chosenPlatforms,
    favorites: [...new Set(selectedFavorites)],
    dislikes: [...new Set(dislikedMovieIds)].filter((id) => !selectedFavorites.includes(id)),
    unseen: [...new Set(unseenMovieIds)].filter((id) => !selectedFavorites.includes(id) && !dislikedMovieIds.includes(id)),
    dislikedGenres,
    metadata: tasteMetadataFor([...selectedFavorites, ...dislikedMovieIds, ...unseenMovieIds]),
  });

  // Sla een bewaarde registratie op in het profiel van deze gebruiker.
  const saveOnboardingDraft = async (userId: string, draft: OnboardingDraft): Promise<boolean> => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return false;
    const { error } = await supabase.from('profiles').upsert({
      id: userId,
      ...(draft.displayName ? { display_name: draft.displayName } : {}),
      streaming_services: draft.services,
      favorite_movie_ids: draft.favorites,
      disliked_movie_ids: draft.dislikes,
      unseen_movie_ids: draft.unseen,
      taste_movie_metadata: draft.metadata,
      disliked_genres: draft.dislikedGenres,
      onboarding_completed: true,
    });
    // Apart: lukt dit niet, dan is je registratie toch gelukt en kies je hem later bij je profiel.
    if (!error && draft.avatarId) await supabase.from('profiles').update({ avatar_id: draft.avatarId }).eq('id', userId);
    return !error;
  };

  // Staat je smaak in je profiel, dan is de kopie bij je login niet meer nodig.
  const clearAccountDraft = async () => {
    try { await createSupabaseBrowserClient()?.auth.updateUser({ data: { [ACCOUNT_DRAFT_KEY]: null } }); } catch { /* blijft staan, kan geen kwaad */ }
  };

  // Ingelogd maar nog niet klaar met registreren? Gebruik dan de bewaarde smaak als die er is.
  // Geeft true terug als het profiel daarmee compleet is.
  const finishFromStoredDraft = async (user: User): Promise<boolean> => {
    // Eerst je account: dat werkt ook als je de bevestigingsmail in een andere browser of op je telefoon opent.
    const accountDraft = readAccountDraft(user.user_metadata);
    const draft = accountDraft || readOnboardingDraft();
    if (!draft || !(await saveOnboardingDraft(user.id, draft))) return false;
    clearOnboardingDraft();
    await loadAuthenticatedUser(user);
    setShowWelcome(true);
    if (accountDraft) void clearAccountDraft();
    return true;
  };

  const handleSignUp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const draft = buildOnboardingDraft();
    storeOnboardingDraft(draft);
    const invite = readInvite();
    setAuthLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: accountEmail.trim(),
      password: accountPassword,
      options: { data: { display_name: displayName.trim(), [ACCOUNT_DRAFT_KEY]: packAccountDraft(draft), ...(invite ? { [ACCOUNT_INVITE_KEY]: invite } : {}) }, emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setAuthLoading(false);
      return setAuthError(error.message);
    }
    if (data.session && data.user) {
      authRevision.current++;
      authUserRef.current = data.user.id;
      onboardingDraftRef.current = true;
      setAuthUserId(data.user.id);
      const saved = await saveOnboardingDraft(data.user.id, draft);
      if (saved) clearOnboardingDraft();
      await loadAuthenticatedUser(data.user);
      if (saved) void clearAccountDraft();
      setAuthLoading(false);
      if (authUserRef.current !== data.user.id) return;
      setAuthReady(true);
      if (saved) {
        onboardingDraftRef.current = false;
        setShowWelcome(true);
        setCurrentView('dashboard');
      } else {
        setAuthError('Je account is aangemaakt, maar je smaak kon niet worden opgeslagen. Probeer het opnieuw.');
        setRegisterStep(2);
        setCurrentView('register');
      }
    } else {
      setAuthLoading(false);
      // E-mail moet eerst bevestigd worden; de smaak staat veilig op dit apparaat.
      setSignupEmailSent(true);
    }
  };

  const handleSignIn = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setAuthLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email: loginEmail.trim(), password: loginPassword });
    setAuthLoading(false);
    if (error) return setAuthError(error.message);
    if (data.session && data.user) await finishSignedIn(data.user);
  };

  // Na het inloggen: bewaarde smaak opslaan (als die er is) en naar Aanbevolen of de registratie.
  const finishSignedIn = async (user: User) => {
    authRevision.current++;
    authUserRef.current = user.id;
    setAuthUserId(user.id);
    let onboardingCompleted = await loadAuthenticatedUser(user);
    if (authUserRef.current !== user.id) return;
    if (!onboardingCompleted) onboardingCompleted = await finishFromStoredDraft(user);
    if (authUserRef.current !== user.id) return;
    setAuthReady(true);
    setSignupEmailSent(false);
    if (!onboardingCompleted) { onboardingDraftRef.current = true; setRegisterStep(1); }
    setCurrentView(onboardingCompleted ? 'dashboard' : 'register');
  };

  // Wachten op bevestiging (bijvoorbeeld via je telefoon): probeer op de achtergrond in te loggen
  // met de gegevens die je net invulde. Lukt dat, dan is je e-mail bevestigd en gaat deze pagina vanzelf verder.
  const tryLoginAfterConfirmation = async (manual = false): Promise<void> => {
    if (!accountEmail.trim() || !accountPassword) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const { data, error } = await supabase.auth.signInWithPassword({ email: accountEmail.trim(), password: accountPassword });
    if (error || !data.session || !data.user) {
      if (manual) setAuthNotice('Je e-mail is nog niet bevestigd. Klik eerst op de knop in de mail, en probeer het dan opnieuw.');
      return;
    }
    setAuthNotice('');
    await finishSignedIn(data.user);
  };

  const handleSignOut = async () => {
    authRevision.current++;
    resetAuthenticatedState();
    setLoginPassword('');
    setAuthReady(true);
    setCurrentView('login');
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) setAuthError('Uitloggen kon niet volledig worden afgerond. Probeer het opnieuw.');
    }
  };

  const persistProfile = async (): Promise<boolean> => {
    if (!authUserId) return false;
    const onboarding = currentView === 'register';
    const services = onboarding ? chosenPlatforms : selectedPlatforms;
    if (onboarding && (services.length === 0 || !canFinishTasteSelection(selectedFavorites, dislikedMovieIds))) {
      setAuthError('Kies minimaal één dienst en beoordeel vijf films, waarvan minstens drie positief.');
      return false;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return false;
    setAuthLoading(true);
    setAuthError('');
    setAuthNotice('');
    try {
      const metadata = tasteMetadataFor([...selectedFavorites, ...dislikedMovieIds, ...unseenMovieIds]);
      const { error } = await supabase.from('profiles').upsert({
        id: authUserId, display_name: displayName.trim(), streaming_services: services,
        favorite_movie_ids: [...new Set(selectedFavorites)],
        disliked_movie_ids: [...new Set(dislikedMovieIds)].filter((id) => !selectedFavorites.includes(id)),
        unseen_movie_ids: [...new Set(unseenMovieIds)].filter((id) => !selectedFavorites.includes(id) && !dislikedMovieIds.includes(id)),
        taste_movie_metadata: metadata,
        preferred_genres: preferredGenres, disliked_genres: dislikedGenres,
        favorite_directors: favoriteDirectors, favorite_cast: favoriteCast,
        release_year_before: releaseYearBefore, max_runtime_minutes: maxRuntimeMinutes,
        onboarding_completed: true,
      });
      if (error) throw error;
      setSelectedPlatforms(services);
      onboardingDraftRef.current = false;
      setAuthNotice('Je profiel is opgeslagen.');
      return true;
    } catch {
      setAuthError('Je profiel kon niet worden opgeslagen. Probeer het opnieuw.');
      return false;
    } finally { setAuthLoading(false); }
  };

  const saveProfile = async (): Promise<void> => { await persistProfile(); };

  // Elke 15 seconden (en zodra je terugkomt naar dit tabblad) kijken of je e-mail al bevestigd is.
  const confirmationCheckRef = useRef(tryLoginAfterConfirmation);
  confirmationCheckRef.current = tryLoginAfterConfirmation;
  useEffect(() => {
    if (!signupEmailSent || currentView !== 'register') return;
    const startedAt = Date.now();
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== 'visible' || Date.now() - startedAt > 30 * 60 * 1000) return;
      busy = true;
      try { await confirmationCheckRef.current(); } finally { busy = false; }
    };
    const timer = setInterval(() => { void check(); }, 15000);
    const onReturn = () => { void check(); };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [signupEmailSent, currentView]);

  // Avatar meteen opslaan zodra je er een kiest.
  const changeAvatar = async (id: string): Promise<boolean> => {
    const previous = avatarId;
    setAvatarId(id);
    const supabase = createSupabaseBrowserClient();
    if (!supabase || !authUserId) return false;
    const { error } = await supabase.from('profiles').update({ avatar_id: id }).eq('id', authUserId);
    if (error) {
      setAvatarId(previous);
      return false;
    }
    return true;
  };

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      resetAuthenticatedState();
      setCurrentView('landing');
      setAuthReady(true);
      return;
    }

    let active = true;
    let scheduledCheck: ReturnType<typeof setTimeout> | undefined;
    // Terug van de bevestigingslink in je mail (?auth=confirmed of ?auth=confirmation-failed)?
    // Eén keer uitlezen en daarna uit de adresbalk halen.
    let authResult: string | null = null;
    let openedAuthLink = false;
    try {
      const url = new URL(window.location.href);
      authResult = url.searchParams.get('auth');
      // Geopend via een pushmelding: onthoud naar welke pagina we moeten.
      const open = url.searchParams.get('open');
      if (open === 'friends' || open === 'watchlist' || open === 'help') pendingOpenRef.current = open;
      if (open === 'help') setHelpQuestion(url.searchParams.get('vraag'));
      const chat = open === 'chat' ? readChatTarget(url.searchParams) : null;
      if (chat) { pendingOpenRef.current = 'chat'; setChatTarget(chat); }
      const film = open === 'film' ? Number(url.searchParams.get('film')) : 0;
      if (Number.isSafeInteger(film) && film > 0) pendingOpenRef.current = { film };
      // Geopend via /aanmelden of /inloggen: meteen het juiste scherm tonen.
      // Wie al ingelogd is, wordt hieronder in verifySession alsnog doorgestuurd.
      if (open === 'register' || open === 'login') {
        openedAuthLink = true;
        if (open === 'register') setRegisterStep(1);
        setCurrentView(open);
      }
      if (authResult || open) {
        url.searchParams.delete('auth');
        url.searchParams.delete('open');
        url.searchParams.delete('vraag');
        url.searchParams.delete('met');
        url.searchParams.delete('film');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch { /* geen geldige url */ }
    let networkRetries = 0;
    const verifySession = async () => {
      const result = authResult;
      authResult = null;
      const revision = ++authRevision.current;
      let retrying = false;
      try {
        // Validate the user with Supabase before showing a personal dashboard.
        const { data, error } = await supabase.auth.getUser();
        if (!active || revision !== authRevision.current) return;
        let user = data.user;
        if (!user && error && isAuthRetryableFetchError(error)) {
          // Supabase even niet bereikbaar (slechte verbinding): niet uitloggen, maar de bewaarde sessie gebruiken.
          // Zodra de verbinding terug is ververst Supabase het token en controleren we opnieuw.
          user = (await supabase.auth.getSession()).data.session?.user ?? null;
          if (!active || revision !== authRevision.current) return;
        }
        if (!user) {
          resetAuthenticatedState();
          if (result === 'confirmed' || result === 'confirmation-failed') {
            // Bevestigd, maar niet automatisch ingelogd (bijvoorbeeld link geopend in een andere browser of app).
            setAuthNotice(result === 'confirmed'
              ? 'Je e-mailadres is bevestigd 🎉 Log hieronder in om verder te gaan.'
              : 'We konden je niet automatisch inloggen. Heb je je e-mail net bevestigd? Log dan hieronder in met je e-mailadres en wachtwoord.');
            setCurrentView('login');
            return;
          }
          setCurrentView((view) => view === 'register' || view === 'login' ? view : 'landing');
          return;
        }
        if (authUserRef.current === user.id && onboardingDraftRef.current) return;
        authUserRef.current = user.id;
        setAuthUserId(user.id);
        let onboardingCompleted = await loadAuthenticatedUser(user);
        if (!active || revision !== authRevision.current || authUserRef.current !== user.id) return;
        // Net je e-mail bevestigd? Dan staat je smaak nog op dit apparaat: meteen opslaan.
        if (!onboardingCompleted) onboardingCompleted = await finishFromStoredDraft(user);
        if (!active || revision !== authRevision.current || authUserRef.current !== user.id) return;
        networkRetries = 0;
        if (!onboardingCompleted) {
          onboardingDraftRef.current = true;
          setRegisterStep((step) => step > 2 ? 1 : step);
          if (result === 'confirmed') setAuthNotice('Je e-mailadres is bevestigd 🎉 Stel nog even je smaak in, dan staan je filmtips klaar.');
        }
        const viaAuthLink = openedAuthLink;
        openedAuthLink = false;
        setCurrentView((view) => view === 'login' || view === 'landing' || (viaAuthLink && view === 'register')
          ? (onboardingCompleted ? 'dashboard' : 'register')
          : view);
      } catch {
        if (!active || revision !== authRevision.current) return;
        // Ophalen mislukt (meestal de verbinding) terwijl er wel een bewaarde login is:
        // een paar keer opnieuw proberen in plaats van de gebruiker naar de startpagina te sturen.
        const { data: local } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        if (!active || revision !== authRevision.current) return;
        if (local.session && networkRetries < 3) {
          retrying = true;
          networkRetries++;
          authUserRef.current = null;
          clearTimeout(scheduledCheck);
          scheduledCheck = setTimeout(() => { void verifySession(); }, 1500 * networkRetries);
          return;
        }
        resetAuthenticatedState();
        setCurrentView((view) => view === 'register' || view === 'login' ? view : 'landing');
      } finally {
        if (active && revision === authRevision.current && !retrying) setAuthReady(true);
      }
    };

    // Na inloggen of een tokenverversing de logincookies via de server laten vastzetten (zie proxy.ts).
    const keepSession = () => {
      void fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' }).catch(() => { /* volgende keer beter */ });
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (!active || event === 'INITIAL_SESSION') return;
      if (event === 'SIGNED_OUT') {
        authRevision.current++;
        clearTimeout(scheduledCheck);
        resetAuthenticatedState();
        setCurrentView('login');
        setAuthReady(true);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        // Run database work after the synchronous auth event has finished.
        clearTimeout(scheduledCheck);
        scheduledCheck = setTimeout(() => {
          if (event !== 'USER_UPDATED') keepSession();
          void verifySession();
        }, 0);
      }
    });
    void verifySession();

    return () => {
      active = false;
      authRevision.current++;
      authUserRef.current = null;
      clearTimeout(scheduledCheck);
      subscription.unsubscribe();
    };
  }, []);

  const movieQuery = searchQuery.trim();
  const moviePersonId = selectedPerson?.id;
  const isCinemaRequest = libraryView === 'cinema';
  const movieProviders = isCinemaRequest ? '' : (selectedPlatforms.length ? selectedPlatforms : ALL_PLATFORM_NAMES).join(',');
  const movieGenre = !isCinemaRequest && !movieQuery && !moviePersonId ? preferredGenres[0] ?? '' : '';

  // Fetch only when the actual catalogue query changes.
  useEffect(() => {
    if (!authReady || !authUserId || (libraryView !== 'discover' && libraryView !== 'cinema')) {
      setLoading(false);
      return;
    }

    let isActive = true;
    const controller = new AbortController();
    setLoading(true);

    const timer = setTimeout(async () => {
      setMovieLoadError('');
      try {
        const result = await fetchCatalogMovies({
          cinemaMode: isCinemaRequest ? cinemaMode : null,
          providers: movieProviders,
          query: movieQuery,
          personId: moviePersonId,
          genre: movieGenre,
        }, controller.signal);
        if (!isActive) return;
        setSearchSuggestion(result.didYouMean ? { query: movieQuery, title: result.didYouMean } : null);
        setLoadedMovies(result.movies);
      } catch {
        if (isActive) setMovieLoadError('Films konden niet worden geladen.');
      } finally {
        if (isActive) setLoading(false);
      }
    }, 200);

    return () => {
      isActive = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [authReady, authUserId, libraryView, isCinemaRequest, cinemaMode, movieQuery, moviePersonId, movieProviders, movieGenre]);

  // Haal TMDB-aanbevelingen op voor de films die de gebruiker het best vond.
  const seedProviders = (selectedPlatforms.length ? selectedPlatforms : ALL_PLATFORM_NAMES).join(',');
  useEffect(() => {
    if (!authReady || !authUserId || !recommendationSeedIds) {
      setSeedRecommendations({ movies: [], recommendedBy: new Map() });
      return;
    }
    const controller = new AbortController();
    void (async () => {
      const result = await fetchSeedRecommendations(recommendationSeedIds.split(',').map(Number), seedProviders, controller.signal);
      if (!controller.signal.aborted) setSeedRecommendations(result);
    })();
    return () => controller.abort();
  }, [authReady, authUserId, recommendationSeedIds, seedProviders]);

  const togglePlatform = (name: string) => {
    setSelectedPlatforms((prev) => (prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]));
  };

  // Telt bewaarde films in dit bezoek; bij elke nieuwe mag de vraag om meldingen verschijnen.
  const [watchlistSaves, setWatchlistSaves] = useState(0);

  const toggleWatchlist = async (movie: Movie) => {
    const isSaved = library.watchlist.some((m) => m.id === movie.id);
    // Toch op je watchlist? Dan is hij niet langer "niks voor mij".
    if (!isSaved && dislikedMovieIds.includes(movie.id)) void saveDislikedMovies(dislikedMovieIds.filter((id) => id !== movie.id));
    setLibrary((prev) => ({
      ...prev,
      watchlist: isSaved ? prev.watchlist.filter((m) => m.id !== movie.id) : [movie, ...prev.watchlist],
      watched: prev.watched.filter((m) => m.id !== movie.id),
    }));

    if (!authUserId) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    if (isSaved) {
      await supabase.from('user_watchlist').delete().match({ user_id: authUserId, movie_id: movie.id });
    } else {
      await supabase.from('user_watched').delete().match({ user_id: authUserId, movie_id: movie.id });
      await supabase.from('user_watchlist').upsert({ user_id: authUserId, movie_id: movie.id, movie_data: movie, created_at: new Date().toISOString() });
      setNotificationTopic('watchlist');
      setWatchlistSaves((count) => count + 1);
    }
  };

  const openMovieRating = (movie: Movie) => {
    setRatingMovie({ movie, alreadyWatched: library.watched.some((m) => m.id === movie.id) });
    setDraftMovieRating(ratingsByMovieId[movie.id] ?? null);
  };

  const removeWatched = async (movie: Movie) => {
    setLibrary((prev) => ({ ...prev, watched: prev.watched.filter((m) => m.id !== movie.id) }));
    if (spotlightMovieId === movie.id) {
      setSpotlightMovieId(null);
      setSelectedSpotlightMovie(null);
    }
    if (!authUserId) return;
    const supabase = createSupabaseBrowserClient();
    if (supabase) await supabase.from('user_watched').delete().match({ user_id: authUserId, movie_id: movie.id });
  };

  // Film als gezien opslaan met een cijfer (ook gebruikt door Jouw 5 van vandaag).
  const saveWatchedRating = async (movie: Movie, rating: number) => {
    // Toch gekeken? Dan telt je cijfer, en niet meer "niks voor mij".
    if (dislikedMovieIds.includes(movie.id)) void saveDislikedMovies(dislikedMovieIds.filter((id) => id !== movie.id));
    const supabase = createSupabaseBrowserClient();
    if (supabase && authUserId) {
      await supabase.from('movie_ratings').upsert({ user_id: authUserId, movie_id: movie.id, rating }, { onConflict: 'user_id,movie_id' });
      await supabase.from('user_watched').upsert({ user_id: authUserId, movie_id: movie.id, movie_data: movie, created_at: new Date().toISOString() });
      await supabase.from('user_watchlist').delete().match({ user_id: authUserId, movie_id: movie.id });
    }
    const earned = newlyEarned(
      buildStamps(library.watched, ratingsByMovieId, tasteMovieMetadata),
      buildStamps([movie, ...library.watched.filter((m) => m.id !== movie.id)], { ...ratingsByMovieId, [movie.id]: rating }, tasteMovieMetadata),
    );
    if (earned.length) setNewStamps(earned);
    setMovieRatings((cur) => [...cur.filter((r) => r.movie_id !== movie.id), { movie_id: movie.id, rating }]);
    setLibrary((prev) => ({
      watchlist: prev.watchlist.filter((m) => m.id !== movie.id),
      watched: [movie, ...prev.watched.filter((m) => m.id !== movie.id)],
    }));
  };

  const confirmMovieRating = async () => {
    if (!ratingMovie || draftMovieRating === null) return;
    setRatingSaving(true);
    try {
      const changed = ratingsByMovieId[ratingMovie.movie.id] !== draftMovieRating || !ratingMovie.alreadyWatched;
      await saveWatchedRating(ratingMovie.movie, draftMovieRating);
      if (changed) setRatingMoment({ title: ratingMovie.movie.title, rating: draftMovieRating });
      setRatingMovie(null);
    } finally {
      setRatingSaving(false);
    }
  };

  // "Niks voor mij": telt mee in je smaak, net als een 💔 bij het registreren.
  const saveDislikedMovies = async (ids: number[], added?: Movie): Promise<boolean> => {
    setDislikedMovieIds(ids);
    if (added) setTasteMovieMetadata((current) => ({ ...current, [added.id]: { ...added, genres: added.genres ?? [], runtime_minutes: added.runtime_minutes ?? null } }));
    const supabase = createSupabaseBrowserClient();
    if (!supabase || !authUserId) return false;
    const { error } = await supabase.from('profiles').update({ disliked_movie_ids: ids }).eq('id', authUserId);
    if (error) console.warn('Keuze kon niet worden opgeslagen:', error.message);
    return !error;
  };

  // De knop "Niks voor mij" bij een film: hij verdwijnt uit je tips, met de kans om dat terug te draaien.
  const [dismissedMovie, setDismissedMovie] = useState<{ movie: Movie; failed: boolean } | null>(null);
  const setMovieDismissed = async (movie: Movie, dismissed: boolean): Promise<boolean> => {
    const others = dislikedMovieIds.filter((id) => id !== movie.id);
    setDismissedMovie(dismissed ? { movie, failed: false } : null);
    if (dismissed && selectedSpotlightMovie?.id === movie.id) selectSpotlightMovie(null);
    const saved = await saveDislikedMovies(dismissed ? [...others, movie.id] : others, dismissed ? movie : undefined);
    if (saved) return true;
    // Niet bewaard: zet de film terug, anders lijkt het alsof het gelukt is.
    setDislikedMovieIds((ids) => dismissed ? ids.filter((id) => id !== movie.id) : [...ids.filter((id) => id !== movie.id), movie.id]);
    setDismissedMovie({ movie, failed: true });
    return false;
  };

  const undoDailyFiveReject = (movie: Movie) => {
    dailyFive.undo(movie);
    void saveDislikedMovies(dislikedMovieIds.filter((id) => id !== movie.id));
  };

  const handleDailyFiveAction = (movie: Movie, action: DailyFiveAction, rating?: number) => {
    // Eerst door naar de volgende film; opslaan gebeurt op de achtergrond.
    dailyFive.markDone(movie, action, rating);
    if (action === 'reject') void saveDislikedMovies([...dislikedMovieIds.filter((id) => id !== movie.id), movie.id], movie);
    if ((action === 'love' || action === 'dislike') && rating !== undefined) void saveWatchedRating(movie, rating);
    if (action === 'watchlist' && !library.watchlist.some((m) => m.id === movie.id)) void toggleWatchlist(movie);
  };
  const showDailyFiveBanner = DAILY_FIVE_ENABLED && currentView === 'dashboard' && libraryView === 'discover' && discoveryMode === 'recommended'
    && !searchQuery.trim() && !selectedPerson && !spotlightMovieId
    && Boolean(dailyFive.state) && dailyFive.remaining > 0 && !dailyFive.state?.bannerDismissed;

  // Naar boven pas nádat de film bovenaan getekend is. Scroll je meteen bij de klik, dan houdt de browser
  // de aangeklikte rij in beeld zodra de film erboven verschijnt, en bleef je onderaan staan.
  // Direct springen en niet glijden: een glijbeweging breekt af als je zelf nog aan het scrollen bent.
  const [spotlightScrollRequest, setSpotlightScrollRequest] = useState(0);
  const selectSpotlightMovie = (movie?: Movie | null) => {
    if (!movie) {
      setSpotlightMovieId(null);
      setSelectedSpotlightMovie(null);
      return;
    }
    setSpotlightMovieId(movie.id);
    setSelectedSpotlightMovie(movie);
    setSpotlightScrollRequest((count) => count + 1);
  };
  useEffect(() => {
    if (!spotlightScrollRequest) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [spotlightScrollRequest]);

  // Een film openen waarvan we alleen het nummer weten (vanuit de vrijdagtip).
  const openFilmById = async (id: number) => {
    try {
      const response = await fetch(`/api/movies?metadataIds=${id}`);
      const data = response.ok ? await response.json() : null;
      const [movie] = mapMovieResults(Array.isArray(data?.movies) ? data.movies : []);
      if (movie) selectSpotlightMovie(movie);
    } catch { /* geen verbinding: dan blijft gewoon Aanbevolen staan */ }
  };

  // Geopend via een pushmelding: ga na het inloggen meteen naar de juiste pagina.
  useEffect(() => {
    if (currentView !== 'dashboard' || !authUserId || !pendingOpenRef.current) return;
    const target = pendingOpenRef.current;
    pendingOpenRef.current = null;
    if (typeof target === 'object') {
      void openFilmById(target.film);
    } else if (target === 'friends' || target === 'chat') {
      navigateToView(target === 'chat' ? 'chats' : 'friends');
      void loadFriendsActivity(authUserId);
    } else if (target === 'help') {
      navigateToView('help');
    } else {
      setLibraryView('watchlist');
      setPreviousLibraryView('watchlist');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentView, authUserId]);

  const clearSearch = () => {
    setSearchQuery('');
    setSelectedPerson(null);
    setSpotlightMovieId(null);
    setSelectedSpotlightMovie(null);
    if (previousLibraryView !== libraryView) setLibraryView(previousLibraryView);
  };

  const selectPerson = (person: PersonSearchResult) => {
    if (currentView !== 'dashboard') setCurrentView('dashboard');
    if (libraryView !== 'discover') {
      setPreviousLibraryView(libraryView);
      setLibraryView('discover');
    }
    setSelectedPerson(person);
    setSearchQuery(person.name);
    // Net als bij een klik op een acteur bij een film: geopende film sluiten en naar boven,
    // zodat je meteen de films van deze persoon ziet (ook als je al naar beneden was gescrold).
    setSpotlightMovieId(null);
    setSelectedSpotlightMovie(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.querySelector('.dashboard-content')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const hasSelectedPerson = Boolean(selectedPerson);
  const filteredMovies = useMemo(() => filterLibraryMovies({
    movies, library, libraryView, librarySort, cinemaMode, searchQuery, hasSelectedPerson,
    selectedPlatforms, minimumImdbRating, releaseYearBefore, maxRuntimeMinutes, ratingsByMovieId, matchPreferences,
  }), [movies, library, libraryView, searchQuery, hasSelectedPerson, selectedPlatforms, minimumImdbRating, releaseYearBefore, maxRuntimeMinutes, librarySort, ratingsByMovieId, matchPreferences, cinemaMode]);

  // Watchlist en Gezien zijn je eigen lijsten: toon ze helemaal, zonder "meer laden".
  const visibleMovies = libraryView === 'watchlist' || libraryView === 'watched' || libraryView === 'cinema' ? filteredMovies : filteredMovies.slice(0, visibleMovieLimit);
  const spotlightMovie = spotlightMovieId ? (selectedSpotlightMovie || visibleMovies.find((m) => m.id === spotlightMovieId) || null) : null;
  const topMatch = spotlightMovie;
  // Statistieken voor de Gezien-banner.
  const librarySortControls = <LibrarySortControls libraryView={libraryView} cinemaMode={cinemaMode} librarySort={librarySort} onChange={chooseLibrarySort} />;
  const gridMatches = libraryView === 'watched' ? visibleMovies : topMatch ? visibleMovies.filter((m) => m.id !== topMatch.id) : visibleMovies;
  const showRecommendationRows = libraryView === 'discover' && !searchQuery.trim() && !selectedPerson;
  const isWatchlist = libraryView === 'watchlist';
  const isWatched = libraryView === 'watched';
  const showLibraryBanner = (isCinemaRequest || isWatchlist || isWatched) && !topMatch;

  if (!authReady) {
    return (
      <main className="flex min-h-[100svh] items-center justify-center bg-[#173553] px-5 text-sky-100" role="status" aria-live="polite">
        <div className="text-center">
          <p className="text-3xl" aria-hidden="true">🍿</p>
          <p className="mt-3 text-sm">Je sessie controleren…</p>
        </div>
      </main>
    );
  }

  // Vrienden en Samen kijken delen één plek in het menu, met tabjes bovenaan.
  const showFriendsTabs = currentView === 'friends' || currentView === 'activity' || currentView === 'chats' || currentView === 'watch-together';

  if (currentView === 'landing') {
    return <LandingView platforms={FIVE_PLATFORMS} onOpenRegister={() => { setRegisterStep(1); setSignupEmailSent(false); setCurrentView('register'); }} onOpenLogin={() => setCurrentView('login')} />;
  }

  if (currentView === 'register') {
    return (
      <RegisterFlow
        registerStep={registerStep}
        setRegisterStep={setRegisterStep}
        displayName={displayName}
        setDisplayName={setDisplayName}
        avatarId={registerAvatarId}
        setAvatarId={setRegisterAvatarId}
        accountEmail={accountEmail}
        setAccountEmail={setAccountEmail}
        accountPassword={accountPassword}
        setAccountPassword={setAccountPassword}
        confirmPassword={confirmPassword}
        setConfirmPassword={setConfirmPassword}
        passwordsMatch={passwordsMatch}
        canCreateAccount={canCreateAccount}
        authError={authError}
        authNotice={authNotice}
        authLoading={authLoading}
        supabaseConfigured={supabaseConfigured}
        platforms={FIVE_PLATFORMS}
        chosenPlatforms={chosenPlatforms}
        toggleRegisterPlatform={(p) => setChosenPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]))}
        onboardingFavorites={onboardingChoices}
        selectedFavorites={selectedFavorites}
        dislikedMovieIds={dislikedMovieIds}
        unseenMovieIds={unseenMovieIds}
        savedTasteMovies={savedTasteMovies}
        onMovieReaction={recordOnboardingReaction}
        onMovieMetadata={rememberOnboardingMovies}
        toggleFavorite={(id) => setSelectedFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))}
        onSignUp={handleSignUp}
        onCompleteOnboarding={async () => { if (await persistProfile()) { setShowWelcome(true); setCurrentView('dashboard'); } }}
        onOpenDashboard={() => setCurrentView('dashboard')}
        onCancel={() => { setSignupEmailSent(false); setCurrentView(authUserId ? 'dashboard' : 'landing'); }}
        isLoggedIn={Boolean(authUserId)}
        emailSent={signupEmailSent}
        onCheckConfirmed={() => tryLoginAfterConfirmation(true)}
      />
    );
  }

  if (currentView === 'login' || !authUserId) {
    return (
      <AuthPage
        mode="login"
        registerStep={registerStep}
        displayName={displayName}
        accountEmail={accountEmail}
        accountPassword={accountPassword}
        confirmPassword={confirmPassword}
        loginEmail={loginEmail}
        loginPassword={loginPassword}
        authError={authError}
        authNotice={authNotice}
        authLoading={authLoading}
        supabaseConfigured={supabaseConfigured}
        passwordsMatch={passwordsMatch}
        canCreateAccount={canCreateAccount}
        chosenPlatforms={chosenPlatforms}
        selectedFavorites={selectedFavorites}
        platforms={FIVE_PLATFORMS}
        favoriteFilms={ONBOARDING_FAVORITES}
        onSignUp={handleSignUp}
        onSignIn={handleSignIn}
        onDisplayNameChange={setDisplayName}
        onAccountEmailChange={setAccountEmail}
        onAccountPasswordChange={setAccountPassword}
        onConfirmPasswordChange={setConfirmPassword}
        onLoginEmailChange={setLoginEmail}
        onLoginPasswordChange={setLoginPassword}
        onTogglePlatform={(p) => setChosenPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]))}
        onToggleFavorite={(id) => setSelectedFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))}
        onPreviousStep={() => setRegisterStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5)}
        onNextStep={() => setRegisterStep((s) => (s + 1) as 1 | 2 | 3 | 4 | 5)}
        onCompleteOnboarding={async () => { if (await persistProfile()) { setShowWelcome(true); setCurrentView('dashboard'); } }}
        onOpenDashboard={() => setCurrentView('dashboard')}
        onCancelRegistration={() => setCurrentView('login')}
        onOpenLogin={() => setCurrentView('login')}
        onOpenRegister={() => { setRegisterStep(1); setSignupEmailSent(false); setCurrentView('register'); }}
        onOpenLanding={() => setCurrentView('landing')}
      />
    );
  }

  const openTop50 = () => { navigateToView('top50'); void top50.refresh(); };
  const openLibraryView = (view: LibraryView) => {
    setCurrentView('dashboard');
    setLibraryView(view);
    setSelectedPerson(null);
    setVisibleMovieLimit(TARGET_DISCOVERY_COUNT);
    setPreviousLibraryView(view);
    setSpotlightMovieId(null);
    setSelectedSpotlightMovie(null);
    setSearchQuery('');
  };

  const navigationPlatforms = platformsWithProviderLogos(FIVE_PLATFORMS, [...library.watched, ...library.watchlist, ...movies]);

  return (
    <div className="dashboard-shell min-h-screen text-neutral-100 flex flex-col selection:bg-sky-700 selection:text-white">
      <TopNavigation
        libraryView={libraryView}
        discoveryMode={discoveryMode}
        friendsActive={showFriendsTabs}
        profileActive={currentView === 'profile'}
        helpActive={currentView === 'help'}
        top50Active={currentView === 'top50'}
        onOpenTop50={top50.available ? openTop50 : undefined}
        onOpenHelp={() => openHelp()}
        displayName={displayName}
        avatarId={avatarId}
        friendRequestCount={friendRequestCount}
        unreadChatCount={chatState.unreadCount}
        selectedPlatforms={selectedPlatforms}
        minimumImdbRating={minimumImdbRating}
        platforms={navigationPlatforms}
        onResetToHome={handleResetToHome}
        onCloseSearch={() => { if (searchQuery || selectedPerson) clearSearch(); }}
        onNavigate={openLibraryView}
        onSelectDiscoveryMode={(mode) => {
          setCurrentView('dashboard');
          setLibraryView('discover');
          setPreviousLibraryView('discover');
          setDiscoveryMode(mode);
          setSelectedPerson(null);
          setVisibleMovieLimit(TARGET_DISCOVERY_COUNT);
          setSpotlightMovieId(null);
          setSelectedSpotlightMovie(null);
          setSearchQuery('');
        }}
        onOpenFriends={() => {
          navigateToView('friends');
          if (authUserId) void loadFriendsActivity(authUserId);
        }}
        onOpenProfile={() => {
          setProfileTabRequest((request) => ({ tab: 'taste', id: request.id + 1 }));
          navigateToView('profile');
        }}
        onOpenSettings={() => {
          setProfileTabRequest((request) => ({ tab: 'settings', id: request.id + 1 }));
          navigateToView('profile');
        }}
        onLogout={handleSignOut}
        onTogglePlatform={togglePlatform}
        onMinimumImdbRatingChange={(rating) => setMinimumImdbRating(rating)}
      >
        <DashboardHeader
          currentView={currentView}
          libraryView={libraryView}
          searchQuery={searchQuery}
          setSearchQuery={handleSearchQueryChange}
          selectedPerson={selectedPerson}
          setSelectedPerson={setSelectedPerson}
          setSpotlightMovieId={setSpotlightMovieId}
          setVisibleMovieLimit={setVisibleMovieLimit}
          personSearchFocused={false}
          setPersonSearchFocused={() => {}}
          loading={loading}
          movieMatches={[]}
          peopleLoading={false}
          personMatches={[]}
          selectPerson={selectPerson}
          clearSearch={clearSearch}
          goBackToPreviousView={goBackToPreviousView}
          setDiscoveryMode={setDiscoveryMode}
          setFeaturedIndex={() => {}}
          targetCount={TARGET_DISCOVERY_COUNT}
        />
      </TopNavigation>

      <div className="flex-1 flex flex-col min-w-0">
        <main className="dashboard-content flex-1 space-y-6 overflow-y-auto p-4 pb-24 md:p-8">
          {showWelcome && (
            <div role="status" className="flex items-start gap-3 rounded-[1.75rem] bg-white/10 px-5 py-4 text-sm text-sky-50">
              <span aria-hidden="true" className="text-2xl leading-none">🎉</span>
              <p className="flex-1 leading-relaxed">
                <strong className="text-white">Welkom bij FilmMatch!</strong> Het percentage op elke poster is je matchscore: hoe hoger, hoe beter de film bij je past.
                Geef films die je gezien hebt een cijfer, dan worden je tips steeds beter.
              </p>
              <button type="button" onClick={() => setShowWelcome(false)} aria-label="Welkomstbericht sluiten" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sky-100 transition hover:bg-white/10">✕</button>
            </div>
          )}
          {inviteNotice.message && (
            <div role="status" className="flex items-center gap-3 rounded-[1.75rem] bg-white/10 px-5 py-3 text-sm text-sky-50">
              <Icon name="friends" className="h-5 w-5 shrink-0 text-rose-300" />
              <p className="flex-1 leading-relaxed">{inviteNotice.message}</p>
              <button type="button" onClick={inviteNotice.dismiss} aria-label="Bericht sluiten" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sky-100 transition hover:bg-white/10">✕</button>
            </div>
          )}
          {showDailyFiveBanner && (
            <DailyFiveBanner
              remaining={dailyFive.remaining}
              total={dailyFive.total}
              onStart={() => setDailyFiveOpen(true)}
              onDismiss={dailyFive.dismissBanner}
            />
          )}
          {currentView !== 'profile' && currentView !== 'help' && currentView !== 'top50' && libraryView === 'discover' && <InstallAppBanner />}
          {showFriendsTabs && (
            <FriendsTabs
              active={currentView === 'watch-together' || currentView === 'chats' ? currentView : 'friends'}
              showChats={chatState.available}
              unreadChats={chatState.unreadCount}
              onSelect={(tab) => {
                setWatchTogetherFriendId('');
                navigateToView(tab);
                if (tab === 'chats') void refreshChats();
                if (authUserId) void loadFriendsActivity(authUserId);
              }}
            />
          )}
          {currentView === 'help' ? (
            <HowItWorksContent openId={helpQuestion} />
          ) : currentView === 'profile' ? (
            <ProfileView
              tabRequest={profileTabRequest}
              dailyFive={dailyFive.state}
              onOpenDailyFive={() => setDailyFiveOpen(true)}
              avatarId={avatarId}
              onChangeAvatar={changeAvatar}
              displayName={displayName}
              setDisplayName={setDisplayName}
              accountEmail={accountEmail}
              selectedPlatforms={selectedPlatforms}
              togglePlatform={togglePlatform}
              platforms={FIVE_PLATFORMS}
              libraryWatched={library.watched}
              movieRatings={movieRatings}
              ratingsByMovieId={ratingsByMovieId}
              authLoading={authLoading}
              authError={authError}
              authNotice={authNotice}
              saveProfile={saveProfile}
              goBackToPreviousView={goBackToPreviousView}
              onOpenFriends={() => navigateToView('friends')}
              onOpenWatched={() => {
                setCurrentView('dashboard'); setLibraryView('watched'); setPreviousLibraryView('watched');
                setSearchQuery(''); setSelectedPerson(null); setSpotlightMovieId(null); setSelectedSpotlightMovie(null);
                setVisibleMovieLimit(TARGET_DISCOVERY_COUNT);
              }}
              onOpenFavoritesOnboarding={() => { onboardingDraftRef.current = true; setRegisterStep(2); setCurrentView('register'); }}
              onSelectMovieSpotlight={(id) => {
                const movie = library.watched.find((item) => item.id === id);
                setCurrentView('dashboard'); setLibraryView('watched'); setPreviousLibraryView('watched');
                setSearchQuery(''); setSelectedPerson(null);
                if (movie) selectSpotlightMovie(movie);
              }}
              tasteCount={profileTasteMovies.size}
              profileTopGenres={profileTopGenres}
              dislikedGenres={dislikedGenres}
              toggleDislikedGenre={toggleDislikedGenre}
              genreOptions={genreOptions}
              favoriteDirectors={favoriteDirectors}
              removeFavoriteDirector={(name) => setFavoriteDirectors((names) => names.filter((item) => item !== name))}
              favoriteCast={favoriteCast}
              removeFavoriteCast={(name) => setFavoriteCast((names) => names.filter((item) => item !== name))}
              favoritePersonQuery={favoritePersonQuery}
              setFavoritePersonQuery={updateFavoritePersonQuery}
              favoritePersonMatches={favoritePersonMatches}
              favoritePersonLoading={favoritePersonLoading}
              addFavoritePerson={addFavoritePerson}
              profileHeaderPosters={profileHeaderPosters}
              favoriteFilmTitles={[...new Set([...onboardingChoices, ...savedTasteMovies].filter((movie) => selectedFavorites.includes(movie.id)).map((movie) => movie.title))]}
              profileFriendCount={friendsList.length}
              watchedCredits={tasteMovieMetadata}
              dismissedMovies={(
                <DismissedMovies
                  key={authUserId ?? ''}
                  movieIds={dislikedMovies.map((movie) => movie.id)}
                  excludedIds={[...library.watched, ...library.watchlist].map((movie) => movie.id)}
                  knownMovies={movies}
                  userId={authUserId}
                  onRestore={(movie) => setMovieDismissed(movie, false)}
                />
              )}
            />
          ) : currentView === 'top50' ? (
            <Top50Page
              ranking={top50.movies}
              allMovies={movies}
              watchedIds={library.watched.map((m) => m.id)}
              watchlistIds={library.watchlist.map((m) => m.id)}
              myRatings={ratingsByMovieId}
              matchPreferences={matchPreferences}
              selectedPlatforms={selectedPlatforms}
              onToggleWatchlist={toggleWatchlist}
              onToggleWatched={openMovieRating}
              onSelectPerson={handleSelectPerson}
            />
          ) : currentView === 'chats' ? (
            <ChatList
              chats={chatState.chats}
              allMovies={movies}
              avatars={friendAvatarIds}
              onOpen={openChat}
              onShowFriends={() => navigateToView('friends')}
            />
          ) : currentView === 'watch-together' ? (
            <WatchTogetherPage
              initialFriendId={watchTogetherFriendId}
              currentUserId={authUserId}
              currentUserName={displayName || 'Jij'}
              myAvatarId={avatarId}
              myWatchlist={library.watchlist}
              myStreamingServices={selectedPlatforms}
              myMatchPreferences={matchPreferences}
              friends={friendsList}
              platforms={FIVE_PLATFORMS}
              onSelectMovieSpotlight={(id) => {
                setCurrentView('dashboard');
                setLibraryView('discover');
                setSpotlightMovieId(id);
              }}
              onToggleWatchlist={toggleWatchlist}
            />
          ) : currentView === 'friends' || currentView === 'activity' ? (
            <FriendActivityPage
              onWatchTogether={(friendId) => {
                setWatchTogetherFriendId(friendId);
                navigateToView('watch-together');
              }}
              currentUserId={authUserId}
              currentUserName={displayName || 'Jij'}
              myStreamingServices={selectedPlatforms}
              allMovies={movies}
              myWatchedIds={library.watched.map((m) => m.id)}
              myWatchlistIds={library.watchlist.map((m) => m.id)}
              matchPreferences={matchPreferences}
              myRatings={ratingsByMovieId}
              activities={friendsActivity}
              friends={friendsList}
              onFriendshipChanged={() => { if (authUserId) void loadFriendsActivity(authUserId); }}
              onRequestCountChange={setFriendRequestCount}
              onToggleWatchlist={toggleWatchlist}
              onToggleWatched={openMovieRating}
              onSelectPerson={handleSelectPerson}
              chats={chatState.byKey}
              onOpenChat={chatState.available ? openChat : undefined}
            />
          ) : (
            <>
              {authError && <p role="alert" className="rounded-2xl bg-rose-500/20 px-4 py-2.5 text-sm text-rose-100">{authError}</p>}
              {movieLoadError && <p role="alert" className="rounded-2xl bg-rose-500/20 px-4 py-2.5 text-sm text-rose-100">{movieLoadError}</p>}

              {/* Film geopend: dan gaat het om de film. Via de terugknop zie je de acteur of regisseur weer. */}
              {selectedPerson && !selectedSpotlightMovie && <PersonHeader person={selectedPerson} />}

              {showLibraryBanner && (
                <LibraryBanner
                  view={isCinemaRequest ? 'cinema' : isWatchlist ? 'watchlist' : 'watched'}
                  cinemaMode={cinemaMode}
                  onCinemaModeChange={setCinemaMode}
                  watchedStats={isWatched && library.watched.length > 0 ? buildWatchedStats(library.watched, ratingsByMovieId) : undefined}
                />
              )}

              {loading && !showRecommendationRows && !isWatchlist && !(isCinemaRequest && selectedSpotlightMovie) ? (
                <div role="status" className={`${searchQuery.trim() ? 'py-12' : 'py-32'} text-center text-sm text-sky-100/75`}>{searchQuery.trim() ? 'Zoeken...' : 'Films inladen...'}</div>
              ) : visibleMovies.length === 0 && !showRecommendationRows && !((isCinemaRequest || isWatchlist) && selectedSpotlightMovie) ? (
                <div className="py-24 text-center space-y-2">
                  <p className="text-sm font-bold text-white">
                    {libraryView === 'watched' ? 'Je hebt nog geen films als gezien gemarkeerd' : libraryView === 'watchlist' ? 'Je watchlist is leeg' : 'Geen films gevonden'}
                  </p>
                </div>
              ) : (
                <>
                  {showRecommendationRows && discoveryMode === 'recommended' && !selectedSpotlightMovie && (
                    <QuickLinks onOpenCinema={() => openLibraryView('cinema')} onOpenTop50={top50.available ? openTop50 : undefined} />
                  )}
                  {(selectedSpotlightMovie || (libraryView === 'discover' && discoveryMode === 'recommended' && !searchQuery.trim())) && (
                    <HeroSpotlight
                      movie={selectedSpotlightMovie}
                      backLabel={isWatchlist ? 'Terug naar je watchlist' : isWatched ? 'Terug naar Gezien' : isCinemaRequest ? 'Terug naar de bioscoop' : selectedPerson ? `Terug naar films van ${selectedPerson.name}` : searchQuery.trim() ? 'Terug naar de resultaten' : undefined}
                      allMovies={visibleMovies}
                      watchlistIds={library.watchlist.map((m) => m.id)}
                      watchedIds={library.watched.map((m) => m.id)}
                      matchPreferences={matchPreferences}
                      selectedPlatforms={selectedPlatforms}
                      friendRatingsByMovie={friendRatingsByMovie}
                      onToggleWatchlist={toggleWatchlist}
                      onToggleWatched={openMovieRating}
                      onToggleDismissed={setMovieDismissed}
                      onSelectPerson={handleSelectPerson}
                      onSelectMovie={(movie) => {
                        selectSpotlightMovie(movie ?? null);
                      }}
                    />
                  )}

                  <div className="min-w-0 space-y-4">
                  {libraryView === 'discover' && searchQuery.trim() && searchSuggestion && searchSuggestion.query === movieQuery && (
                    <p role="status" className="rounded-2xl bg-white/10 px-4 py-2.5 text-sm text-sky-100">
                      Niets gevonden voor <strong className="text-white">“{searchSuggestion.query}”</strong>. Bedoelde je <strong className="text-white">{searchSuggestion.title}</strong>? Dit lijkt er het meest op:
                    </p>
                  )}
                  <MovieGrid
                    sectionAction={isWatchlist || isWatched || isCinemaRequest ? librarySortControls : undefined}
                    insertAfterFirstRail={showRecommendationRows && friendsList.length > 0 ? (
                      <FriendPicksRail
                        friends={friendsList}
                        myRatings={ratingsByMovieId}
                        watchedIds={library.watched.map((m) => m.id)}
                        watchlistIds={library.watchlist.map((m) => m.id)}
                        allMovies={movies}
                        matchPreferences={matchPreferences}
                        selectedPlatforms={selectedPlatforms}
                        onSelectMovie={selectSpotlightMovie}
                        onEditRating={openMovieRating}
                        onToggleWatchlist={toggleWatchlist}
                        onToggleWatched={openMovieRating}
                        onDismissMovie={(movie) => { void setMovieDismissed(movie, true); }}
                      />
                    ) : undefined}
                    recommendationUserId={authUserId ?? undefined}
                    movies={gridMatches}
                    libraryView={libraryView}
                    discoveryMode={discoveryMode}
                    searchQuery={searchQuery}
                    watchedMovies={library.watched}
                    preferredGenres={preferredGenres}
                    selectedPlatforms={selectedPlatforms}
                    minimumImdbRating={minimumImdbRating}
                    releaseYearBefore={releaseYearBefore}
                    maxRuntimeMinutes={maxRuntimeMinutes}
                    matchPreferences={matchPreferences}
                    watchlistIds={library.watchlist.map((m) => m.id)}
                    watchedIds={library.watched.map((m) => m.id)}
                    hasMoreMovies={visibleMovies.length < filteredMovies.length}
                    loadingMore={loadingMore}
                    onLoadMore={async () => {
                      setLoadingMore(true);
                      setVisibleMovieLimit((c) => c + TARGET_DISCOVERY_COUNT);
                      setLoadingMore(false);
                    }}
                    onSelectMovie={selectSpotlightMovie}
                    ratings={ratingsByMovieId}
                    onEditRating={openMovieRating}
                    onToggleWatchlist={toggleWatchlist}
                    onToggleWatched={openMovieRating}
                    onDismissMovie={(movie) => { void setMovieDismissed(movie, true); }}
                    onSelectPerson={handleSelectPerson}
                  />
                  </div>
                </>
              )}
            </>
          )}
          {/* Bronvermelding (TMDB, JustWatch, IMDb) ook onderaan de site zelf. */}
          <SiteFooter className="mt-10 pt-6" />
        </main>
      </div>

      {authUserId && <NotificationPrompt request={watchlistSaves + chatPrompts} userId={authUserId} topic={notificationTopic} />}
      {chatTarget && chatState.available && (() => {
        const chat = chatState.byKey.get(chatKey(chatTarget.friendId, chatTarget.movieId));
        const friendName = friendsList.find((friend) => friend.id === chatTarget.friendId)?.display_name.trim() || chat?.friendName || 'Vriend';
        return (
          <ChatDialog
            key={chatKey(chatTarget.friendId, chatTarget.movieId)}
            friend={{ id: chatTarget.friendId, name: friendName, avatarId: friendAvatarIds[chatTarget.friendId] }}
            movieId={chatTarget.movieId}
            allMovies={movies}
            friendRating={friendRatingRows.find((row) => row.user_id === chatTarget.friendId && row.movie_id === chatTarget.movieId)?.rating ?? null}
            myRating={ratingsByMovieId[chatTarget.movieId] ?? null}
            watched={library.watched.some((movie) => movie.id === chatTarget.movieId)}
            onWatchlist={library.watchlist.some((movie) => movie.id === chatTarget.movieId)}
            muted={chat?.muted ?? false}
            blocked={chatState.blocked.includes(chatTarget.friendId)}
            covered={Boolean(ratingMovie)}
            onToggleWatchlist={toggleWatchlist}
            onRate={openMovieRating}
            onChanged={refreshChats}
            onSent={() => { chatSentRef.current = true; }}
            onClose={closeChat}
          />
        );
      })()}
      {DAILY_FIVE_ENABLED && dailyFiveOpen && dailyFive.state && (
        <DailyFiveSheet
          state={dailyFive.state}
          platforms={selectedPlatforms}
          matchPreferences={matchPreferences}
          tonightTip={dailyFiveTip}
          onAction={handleDailyFiveAction}
          onUndoReject={undoDailyFiveReject}
          onOpenMovie={(movie) => { setDailyFiveOpen(false); selectSpotlightMovie(movie); }}
          onClose={() => setDailyFiveOpen(false)}
        />
      )}
      {dismissedMovie && (
        <DismissedToast
          key={dismissedMovie.movie.id}
          title={dismissedMovie.movie.title}
          failed={dismissedMovie.failed}
          onUndo={() => { void setMovieDismissed(dismissedMovie.movie, false); }}
          onDone={() => setDismissedMovie(null)}
        />
      )}
      {ratingMoment && !ratingMovie && <RatingMoment title={ratingMoment.title} rating={ratingMoment.rating} onDone={() => setRatingMoment(null)} />}
      {newStamps.length > 0 && !ratingMovie && !ratingMoment && (
        <StampCelebration
          stamps={newStamps}
          onClose={() => setNewStamps([])}
          onOpen={() => {
            setNewStamps([]);
            setProfileTabRequest((request) => ({ tab: 'stamps', id: request.id + 1 }));
            navigateToView('profile');
          }}
        />
      )}
      {ratingMovie && (
        <MovieRatingDialog
          movie={ratingMovie.movie}
          rating={draftMovieRating}
          alreadyWatched={ratingMovie.alreadyWatched}
          saving={ratingSaving}
          error=""
          onRatingChange={setDraftMovieRating}
          onCancel={() => setRatingMovie(null)}
          onConfirm={confirmMovieRating}
          onRemoveWatched={() => { void removeWatched(ratingMovie.movie); setRatingMovie(null); }}
        />
      )}
    </div>
  );
}

export default function Home() {
  const [preview, setPreview] = useState<{ step: 1 | 2 | 3 | 4 | 5 } | null | undefined>(undefined);
  useEffect(() => {
    const local = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(window.location.hostname);
    if (process.env.NODE_ENV !== 'development' || !local) {
      setPreview(null);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get('preview') !== 'register') {
      setPreview(null);
      return;
    }
    const requested = Number(params.get('step') || 1);
    const step = (Number.isInteger(requested) && requested >= 1 && requested <= 5 ? requested : 1) as 1 | 2 | 3 | 4 | 5;
    setPreview({ step });
  }, []);

  if (process.env.NODE_ENV !== 'development') return <FilmMatchApp />;
  if (preview === undefined) {
    return <main className="flex min-h-[100svh] items-center justify-center bg-[#173553] text-sm text-sky-100" role="status">FilmMatch laden…</main>;
  }
  // The real app and its Supabase effects are never mounted in preview mode.
  return preview ? <LocalRegistrationPreview initialStep={preview.step} /> : <FilmMatchApp />;
}
 