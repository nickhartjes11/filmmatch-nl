'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Movie } from '../../components/types';
import { createSupabaseBrowserClient } from '../supabase/client';
import type { FriendRatingRow } from './friendInsights';

// Cijfers en streamingdiensten van je vrienden ophalen. Wordt gebruikt voor de smaakmatch,
// "Hier zijn jullie het oneens over" en "Aanraders van je vrienden".
export function useFriendRatings(friendIds: readonly string[]) {
  const [rows, setRows] = useState<FriendRatingRow[]>([]);
  const [services, setServices] = useState<Record<string, string[]>>({});
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const friendKey = [...friendIds].sort().join(',');

  useEffect(() => {
    if (!friendKey) {
      setRows([]);
      setServices({});
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void (async () => {
      try {
        const supabase = createSupabaseBrowserClient();
        if (!supabase) return;
        const ids = friendKey.split(',');
        const [ratingsResult, profilesResult] = await Promise.all([
          supabase.from('movie_ratings').select('user_id, movie_id, rating, created_at').in('user_id', ids).order('created_at', { ascending: false }).limit(2000),
          supabase.from('profiles').select('id, streaming_services').in('id', ids),
        ]);
        if (!active) return;
        const ratingRows: Array<{ user_id: string; movie_id: number | string; rating: number | string; created_at: string | null }> = ratingsResult.data ?? [];
        setRows(ratingRows.map((row) => ({ user_id: row.user_id, movie_id: Number(row.movie_id), rating: Number(row.rating), created_at: row.created_at ?? null })));
        const profiles: Array<{ id: string; streaming_services: string[] | null }> = profilesResult.data ?? [];
        setServices(Object.fromEntries(profiles.map((profile) => [profile.id, Array.isArray(profile.streaming_services) ? profile.streaming_services : []])));
        // Apart opgehaald, zodat de rest blijft werken als de kolom avatar_id nog niet bestaat.
        const avatarResult = await supabase.from('profiles').select('id, avatar_id').in('id', ids);
        const avatarRows: Array<{ id: string; avatar_id: string | null }> = avatarResult.error ? [] : avatarResult.data ?? [];
        if (active) setAvatars(Object.fromEntries(avatarRows.flatMap((row) => row.avatar_id ? [[row.id, row.avatar_id]] : [])));
      } catch {
        // Zonder deze gegevens tonen we gewoon minder details.
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [friendKey]);

  return { rows, services, avatars, loading };
}

// Filmgegevens (poster, genres, IMDb) ophalen voor films die we nog niet kennen.
export function useMovieMetadata(movieIds: readonly number[], knownMovies: readonly Movie[]) {
  return useMovieMetadataState(movieIds, knownMovies).getMovie;
}

// Hetzelfde, maar je weet ook of alles al binnen is (nodig als je over alle films samen iets uitrekent).
export function useMovieMetadataState(movieIds: readonly number[], knownMovies: readonly Movie[]) {
  const [metadata, setMetadata] = useState<Record<number, Movie>>({});
  // Films waarvan het ophalen klaar is, ook als het niet lukte.
  const [settled, setSettled] = useState<ReadonlySet<number>>(new Set());
  const requested = useRef(new Set<number>());
  const known = useMemo(() => new Map(knownMovies.map((movie) => [movie.id, movie])), [knownMovies]);
  const idKey = [...new Set(movieIds)].sort((a, b) => a - b).join(',');

  useEffect(() => {
    if (!idKey) return;
    const missing = idKey.split(',').map(Number).filter((id) => !requested.current.has(id) && !known.get(id)?.genres?.length);
    if (!missing.length) return;
    missing.forEach((id) => requested.current.add(id));
    void (async () => {
      for (let offset = 0; offset < missing.length; offset += 25) {
        const batch = missing.slice(offset, offset + 25);
        try {
          const response = await fetch(`/api/movies?metadataIds=${batch.join(',')}`);
          if (!response.ok) continue;
          const data = await response.json();
          const movies: Movie[] = Array.isArray(data.movies) ? data.movies : [];
          setMetadata((current) => ({ ...current, ...Object.fromEntries(movies.map((movie) => [movie.id, movie])) }));
        } catch {
          // Zonder poster tonen we een plaatshouder.
        } finally {
          setSettled((current) => new Set([...current, ...batch]));
        }
      }
    })();
  }, [idKey, known]);

  return {
    getMovie: (id: number): Movie | undefined => metadata[id] ?? known.get(id),
    loading: movieIds.some((id) => !settled.has(id) && !known.get(id)?.genres?.length),
  };
}

const AVATAR_GRADIENTS = [
  'from-sky-500 to-indigo-600',
  'from-rose-500 to-amber-500',
  'from-emerald-500 to-teal-600',
  'from-violet-500 to-fuchsia-600',
  'from-orange-500 to-rose-600',
];

// Vaste, vrolijke kleur per vriend.
export function avatarGradient(id: string): string {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export function formatRating(rating: number): string {
  return String(Math.round(rating * 10) / 10).replace('.', ',');
}
 