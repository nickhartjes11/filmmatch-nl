'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createSupabaseBrowserClient } from '../supabase/client';
import { chatKey, toChat, type Chat, type ChatRow } from './chat';

const REFRESH_MS = 60_000;
// De functies bestaan nog niet in de database: dan blijven gesprekken onzichtbaar.
const MISSING_FUNCTION = new Set(['PGRST202', '42883']);

// Al je gesprekken, met het aantal ongelezen berichten. Ververst elke minuut, als je terugkomt
// in de app en zodra er een melding binnenkomt.
export function useChats(userId: string | null) {
  const [loaded, setLoaded] = useState<{ userId: string; chats: Chat[]; blocked: string[] } | null>(null);

  const refresh = useCallback(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase || !userId) return true;
    try {
      const [chatsResult, blocksResult] = await Promise.all([supabase.rpc('fm_chats'), supabase.rpc('fm_my_blocks')]);
      if (chatsResult.error) return !MISSING_FUNCTION.has(chatsResult.error.code);
      const rows: ChatRow[] = Array.isArray(chatsResult.data) ? chatsResult.data : [];
      const blocks: Array<{ id: string }> = Array.isArray(blocksResult.data) ? blocksResult.data : [];
      setLoaded((current) => ({
        userId,
        chats: rows.map(toChat),
        blocked: blocksResult.error ? current?.blocked ?? [] : blocks.map((row) => row.id),
      }));
    } catch {
      // Even geen verbinding: de volgende keer beter.
    }
    return true;
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const update = () => {
      if (document.visibilityState !== 'visible') return;
      void refresh().then((exists) => { if (!exists) stop(); });
    };
    const onPush = (event: MessageEvent) => { if (event.data?.type === 'filmmatch:push') update(); };
    const stop = () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      navigator.serviceWorker?.removeEventListener('message', onPush);
    };
    const timer = setInterval(update, REFRESH_MS);
    document.addEventListener('visibilitychange', update);
    navigator.serviceWorker?.addEventListener('message', onPush);
    update();
    return stop;
  }, [userId, refresh]);

  const current = loaded && loaded.userId === userId ? loaded : null;
  const chats = useMemo(() => current?.chats ?? [], [current]);
  const byKey = useMemo(() => new Map(chats.map((chat) => [chatKey(chat.friendId, chat.movieId), chat])), [chats]);
  return {
    available: current !== null,
    chats,
    byKey,
    blocked: current?.blocked ?? [],
    // Aantal gesprekken met iets nieuws.
    unreadCount: chats.filter((chat) => chat.unread > 0).length,
    refresh,
  };
}
