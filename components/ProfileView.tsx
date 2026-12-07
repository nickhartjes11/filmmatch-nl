'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import StreamingLogo from './StreamingLogo';
import FilmAvatar, { FILM_AVATARS, findFilmAvatar } from './FilmAvatar';
import { InstallAppCard } from './InstallApp';
import NotificationSettings from './NotificationSettings';
import TasteProfile from './TasteProfile';
import type { DailyFiveState } from '../lib/filmmatch/dailyFive';
import type { Movie, MovieRating, StreamingPlatform } from './types';

interface PersonSearchResult {
  id: number;
  name: string;
  known_for_department: string;
  profile_path: string | null;
}

type ProfileTab = 'overview' | 'taste' | 'settings';

interface ProfileViewProps {
  avatarId: string | null;
  // Slaat de gekozen avatar op; geeft false terug als het niet lukte.
  onChangeAvatar: (id: string) => Promise<boolean>;
  displayName: string;
  setDisplayName: (val: string) => void;
  accountEmail: string;
  selectedPlatforms: string[];
  togglePlatform: (name: string) => void;
  platforms: StreamingPlatform[];
  libraryWatched: Movie[];
  movieRatings: MovieRating[];
  ratingsByMovieId: Record<number, number>;
  authLoading: boolean;
  authError: string;
  authNotice: string;
  saveProfile: () => void;
  goBackToPreviousView: () => void;
  onOpenFriends: () => void;
  onOpenWatched: () => void;
  onOpenFavoritesOnboarding: () => void;
  onSelectMovieSpotlight: (movieId: number) => void;
  // Smaakprofiel props
  tasteCount: number;
  profileTopGenres: [string, number][];
  dislikedGenres: string[];
  toggleDislikedGenre: (genre: string) => void;
  genreOptions: string[];
  favoriteDirectors: string[];
  removeFavoriteDirector: (name: string) => void;
  favoriteCast: string[];
  removeFavoriteCast: (name: string) => void;
  favoritePersonQuery: string;
  setFavoritePersonQuery: (val: string) => void;
  favoritePersonMatches: PersonSearchResult[];
  favoritePersonLoading: boolean;
  addFavoritePerson: (person: PersonSearchResult) => void;
  profileHeaderPosters: Array<{ id: number; title: string; poster_path: string }>;
  profileFriendCount: number;
  favoriteFilmTitles?: string[];
  // Verandert dit verzoek, dan springt het profiel naar dat tabblad (bijv. via het tandwiel in het menu).
  tabRequest?: { tab: ProfileTab; id: number };
  // Jouw 5 van vandaag, voor het tabblad Filmprofiel.
  dailyFive?: DailyFiveState | null;
  onOpenDailyFive?: () => void;
  watchedCredits?: Record<number, { director?: string | null; cast?: readonly string[]; genres?: readonly string[] }>;
}

const field = 'w-full rounded-xl border border-sky-200/20 bg-[#102d46] px-3 py-2.5 text-sm text-white placeholder:text-sky-100/55 focus-visible:outline-2 focus-visible:outline-sky-300';
const card = 'min-w-0 space-y-5 rounded-2xl border border-sky-200/20 bg-[#1b3b56] p-4 sm:p-5';
const secondary = 'rounded-full border border-sky-200/25 px-3.5 py-2 text-xs font-bold text-sky-50 transition hover:bg-sky-200/15 focus-visible:outline-2 focus-visible:outline-sky-300';

function personKey(name: string) {
  return name.trim().normalize('NFC').toLowerCase();
}

function mostWatchedPerson(films: Movie[], credits: (film: Movie) => readonly string[]) {
  const people = new Map<string, { name: string; films: Movie[] }>();
  for (const film of films) {
    const names = new Map(credits(film).filter((name) => name.trim()).map((name) => [personKey(name), name.trim()]));
    for (const [key, name] of names) {
      const person = people.get(key);
      if (person) person.films.push(film);
      else people.set(key, { name, films: [film] });
    }
  }
  return [...people.values()].sort((a, b) => b.films.length - a.films.length || a.name.localeCompare(b.name, 'nl'))[0];
}

// Een emoji per genre (namen zoals TMDB ze in het Nederlands geeft, plus een paar varianten).
const GENRE_EMOJI: Record<string, string> = {
  actie: '💥', avontuur: '🗺️', animatie: '🎨', komedie: '😂', misdaad: '🕵️', documentaire: '🎥',
  drama: '🎭', familie: '👨‍👩‍👧', fantasy: '🧙', fantasie: '🧙', historisch: '🏛️', geschiedenis: '🏛️',
  horror: '👻', muziek: '🎵', mysterie: '🔍', romantiek: '💕', sciencefiction: '🚀', 'science fiction': '🚀',
  thriller: '🔪', oorlog: '🪖', western: '🤠', televisiefilm: '📺', 'tv film': '📺',
};
function genreEmoji(name: string) {
  return GENRE_EMOJI[personKey(name)] ?? '🎬';
}

function ProfilePosters({ films, onSelect, ratings }: { films: Movie[]; onSelect: (id: number) => void; ratings?: ReadonlyMap<number, number> }) {
  return (
    <div className="flex gap-3 overflow-x-auto p-1">
      {films.map((film) => (
        <button key={film.id} type="button" onClick={() => onSelect(film.id)} title={film.title} className="group w-24 shrink-0 text-left focus-visible:outline-2 focus-visible:outline-sky-300 sm:w-28">
          <span className="relative block aspect-[2/3] overflow-hidden rounded-xl border border-sky-200/20 bg-[#102d46]">
            {film.poster_path && <Image src={film.poster_path.startsWith('/') ? `https://image.tmdb.org/t/p/w342${film.poster_path}` : film.poster_path} alt="" fill unoptimized sizes="112px" className="object-cover transition motion-safe:group-hover:scale-105" />}
          </span>
          <span className="mt-1.5 block line-clamp-2 text-xs font-semibold">{film.title}</span>
          {ratings?.has(film.id) && <span className="mt-0.5 block text-xs font-bold tabular-nums text-amber-200">{ratings.get(film.id)!.toFixed(1).replace('.', ',')}</span>}
        </button>
      ))}
    </div>
  );
}

function ProfilePerson({ label, person, onSelect }: { label: string; person: ReturnType<typeof mostWatchedPerson> | undefined; onSelect: (id: number) => void }) {
  const name = person?.name;
  const [portrait, setPortrait] = useState<{ name: string; path: string } | null>(null);
  useEffect(() => {
    if (!name) return;
    const controller = new AbortController();
    void fetch('/api/movies?people=' + encodeURIComponent(name), { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        const match = Array.isArray(data?.people) && data.people.find((item: PersonSearchResult) => personKey(item.name) === personKey(name) && item.profile_path);
        if (match?.profile_path && !controller.signal.aborted) setPortrait({ name, path: match.profile_path });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [name]);

  if (!person) return null;
  return (
    <details className="group rounded-2xl border border-sky-200/20 bg-[#1b3b56]">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-3 focus-visible:outline-2 focus-visible:outline-sky-300 [&::-webkit-details-marker]:hidden">
        <span className="relative flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sky-200/15 font-black" aria-hidden="true">
          {portrait && portrait.name === name ? <Image src={`https://image.tmdb.org/t/p/w185${portrait.path}`} alt="" fill unoptimized sizes="48px" className="object-cover" /> : name?.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-sky-100/75">{label}</span>
          <strong className="block break-words">{name}</strong>
          <span className="text-xs text-sky-100/75">{person.films.length} {person.films.length === 1 ? 'film' : 'films'}</span>
        </span>
        <span aria-hidden="true" className="group-open:rotate-180">⌄</span>
      </summary>
      <div className="border-t border-sky-200/15 p-2"><ProfilePosters films={person.films} onSelect={onSelect} /></div>
    </details>
  );
}

export default function ProfileView({
  avatarId, onChangeAvatar, displayName, setDisplayName, accountEmail, selectedPlatforms, togglePlatform, platforms,
  authLoading, authError, authNotice, saveProfile, goBackToPreviousView,
  onOpenWatched, dislikedGenres, toggleDislikedGenre,
  genreOptions, onSelectMovieSpotlight,
  libraryWatched, movieRatings, profileFriendCount, onOpenFriends, watchedCredits, tabRequest, dailyFive = null, onOpenDailyFive = () => {}, ratingsByMovieId,
}: ProfileViewProps) {
  const [tab, setTab] = useState<ProfileTab>(tabRequest?.tab ?? 'overview');
  const [handledTabRequest, setHandledTabRequest] = useState(tabRequest);
  if (tabRequest !== handledTabRequest) {
    setHandledTabRequest(tabRequest);
    if (tabRequest) setTab(tabRequest.tab);
  }
  const [avatarStatus, setAvatarStatus] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  // De avatarkeuze staat dicht; open hem via het potlood.
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const currentAvatar = findFilmAvatar(avatarId);
  const chooseAvatar = async (id: string, label: string) => {
    setAvatarStatus(null);
    const saved = await onChangeAvatar(id);
    setAvatarStatus(saved ? { tone: 'ok', text: `${label} is nu je avatar.` } : { tone: 'error', text: 'Je avatar kon niet worden opgeslagen. Probeer het opnieuw.' });
    if (saved) setAvatarPickerOpen(false);
  };
  const openAvatarPicker = () => {
    setTab('settings');
    setAvatarPickerOpen(true);
    setAvatarStatus(null);
  };

  const watched = [...new Map(libraryWatched.map((movie) => [movie.id, movie])).values()];
  const scores = new Map(movieRatings.map(({ movie_id, rating }) => [movie_id, rating]));
  const rated = watched.flatMap((film) => {
    const rating = scores.get(film.id);
    return rating !== undefined && Number.isFinite(rating) && rating >= 1 && rating <= 10 ? [{ film, rating }] : [];
  });
  const ranked = [...rated].sort((a, b) => b.rating - a.rating);
  const banner = ranked.find(({ film }) => film.backdrop_path?.trim());
  const bannerFilm = banner?.film ?? (ranked.length === 0 ? watched.find((film) => film.backdrop_path?.trim()) : undefined);
  const backdrop = bannerFilm?.backdrop_path;
  const genreRatings = new Map<string, { name: string; total: number; count: number; films: Array<{ film: Movie; rating: number }> }>();
  for (const { film, rating } of rated) {
    const filmGenres = watchedCredits?.[film.id]?.genres;
    const uniqueGenres = new Map((filmGenres?.length ? filmGenres : film.genres ?? []).filter((genre) => genre.trim()).map((genre) => [personKey(genre), genre.trim()]));
    for (const [key, name] of uniqueGenres) {
      const entry = genreRatings.get(key) ?? { name, total: 0, count: 0, films: [] };
      entry.total += rating;
      entry.count += 1;
      entry.films.push({ film, rating });
      genreRatings.set(key, entry);
    }
  }
  const topGenres = [...genreRatings.values()].filter(({ count }) => count >= 3)
    .sort((a, b) => b.total / b.count - a.total / a.count || b.count - a.count || a.name.localeCompare(b.name, 'nl')).slice(0, 3);
  const formatRating = (rating: number) => rating.toFixed(1).replace('.', ',');
  const average = movieRatings.length
    ? new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(movieRatings.reduce((sum, movie) => sum + movie.rating, 0) / movieRatings.length)
    : '—';
  const actor = mostWatchedPerson(watched, (movie) => {
    const cast = watchedCredits?.[movie.id]?.cast;
    return cast?.length ? cast : movie.cast ?? [];
  });
  const director = mostWatchedPerson(watched, (movie) => {
    const name = watchedCredits?.[movie.id]?.director || movie.director;
    return name ? [name] : [];
  });
  const genres = [...new Set([...genreOptions, ...dislikedGenres])];

  return (
    <main className="dashboard-content min-w-0 flex-1 overflow-y-auto px-4 py-5 text-sky-50 md:px-8">
      <div className="mx-auto w-full space-y-4">
        <header className="relative isolate flex min-h-52 flex-col justify-end gap-4 overflow-hidden rounded-2xl border border-sky-200/20 bg-gradient-to-br from-[#28536f] to-[#183853] p-4 sm:min-h-64 sm:p-8 lg:min-h-72 lg:p-10">
          {backdrop && (
            <>
              <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-20 w-full sm:w-4/5">
                <Image src={backdrop.startsWith('/') ? `https://image.tmdb.org/t/p/w1280${backdrop}` : backdrop} alt="" fill unoptimized sizes="(min-width: 640px) 80vw, 100vw" className="object-cover object-[70%_40%]" />
              </div>
              <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-[#10283e] via-[#10283e]/75 to-transparent sm:bg-gradient-to-r sm:from-[#10283e] sm:via-[#10283e]/60 sm:to-transparent" />
            </>
          )}
          <button type="button" onClick={goBackToPreviousView} className={secondary + ' absolute right-4 top-4 bg-[#10283e]/85 sm:right-8 sm:top-8'}>← Terug</button>
          <div className="flex flex-wrap items-end justify-between gap-4 pt-12 sm:flex-nowrap">
            <div className="flex min-w-0 items-center gap-4 sm:gap-6">
              <button
                type="button"
                onClick={openAvatarPicker}
                title="Kies je filmavatar"
                aria-label="Kies je filmavatar"
                className="group relative shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
              >
                <FilmAvatar avatarId={avatarId} name={displayName} className="h-16 w-16 border-2 border-white/30 text-2xl shadow-lg shadow-black/30 sm:h-24 sm:w-24 sm:text-4xl" />
                <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#10283e] bg-rose-500 text-xs text-white transition group-hover:scale-110">✎</span>
              </button>
              <div className="min-w-0">
                <h1 className="break-words text-2xl font-black tracking-tight sm:text-4xl">{displayName.trim() || 'Mijn profiel'}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-sky-50 sm:text-base">
                  <button type="button" onClick={onOpenWatched} className="hover:underline">{watched.length} films gezien</button>
                  <span>{average === '—' ? 'Nog geen cijfers' : `${average} gemiddeld`}</span>
                  <button type="button" onClick={onOpenFriends} className="hover:underline">{profileFriendCount} {profileFriendCount === 1 ? 'vriend' : 'vrienden'}</button>
                </div>
              </div>
            </div>
            {bannerFilm && (
              <button type="button" onClick={() => onSelectMovieSpotlight(bannerFilm.id)} className={secondary + ' bg-[#10283e]/90 text-left sm:max-w-[35%] sm:shrink-0'}>
                {bannerFilm.title}{banner && ` · ${formatRating(banner.rating)}`} <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </header>

        <nav aria-label="Profiel" className="flex gap-5 border-b border-sky-200/20">
          {(['overview', 'taste', 'settings'] as const).map((item) => (
            <button key={item} type="button" aria-pressed={tab === item} onClick={() => setTab(item)} className="border-b-2 border-transparent px-1 pb-2.5 text-sm font-bold text-sky-100/80 hover:text-white aria-pressed:border-rose-500 aria-pressed:text-white">
              {item === 'overview' ? 'Overzicht' : item === 'taste' ? 'Filmprofiel' : 'Instellingen'}
            </button>
          ))}
        </nav>

        {tab === 'taste' ? (
          <TasteProfile
            watched={watched}
            movieRatings={movieRatings}
            ratingsByMovieId={ratingsByMovieId}
            watchedCredits={watchedCredits}
            dailyFive={dailyFive}
            onOpenDailyFive={onOpenDailyFive}
            onOpenWatched={onOpenWatched}
            onSelectMovie={onSelectMovieSpotlight}
            card={card}
          />
        ) : tab === 'overview' ? (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <section aria-labelledby="profile-best-genres" className={card}>
              <h2 id="profile-best-genres" className="text-lg font-black tracking-tight">Jouw filmsmaak</h2>
              {topGenres.length ? (
                <ul className="space-y-3">
                  {topGenres.map(({ name, count, total, films }) => {
                    // Openklappen: de films binnen dit genre, jouw hoogste cijfer eerst.
                    const sorted = [...films].sort((a, b) => b.rating - a.rating);
                    return (
                      <li key={name}>
                        <details className="group rounded-xl bg-[#102d46]">
                          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 focus-visible:outline-2 focus-visible:outline-sky-300 [&::-webkit-details-marker]:hidden">
                            <span className="flex min-w-0 items-center gap-3">
                              <span aria-hidden="true" className="text-2xl leading-none">{genreEmoji(name)}</span>
                              <span className="min-w-0"><strong className="block">{name}</strong><span className="text-xs text-sky-100/75">{count} beoordeelde films</span></span>
                            </span>
                            <span className="flex items-center gap-3">
                              <span className="text-xl font-black tabular-nums text-amber-200">{formatRating(total / count)}</span>
                              <span aria-hidden="true" className="text-sky-100/80 group-open:rotate-180">⌄</span>
                            </span>
                          </summary>
                          <div className="border-t border-sky-200/15 p-2">
                            <ProfilePosters films={sorted.map(({ film }) => film)} ratings={new Map(sorted.map(({ film, rating }) => [film.id, rating]))} onSelect={onSelectMovieSpotlight} />
                          </div>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-sm text-sky-100/80">Beoordeel minstens drie films binnen een genre om het hier terug te zien.</p>}
            </section>
            {(actor || director) && (
              <div className="space-y-3">
                <ProfilePerson label="Meest bekeken acteur" person={actor} onSelect={onSelectMovieSpotlight} />
                <ProfilePerson label="Meest bekeken regisseur" person={director} onSelect={onSelectMovieSpotlight} />
              </div>
            )}
          </div>
        ) : (
          <>
        <section aria-labelledby="profile-avatar" className={card}>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => setAvatarPickerOpen((open) => !open)} aria-label="Wijzig je filmavatar" className="group relative shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300">
              <FilmAvatar avatarId={avatarId} name={displayName} className="h-14 w-14 text-xl" />
              <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#1b3b56] bg-rose-500 text-[10px] text-white transition group-hover:scale-110">✎</span>
            </button>
            <div className="min-w-0 flex-1">
              <h2 id="profile-avatar" className="text-lg font-black tracking-tight">Jouw filmavatar</h2>
              <p className="text-sm text-sky-100/80">{currentAvatar ? currentAvatar.label : 'Nog geen avatar gekozen'} · zichtbaar voor je vrienden</p>
            </div>
            <button type="button" onClick={() => setAvatarPickerOpen((open) => !open)} aria-expanded={avatarPickerOpen} className={secondary}>
              {avatarPickerOpen ? 'Sluiten' : '✎ Wijzigen'}
            </button>
          </div>
          {avatarPickerOpen && (
            <ul className="grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-8">
              {FILM_AVATARS.map((avatar) => {
                const active = avatar.id === currentAvatar?.id;
                return (
                  <li key={avatar.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => void chooseAvatar(avatar.id, avatar.label)}
                      className={'group flex w-full flex-col items-center gap-1.5 rounded-2xl p-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ' + (active ? 'bg-sky-200/15' : 'hover:bg-sky-200/10')}
                    >
                      <span className={'relative rounded-full transition group-hover:scale-105 ' + (active ? 'ring-4 ring-rose-500 ring-offset-2 ring-offset-[#1b3b56]' : '')}>
                        <FilmAvatar avatarId={avatar.id} name={avatar.label} className="h-14 w-14 sm:h-16 sm:w-16" />
                        {active && <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-xs font-black text-white">✓</span>}
                      </span>
                      <span className={'text-center text-[11px] leading-tight ' + (active ? 'font-bold text-white' : 'text-sky-100/80')}>{avatar.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {avatarStatus && <p role={avatarStatus.tone === 'error' ? 'alert' : 'status'} className={'text-sm ' + (avatarStatus.tone === 'error' ? 'text-rose-200' : 'text-emerald-200')}>{avatarStatus.text}</p>}
        </section>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section aria-labelledby="profile-account" className={card}>
            <h2 id="profile-account" className="text-lg font-black tracking-tight">Mijn account</h2>

            <label className="block space-y-1.5 text-sm font-semibold">
              <span>Gebruikersnaam</span>
              <input autoComplete="nickname" value={displayName} onChange={(event) => setDisplayName(event.target.value)} className={field} />
            </label>

            <div>
              <p className="text-sm font-semibold">E-mailadres</p>
              <p className="mt-1 break-words text-sm text-sky-100/80">{accountEmail || 'Geen e-mailadres beschikbaar'}</p>
            </div>

            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-semibold">Streamingdiensten</legend>
              <div className="flex flex-wrap gap-2">
                {platforms.map((platform) => {
                  const active = selectedPlatforms.includes(platform.name);
                  return (
                    <button
                      key={platform.id}
                      type="button"
                      onClick={() => togglePlatform(platform.name)}
                      aria-pressed={active}
                      className={'flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-sky-300 ' + (active ? 'border-sky-300/60 bg-sky-200/15 text-white' : 'border-sky-200/20 bg-[#15354f] text-sky-100/75 hover:bg-sky-200/10')}
                    >
                      <StreamingLogo name={platform.name} logoPath={platform.logo_path} mark={platform.mark} color={platform.color} className="h-6 w-6 rounded" />
                      {platform.name}
                      {active && <span aria-hidden="true" className="text-sky-200">✓</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </section>

          <section aria-labelledby="profile-taste" className={card}>
            <div>
              <h2 id="profile-taste" className="text-lg font-black tracking-tight">Genres overslaan</h2>
              <p className="mt-1 text-sm text-sky-100/80">Je filmsmaak groeit vanzelf met elke film die je beoordeelt. Wil je een genre nooit zien, zoals horror? Zet het hier uit.</p>
            </div>
            <fieldset className="min-w-0">
              <legend className="sr-only">Genres die je liever overslaat</legend>
              <div className="flex flex-wrap gap-2">
                {genres.map((genre) => {
                  const active = dislikedGenres.includes(genre);
                  return (
                    <button key={genre} type="button" aria-pressed={active} onClick={() => toggleDislikedGenre(genre)} className={'rounded-full border px-3 py-1.5 text-xs transition focus-visible:outline-2 focus-visible:outline-sky-300 ' + (active ? 'border-rose-300/55 bg-rose-500/20 text-rose-50' : 'border-sky-200/20 text-sky-100/80 hover:bg-sky-200/10')}>
                      {active && <span aria-hidden="true" className="mr-1">🚫</span>}{genre}
                    </button>
                  );
                })}
              </div>
              {dislikedGenres.length > 0 && <p className="mt-3 text-xs text-sky-100/70">{dislikedGenres.length} {dislikedGenres.length === 1 ? 'genre' : 'genres'} overgeslagen. Vergeet niet op te slaan.</p>}
            </fieldset>
          </section>
        </div>

        <NotificationSettings className={card} />

        <InstallAppCard className={card} />

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-sky-200/20 pt-4">
          {authError && <p role="alert" className="mr-auto text-sm text-rose-200">{authError}</p>}
          {authNotice && <p role="status" className="mr-auto text-sm text-emerald-200">{authNotice}</p>}
          <button type="button" onClick={saveProfile} disabled={authLoading} className="rounded-full bg-rose-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-rose-500 focus-visible:outline-2 focus-visible:outline-sky-300 disabled:cursor-wait disabled:opacity-60">
            {authLoading ? 'Opslaan…' : 'Wijzigingen opslaan'}
          </button>
        </div>
          </>
        )}
      </div>
    </main>
  );
}
 