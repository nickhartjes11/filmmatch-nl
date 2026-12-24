'use client';

import { useCallback, useEffect, useState } from 'react';
import { createSupabaseBrowserClient } from '../supabase/client';

export interface TopMovie { movieId: number; average: number; votes: number }

// Met minder films is het nog geen ranglijst: dan blijft de Top 50 onzichtbaar.
const MIN_MOVIES = 5;

// De best beoordeelde films van alle gebruikers. Bestaat de functie nog niet in de database, dan blijft de lijst leeg.
export function useTopMovies(userId: string | null) {
  const [loaded, setLoaded] = useState<{ userId: string; movies: TopMovie[] } | null>(null);

  const refresh = useCallback(async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase || !userId) return;
    try {
      const { data, error } = await supabase.rpc('fm_top_movies');
      if (error || !Array.isArray(data)) return;
      setLoaded({
        userId,
        movies: (data as Array<{ movie_id: number; average: number | string; votes: number }>)
          .map((row) => ({ movieId: Number(row.movie_id), average: Number(row.average), votes: Number(row.votes) })),
      });
    } catch {
      // Even geen verbinding: de volgende keer beter.
    }
  }, [userId]);

  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);

  const movies = loaded && loaded.userId === userId ? loaded.movies : [];
  return { movies, available: movies.length >= MIN_MOVIES, refresh };
}
