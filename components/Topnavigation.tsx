'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type {
  DiscoveryMode,
  LibraryView,
  StreamingPlatform,
} from './types';

import { createPortal, flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import FilmAvatar, { findFilmAvatar } from './FilmAvatar';
import Icon, { type IconName } from './Icon';
import OpenServices from './OpenServices';
export interface TopNavigationProps {
  libraryView: LibraryView;
  discoveryMode: DiscoveryMode;
  friendsActive: boolean;
  profileActive: boolean;
  // Vragenpagina binnen de app.
  helpActive?: boolean;
  // Ranglijst van alle gebruikers; zonder onOpenTop50 staat hij niet in het menu.
  top50Active?: boolean;
  onOpenTop50?: () => void;
  displayName: string;
  avatarId?: string | null;
  // Open vriendschapsverzoeken aan jou: rood bolletje bij Vrienden.
  friendRequestCount?: number;
  // Gesprekken met een nieuw bericht.
  unreadChatCount?: number;
  selectedPlatforms: string[];
  minimumImdbRating: number;
  platforms: StreamingPlatform[];

  onNavigate: (view: LibraryView) => void;
  onSelectDiscoveryMode: (mode: DiscoveryMode) => void;
  onOpenFriends: () => void;
  onOpenProfile: () => void;
  // Opent het profiel direct op het tabblad Instellingen.
  onOpenSettings?: () => void;
  onOpenHelp?: () => void;
  onLogout: () => void;
  onTogglePlatform: (name: string) => void;
  onMinimumImdbRatingChange: (rating: number) => void;
  onResetToHome?: () => void;
  // Zoeken gesloten: zoekopdracht wissen en terug naar waar je was.
  onCloseSearch?: () => void;

  children?: ReactNode;
}

interface NavigationItem {
  label: string;
  active: boolean;
  action: () => void;
  // Een getal staat er alleen voor iets waar je iets mee moet (een verzoek of nieuw bericht).
  count?: number;
  countLabel?: string;
  // Staat ook in de balk onderin; op een telefoon dan niet nog eens in het menu.
  inTabBar?: boolean;
  // Klein icoontje voor het label (alleen in het uitklapmenu).
  icon?: IconName;
  // Alleen in het uitklapmenu; op een groot scherm staat dit al bij je profiel.
  menuOnly?: boolean;
}

function PlatformLogo({ platform }: { platform: StreamingPlatform }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const path = platform.logo_path?.trim() || '';
  const src = !path || path === 'null' || path === 'undefined'
    ? ''
    : /^https?:\/\//i.test(path)
      ? path
      : `https://image.tmdb.org/t/p/w92/${path.replace(/^\/+/, '')}`;

  useEffect(() => {
    const image = imageRef.current;
    // An image can fail before React attaches its error listener.
    if (src && image?.complete && image.naturalWidth === 0) {
      setFailedSrc(src);
    }
  }, [src]);

  const marks: Record<string, string> = {
    Netflix: 'N',
    'Prime Video': 'prime',
    'Disney+': 'D+',
    'HBO Max': 'HBO',
    Videoland: 'V',
  };
  return (
    <span
      className="fm-platform-logo"
      style={{ backgroundColor: platform.color || '#285475' }}
      aria-hidden="true"
    >
      {src && failedSrc !== src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          ref={imageRef}
          src={src}
          alt=""
          width={22}
          height={22}
          loading="eager"
          decoding="async"
          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span style={{ fontSize: platform.name === 'Prime Video' ? 7 : 10, fontWeight: 900, lineHeight: 1, color: '#fff' }}>
          {marks[platform.name] || platform.mark || platform.name.slice(0, 2).toUpperCase()}
        </span>
      )}
    </span>
  );
}

export default function TopNavigation({
  libraryView,
  discoveryMode,
  friendsActive,
  profileActive,
  helpActive = false,
  top50Active = false,
  onOpenTop50,
  displayName,
  avatarId,
  friendRequestCount = 0,
  unreadChatCount = 0,
  selectedPlatforms,
  platforms,
  onNavigate,
  onSelectDiscoveryMode,
  onOpenFriends,
  onOpenProfile,
  onOpenSettings,
  onOpenHelp,
  onLogout,
  onTogglePlatform,
  onResetToHome,
  onCloseSearch,
  children,
}: TopNavigationProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  // Zoekmodus (via Zoeken onderin, of door het zoekveld in het menu aan te tikken): alleen het zoekveld blijft
  // staan en de resultaten staan er direct onder, in plaats van achter het menu.
  const [openedForSearch, setOpenedForSearch] = useState(false);
  const searching = menuOpen && openedForSearch;
  // De balk onderin kan pas na het laden op de pagina worden gezet.
  const [portalReady, setPortalReady] = useState(false);
  useEffect(() => { setPortalReady(true); }, []);

  const menuId = useId();

  const menuButton = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLElement>(null);

  const libraryActive =
    !friendsActive && !profileActive && !helpActive && !top50Active;

  const searchInput = () => root.current?.querySelector<HTMLInputElement>('.fm-search-slot input') ?? null;

  const closeSearch = () => {
    searchInput()?.blur();
    setMenuOpen(false);
    onCloseSearch?.();
  };

  const navigate = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1560px)');

    const closeOnDesktop = () => {
      if (desktop.matches) {
        setMenuOpen(false);
      }
    };

    desktop.addEventListener('change', closeOnDesktop);

    return () => {
      desktop.removeEventListener('change', closeOnDesktop);
    };
  }, []);

  useEffect(() => {
    // In de zoekmodus tik je juist op de resultaten: dan blijft het zoekveld staan.
    if (!menuOpen || openedForSearch) return;

    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !root.current?.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOutside);

    return () => {
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [menuOpen, openedForSearch]);

  // Door de resultaten vegen: toetsenbord weg, zodat je er meer ziet.
  useEffect(() => {
    if (!searching) return;
    const hideKeyboard = (event: TouchEvent) => {
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && root.current?.contains(active) && event.target instanceof Node && !root.current.contains(event.target)) active.blur();
    };
    document.addEventListener('touchmove', hideKeyboard, { passive: true });
    return () => document.removeEventListener('touchmove', hideKeyboard);
  }, [searching]);

  const items: NavigationItem[] = [
    {
      label: 'Aanbevolen',
      inTabBar: true,
      active:
        libraryActive &&
        libraryView === 'discover' &&
        discoveryMode === 'recommended',
      action: () => onSelectDiscoveryMode('recommended'),
    },
    {
      label: 'Watchlist',
      active: libraryActive && libraryView === 'watchlist',
      action: () => onNavigate('watchlist'),
      inTabBar: true,
    },
    {
      label: 'Gezien',
      inTabBar: true,
      active: libraryActive && libraryView === 'watched',
      action: () => onNavigate('watched'),
    },
    {
      label: 'In de bioscoop',
      icon: 'film',
      active: libraryActive && libraryView === 'cinema',
      action: () => onNavigate('cinema'),
    },
    ...(onOpenTop50 ? [{
      label: 'Top 50',
      icon: 'trophy' as const,
      active: top50Active,
      action: onOpenTop50,
    }] : []),
    {
      label: 'Instellingen',
      icon: 'settings',
      menuOnly: true,
      active: false,
      action: onOpenSettings || onOpenProfile,
    },
    {
      label: 'Hoe werkt FilmMatch?',
      icon: 'help',
      menuOnly: true,
      active: helpActive,
      action: onOpenHelp || (() => router.push('/hoe-werkt-het')),
    },
    {
      label: 'Vrienden',
      inTabBar: true,
      active: friendsActive,
      action: onOpenFriends,
      count: friendRequestCount + unreadChatCount > 0 ? friendRequestCount + unreadChatCount : undefined,
      countLabel: [
        friendRequestCount > 0 && `${friendRequestCount} ${friendRequestCount === 1 ? 'vriendschapsverzoek' : 'vriendschapsverzoeken'}`,
        unreadChatCount > 0 && `${unreadChatCount} ${unreadChatCount === 1 ? 'gesprek' : 'gesprekken'} met nieuwe berichten`,
      ].filter(Boolean).join(', '),
    },
  ];

  // De balk onderin zoekt items op naam, zodat de volgorde in het menu vrij is.
  const byLabel = (label: string) => items.find((item) => item.label === label) ?? null;

  return (
    <header
      ref={root}
      className={`dashboard-top-navigation${searching ? ' fm-searching' : ''}`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          event.preventDefault();
          if (searching) closeSearch(); else setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}
    >
      <div className="fm-navigation-row">
        <button
          type="button"
          className="fm-brand"
          aria-label="FilmMatch.nl startpagina en filters resetten"
          onClick={() =>
            navigate(
              onResetToHome || (() => onNavigate('discover'))
            )
          }
        >
          <span className="fm-brand-symbol" aria-hidden="true">
            🍿
          </span>

          <span>
            Film
            <span className="fm-brand-accent">Match</span>
            <span className="fm-brand-domain">.nl</span>
            <small>De juiste film voor vanavond</small>
          </span>
        </button>

        <button
          ref={menuButton}
          type="button"
          className="fm-menu-toggle"
          aria-controls={menuId}
          aria-expanded={menuOpen}
          onClick={() => {
            if (searching) { closeSearch(); return; }
            setOpenedForSearch(false);
            setMenuOpen((open) => !open);
          }}
        >
          <span aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
          {menuOpen ? 'Sluiten' : 'Menu'}
        </button>

        <div
          id={menuId}
          className={`fm-menu${menuOpen ? ' fm-menu-open' : ''}`}
          onBlur={(event) => {
            const nextTarget = event.relatedTarget;

            if (
              !openedForSearch &&
              nextTarget instanceof Node &&
              !event.currentTarget.contains(nextTarget) &&
              nextTarget !== menuButton.current
            ) {
              setMenuOpen(false);
            }
          }}
        >
          <nav
            className="fm-primary-nav"
            aria-label="Hoofdnavigatie"
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                className={`fm-nav-button${item.inTabBar ? ' fm-nav-in-tabbar' : ''}${item.menuOnly ? ' fm-nav-menu-only' : ''}`}
                aria-current={item.active ? 'page' : undefined}
                onClick={() => navigate(item.action)}
              >
                {item.icon && <span className="fm-nav-icon" aria-hidden="true"><Icon name={item.icon} className="h-[18px] w-[18px]" /></span>}
                {item.label}

                {item.count !== undefined && (
                  <span
                    className="fm-count"
                    aria-label={item.countLabel}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Een acteur of regisseur gekozen, of Enter in het zoekveld: toetsenbord weg, zodat je de resultaten ziet. */}
          <div
            className="fm-search-slot"
            onFocus={(event) => {
              if (menuOpen && event.target instanceof HTMLInputElement) setOpenedForSearch(true);
            }}
            onInput={() => { if (menuOpen) setOpenedForSearch(true); }}
            onClick={(event) => {
              if (menuOpen && event.target instanceof Element && event.target.closest('[role="option"]')) searchInput()?.blur();
            }}
            onKeyDown={(event) => {
              if (menuOpen && event.key === 'Enter' && event.target instanceof HTMLInputElement) event.target.blur();
            }}
          >
            {children}
          </div>

        <div className="fm-services">
        <div
          className="fm-platforms"
          role="group"
          aria-label="Mijn streamingdiensten"
          title={libraryView === 'cinema' ? 'Je streamingdiensten tellen niet mee voor de bioscoop' : undefined}
          style={libraryView === 'cinema' ? { opacity: 0.35 } : undefined}
        >
          {platforms.map((platform) => {
            const active = selectedPlatforms.includes(
              platform.name
            );

            return (
              <button
                key={platform.name}
                type="button"
                className="fm-platform"
                aria-pressed={active}
                aria-label={`${platform.name}: ${active ? 'ingeschakeld' : 'uitgeschakeld'}`}
                title={`${platform.name}: ${
                  active ? 'ingeschakeld' : 'uitgeschakeld'
                }`}
                onClick={() => onTogglePlatform(platform.name)}
                disabled={libraryView === 'cinema'}
              >
                <PlatformLogo platform={platform} />
                <span className="fm-platform-indicator" aria-hidden="true">{active ? '✓' : '−'}</span>
              </button>
            );
          })}
        </div>
        <OpenServices platforms={platforms} />
        </div>

          <div className="fm-account">
            <button
              type="button"
              className="fm-profile"
              aria-pressed={profileActive}
              title="Jouw profiel en voorkeuren"
              onClick={() => navigate(onOpenProfile)}
            >
              {findFilmAvatar(avatarId) ? (
                <FilmAvatar avatarId={avatarId} name={displayName} className="h-[30px] w-[30px]" />
              ) : (
                <span className="fm-avatar" aria-hidden="true">
                  {displayName.trim().slice(0, 1).toUpperCase() ||
                    'U'}
                </span>
              )}

              <span className="fm-profile-name">
                {displayName || 'Jouw profiel'}
              </span>
            </button>

            <button
              type="button"
              className="fm-logout"
              onClick={() => navigate(onLogout)}
            >
              Uitloggen
            </button>
          </div>
        </div>
      </div>

      {/* Menu open: de pagina eronder donker maken, zodat het menu duidelijk los staat (tikken sluit het). */}
      {portalReady && menuOpen && !openedForSearch && createPortal(
        <div aria-hidden="true" className="fm-menu-backdrop fixed inset-0 z-30 bg-[#06111c]/65" onClick={() => setMenuOpen(false)} />,
        document.body)}

      {/* Telefoon: vaste balk onderin met de belangrijkste pagina's en zoeken.
          Buiten de kop geplaatst (portal), anders blijft hij aan de kop vastzitten in plaats van onderin het scherm. */}
      {portalReady && createPortal(
      <nav aria-label="Snelmenu" className="fixed inset-x-0 bottom-0 z-40 border-t border-sky-200/15 bg-[#132c43]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <ul className="grid grid-cols-5">
          {([
            { label: 'Aanbevolen', icon: 'home', item: byLabel('Aanbevolen') },
            { label: 'Watchlist', icon: 'bookmark', item: byLabel('Watchlist') },
            { label: 'Zoeken', icon: 'search', item: null },
            { label: 'Vrienden', icon: 'friends', item: byLabel('Vrienden') },
            { label: 'Gezien', icon: 'eye', item: byLabel('Gezien') },
          ] satisfies Array<{ label: string; icon: IconName; item: NavigationItem | null }>).map(({ label, icon, item }) => {
            const active = item ? item.active && !searching : searching;
            return (
              <li key={label}>
                <button
                  type="button"
                  aria-current={active && item ? 'page' : undefined}
                  onClick={() => {
                    if (item) {
                      navigate(item.action);
                      return;
                    }
                    // Meteen tekenen en de cursor erin zetten: een iPhone opent het toetsenbord alleen tijdens de tik zelf.
                    flushSync(() => { setOpenedForSearch(true); setMenuOpen(true); });
                    searchInput()?.focus();
                  }}
                  className={`relative flex w-full flex-col items-center gap-0.5 py-2 text-[10px] font-semibold transition ${active ? 'text-white' : 'text-sky-100/70'}`}
                >
                  {active && <span aria-hidden="true" className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-rose-400" />}
                  <Icon name={icon} filled={active} className="h-[22px] w-[22px]" />
                  {label}
                  {item?.count ? <span className="absolute right-[18%] top-1 rounded-full bg-rose-500 px-1.5 text-[9px] font-bold leading-4 text-white">{item.count}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>,
      document.body)}
    </header>
  );
}



 