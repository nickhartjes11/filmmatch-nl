'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactionId } from '../chat/chat';
import { createSupabaseBrowserClient } from '../supabase/client';
import { toRatingReactions, withRatingReaction, type RatingReaction } from './ratingReactions';

// Emoji's bij cijfers ophalen en zetten. reactions is null zolang de database dit nog niet kent.
export function useRatingReactions(userId: string | null | undefined) {
  const [loaded, setLoaded] = useState<{ userId: string; reactions: RatingReaction[] } | null>(null);
  const [error, setError] = useState('');
  // Telt je eigen wijzigingen, zodat een oudere keer verversen ze niet terugdraait.
  const revision = useRef(0);

  const refresh = useCallback(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase || !userId) return;
    const started = revision.current;
    try {
      const { data, error: loadError } = await supabase.rpc('fm_rating_reactions_list');
      if (!loadError && started === revision.current) setLoaded({ userId, reactions: toRatingReactions(Array.isArray(data) ? data : []) });
    } catch {
      // Even geen verbinding: de volgende keer beter.
    }
  }, [userId]);

  useEffect(() => {
    const update = () => { if (document.visibilityState === 'visible') void refresh(); };
    const onPush = (event: MessageEvent) => { if (event.data?.type === 'filmmatch:push') update(); };
    update();
    document.addEventListener('visibilitychange', update);
    navigator.serviceWorker?.addEventListener('message', onPush);
    return () => {
      document.removeEventListener('visibilitychange', update);
      navigator.serviceWorker?.removeEventListener('message', onPush);
    };
  }, [refresh]);

  const react = async (ownerId: string, movieId: number, emoji: ReactionId | null, movieTitle: string) => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase || !userId) return;
    const mine = ++revision.current;
    setError('');
    setLoaded((current) => current && { ...current, reactions: withRatingReaction(current.reactions, { ownerId, movieId, userId }, emoji) });
    let failed = false;
    try {
      failed = Boolean((await supabase.rpc('fm_set_rating_reaction', { p_owner: ownerId, p_movie_id: movieId, p_emoji: emoji })).error);
    } catch { failed = true; }
    if (!failed && emoji) {
      void fetch('/api/push/reaction', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ownerId, movieId, movieTitle }), keepalive: true }).catch(() => {});
    }
    if (mine !== revision.current) return;
    // Alles wat vóór nu is opgevraagd, kan nog de oude stand hebben.
    revision.current++;
    if (failed) {
      setError('Je emoji is niet opgeslagen. Probeer het opnieuw.');
      await refresh();
    }
  };

  return { reactions: loaded && loaded.userId === userId ? loaded.reactions : null, error, react };
}
