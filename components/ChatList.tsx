'use client';

import FilmAvatar from './FilmAvatar';
import Icon from './Icon';
import type { Movie } from './types';
import { chatKey, formatChatTime, type Chat } from '../lib/chat/chat';
import { useMovieMetadata } from '../lib/friends/useFriendData';

interface ChatListProps {
  chats: Chat[];
  allMovies: Movie[];
  avatars: Record<string, string>;
  onOpen: (friendId: string, movieId: number) => void;
  onShowFriends: () => void;
}

// Alle gesprekken onder elkaar, nieuwste bovenaan.
export default function ChatList({ chats, allMovies, avatars, onOpen, onShowFriends }: ChatListProps) {
  const getMovie = useMovieMetadata(chats.map((chat) => chat.movieId), allMovies);

  return (
    <section aria-labelledby="gesprekken-titel" className="mx-auto w-full max-w-2xl space-y-4 pb-6 text-sky-50">
      <h1 id="gesprekken-titel" className="text-2xl font-black tracking-[-0.03em] text-white sm:text-3xl">Gesprekken</h1>
      {chats.length === 0 ? (
        <div className="space-y-4 rounded-[1.75rem] bg-[#1b4163]/70 px-6 py-8 text-center">
          <Icon name="chat" className="mx-auto h-9 w-9 text-rose-300" />
          <div>
            <p className="font-bold text-white">Nog geen gesprekken</p>
            <p className="mt-1 text-sm text-sky-100/85">Tik op &ldquo;Reageer&rdquo; onder een film die een vriend een cijfer gaf.</p>
          </div>
          <button type="button" onClick={onShowFriends} className="rounded-full bg-rose-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-rose-400">Bekijk wat je vrienden beoordeelden</button>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-white/10 rounded-[1.75rem] bg-[#1b4163]/70 px-2 sm:px-3">
            {chats.map((chat) => {
              const movie = getMovie(chat.movieId);
              const isNew = chat.unread > 0;
              return (
                <li key={chatKey(chat.friendId, chat.movieId)}>
                  <button
                    type="button"
                    onClick={() => onOpen(chat.friendId, chat.movieId)}
                    className="flex w-full items-center gap-4 rounded-2xl px-2 py-3 text-left transition hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
                  >
                    <span className="relative shrink-0">
                      <span className="block h-[4.5rem] w-12 overflow-hidden rounded-lg bg-[#10283e]">
                        {movie?.poster_path && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`https://image.tmdb.org/t/p/w154${movie.poster_path}`} alt="" className="h-full w-full object-cover" />
                        )}
                      </span>
                      <FilmAvatar avatarId={avatars[chat.friendId]} name={chat.friendName} seed={chat.friendId} className="absolute -bottom-1.5 -right-2 h-7 w-7 text-[11px] ring-[3px] ring-[#1b4163]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9375rem] text-sky-100"><strong className="font-extrabold text-white">{chat.friendName}</strong>{movie ? ` over ${movie.title}` : ''}</span>
                      <span className={`mt-0.5 block truncate text-sm ${isNew ? 'font-bold text-white' : 'text-sky-100/75'}`}>{chat.lastMine ? 'Jij: ' : ''}{chat.lastBody}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1.5 text-xs text-sky-100/75">
                      {formatChatTime(chat.lastAt)}
                      {isNew && <span aria-label={`${chat.unread} nieuw`} className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-extrabold text-white">{chat.unread}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="px-6 text-center text-[0.8125rem] leading-relaxed text-sky-100/75">Een gesprek begin je door te reageren op het cijfer van een vriend.</p>
        </>
      )}
    </section>
  );
}
