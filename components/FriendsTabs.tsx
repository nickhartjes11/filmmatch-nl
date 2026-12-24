'use client';

import Icon from './Icon';

export type FriendsTab = 'friends' | 'chats' | 'watch-together';

interface FriendsTabsProps {
  active: FriendsTab;
  // Gesprekken tonen we alleen als ze werken (zie useChats).
  showChats: boolean;
  unreadChats: number;
  onSelect: (tab: FriendsTab) => void;
}

const TABS = [
  { id: 'friends', label: 'Vrienden', icon: 'friends' },
  { id: 'chats', label: 'Gesprekken', icon: 'chat' },
  { id: 'watch-together', label: 'Samen kijken', icon: 'screen' },
] as const;

// Vrienden, Gesprekken en Samen kijken horen bij elkaar: één plek in het menu, met tabjes bovenaan de pagina.
export default function FriendsTabs({ active, showChats, unreadChats, onSelect }: FriendsTabsProps) {
  return (
    <nav aria-label="Vrienden" className="flex">
      <div className="flex w-full gap-1 rounded-full bg-[#10283e]/70 p-1 sm:w-auto">
        {TABS.filter((tab) => showChats || tab.id !== 'chats').map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-current={active === tab.id ? 'page' : undefined}
            onClick={() => { if (active !== tab.id) onSelect(tab.id); }}
            className="inline-flex flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-1.5 py-2.5 text-[0.8125rem] font-bold text-sky-100 transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 aria-[current=page]:bg-[#f1f5f9] aria-[current=page]:text-[#173553] sm:gap-2 sm:px-6 sm:text-sm"
          >
            <Icon name={tab.icon} className={`h-[18px] w-[18px] ${!showChats ? '' : unreadChats > 0 ? 'max-[439px]:hidden' : 'max-[379px]:hidden'}`} />{tab.label}
            {tab.id === 'chats' && unreadChats > 0 && <span aria-label={`${unreadChats} met nieuwe berichten`} className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-extrabold text-white">{unreadChats}</span>}
          </button>
        ))}
      </div>
    </nav>
  );
}
