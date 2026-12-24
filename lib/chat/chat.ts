// Gegevens en kleine hulpjes voor gesprekken tussen vrienden (één gesprek per vriend per film).

export const MAX_MESSAGE_LENGTH = 1000;

export interface Chat {
  friendId: string;
  friendName: string;
  movieId: number;
  lastBody: string;
  lastMine: boolean;
  lastAt: string;
  messageCount: number;
  unread: number;
  muted: boolean;
}

export interface ChatMessage {
  id: number;
  mine: boolean;
  body: string;
  createdAt: string;
}

export interface ChatTarget {
  friendId: string;
  movieId: number;
}

// Zo komt een gesprek uit de functie fm_chats (supabase/messages.sql).
export interface ChatRow {
  friend_id: string;
  display_name: string | null;
  movie_id: number | string;
  last_body: string;
  last_mine: boolean;
  last_at: string;
  message_count: number | string;
  unread: number | string;
  muted: boolean;
}

export const chatKey = (friendId: string, movieId: number) => `${friendId}:${movieId}`;

export function toChat(row: ChatRow): Chat {
  return {
    friendId: row.friend_id,
    friendName: row.display_name?.trim() || 'Vriend',
    movieId: Number(row.movie_id),
    lastBody: row.last_body,
    lastMine: row.last_mine,
    lastAt: row.last_at,
    messageCount: Number(row.message_count),
    unread: Number(row.unread),
    muted: row.muted,
  };
}

// De link uit een melding: /?open=chat&met=<vriend>&film=<film>.
export function readChatTarget(params: URLSearchParams): ChatTarget | null {
  const friendId = params.get('met') ?? '';
  const movieId = Number(params.get('film'));
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(friendId) || !Number.isSafeInteger(movieId) || movieId <= 0) return null;
  return { friendId, movieId };
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const daysAgo = (date: Date, now: Date) => Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
}

// Kopje boven de berichten van één dag.
export function formatDay(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const days = daysAgo(date, now);
  if (days <= 0) return 'Vandaag';
  if (days === 1) return 'Gisteren';
  if (days < 7) return date.toLocaleDateString('nl-NL', { weekday: 'long' });
  return date.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

// Kort, voor in de lijst met gesprekken.
export function formatChatTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const days = daysAgo(date, now);
  if (days <= 0) return formatClock(iso);
  if (days === 1) return 'gisteren';
  if (days < 7) return date.toLocaleDateString('nl-NL', { weekday: 'short' });
  return date.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });
}
