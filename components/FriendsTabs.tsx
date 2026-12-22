'use client';

interface FriendsTabsProps {
  active: 'friends' | 'watch-together';
  onSelect: (tab: 'friends' | 'watch-together') => void;
}

const TABS = [
  { id: 'friends', label: 'Mijn vrienden', icon: '👯' },
  { id: 'watch-together', label: 'Samen kijken', icon: '🍿' },
] as const;

// Vrienden en Samen kijken horen bij elkaar: één plek in het menu, met tabjes bovenaan de pagina.
export default function FriendsTabs({ active, onSelect }: FriendsTabsProps) {
  return (
    <nav aria-label="Vrienden" className="flex">
      <div className="grid w-full grid-cols-2 gap-1 rounded-full bg-[#10283e]/70 p-1 sm:w-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-current={active === tab.id ? 'page' : undefined}
            onClick={() => { if (active !== tab.id) onSelect(tab.id); }}
            className="whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold text-sky-100 transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 aria-[current=page]:bg-[#f1f5f9] aria-[current=page]:text-[#173553] sm:px-6"
          >
            <span aria-hidden="true">{tab.icon} </span>{tab.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
