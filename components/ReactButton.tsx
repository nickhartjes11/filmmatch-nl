import Icon from './Icon';
import type { Chat } from '../lib/chat/chat';

// "Reageer" onder een film van een vriend. Loopt er al een gesprek, dan zie je het aantal berichten.
export default function ReactButton({ chat, friendName, movieTitle, onClick }: { chat?: Chat; friendName: string; movieTitle: string; onClick: () => void }) {
  const unread = Boolean(chat?.unread);
  const label = chat ? `${chat.messageCount} ${chat.messageCount === 1 ? 'bericht' : 'berichten'}` : 'Reageer';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={chat ? `Gesprek met ${friendName} over ${movieTitle}, ${label}${unread ? ', nieuw' : ''}` : `Reageer op ${friendName} over ${movieTitle}`}
      className={`flex min-h-10 w-full items-center justify-center gap-2 rounded-full px-3 text-[0.8125rem] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 ${unread ? 'bg-rose-500/25 text-rose-100 hover:bg-rose-500/35' : 'bg-white/10 text-white hover:bg-white/20'}`}
    >
      <Icon name="chat" className="h-4 w-4" />
      {label}
      {unread && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-rose-400" />}
    </button>
  );
}
