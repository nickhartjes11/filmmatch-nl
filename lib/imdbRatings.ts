import type { SupabaseClient } from '@supabase/supabase-js';

const pendingImdbRatings = new Map<string, Promise<string | null>>();

const IMDB_CACHE_MAX_AGE_MS = 48 * 60 * 60 * 1000;
// Heeft OMDb (nog) geen cijfer voor een film? Dan vragen we het pas na deze tijd opnieuw.
const IMDB_MISS_RETRY_MS = 12 * 60 * 60 * 1000;

// OMDb geeft stemmen als tekst, bijvoorbeeld "28,754".
export function parseImdbVotes(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const number = Number(String(value).replace(/[^0-9]/g, ''));
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function validImdbRating(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && number <= 10
    ? number.toFixed(1)
    : null;
}

async function recentlyMissed(supabase: SupabaseClient | null, imdbId: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase
      .from('imdb_rating_misses')
      .select('checked_at')
      .eq('imdb_id', imdbId)
      .maybeSingle();
    if (error || !data) return false;
    const age = Date.now() - Date.parse(data.checked_at || '');
    return Number.isFinite(age) && age >= 0 && age < IMDB_MISS_RETRY_MS;
  } catch {
    return false;
  }
}

async function rememberMiss(supabase: SupabaseClient | null, imdbId: string): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase
      .from('imdb_rating_misses')
      .upsert({ imdb_id: imdbId, checked_at: new Date().toISOString() }, { onConflict: 'imdb_id' });
    if (error) console.warn('IMDb-miss kon niet worden opgeslagen:', error.message);
  } catch {
    // Niet erg: dan proberen we het de volgende keer gewoon opnieuw.
  }
}

export async function getImdbRating(
  supabase: SupabaseClient | null,
  imdbId: string,
  apiKey: string,
  fallbackRating: unknown = null
): Promise<string | null> {
  const pending = pendingImdbRatings.get(imdbId);
  if (pending) return pending;

  const request = (async () => {
    let previousRating = validImdbRating(fallbackRating);
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('movie_imdb_cache')
          .select('imdb_rating, imdb_fetched_at')
          .eq('imdb_id', imdbId)
          .maybeSingle();

        if (!error && data) {
          const cachedRating = validImdbRating(data.imdb_rating);
          previousRating = cachedRating || previousRating;
          const fetchedAt = Date.parse(data.imdb_fetched_at || '');
          const age = Date.now() - fetchedAt;
          if (cachedRating && Number.isFinite(age) && age >= 0 && age < IMDB_CACHE_MAX_AGE_MS) {
            return cachedRating;
          }
        } else if (error) {
          console.warn('IMDb-cache kon niet worden gelezen:', error.message);
        }
      } catch {
        // Keep the last known rating available during database outages.
      }
    }

    // Nog geen cijfer bekend en OMDb had er onlangs ook geen? Dan niet opnieuw vragen.
    if (!previousRating && await recentlyMissed(supabase, imdbId)) return null;

    try {
      const response = await fetch(
        `https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&apikey=${encodeURIComponent(apiKey)}`,
        { cache: 'no-store', signal: AbortSignal.timeout(2500) }
      );
      if (!response.ok) {
        // Bijvoorbeeld als het dagquotum op is: even wachten in plaats van blijven vragen.
        if (!previousRating) await rememberMiss(supabase, imdbId);
        return previousRating;
      }
      const data = await response.json();
      const rating = data.Response === 'False' ? null : validImdbRating(data.imdbRating);
      if (!rating) {
        if (!previousRating) await rememberMiss(supabase, imdbId);
        return previousRating;
      }

      if (supabase) {
        try {
          const row = {
            imdb_id: imdbId,
            imdb_rating: Number(rating),
            imdb_fetched_at: new Date().toISOString(),
          };
          let { error } = await supabase
            .from('movie_imdb_cache')
            .upsert({ ...row, imdb_votes: parseImdbVotes(data.imdbVotes) }, { onConflict: 'imdb_id' });
          // Bestaat de kolom imdb_votes nog niet? Sla dan in elk geval het cijfer op.
          if (error && error.message.includes('imdb_votes')) {
            ({ error } = await supabase.from('movie_imdb_cache').upsert(row, { onConflict: 'imdb_id' }));
          }
          if (error) console.warn('IMDb-cache kon niet worden bijgewerkt:', error.message);
        } catch {
          console.warn('IMDb-cache kon niet worden bijgewerkt.');
        }
      }
      return rating;
    } catch {
      // A failed refresh never deletes the last known IMDb rating.
      return previousRating;
    }
  })();

  pendingImdbRatings.set(imdbId, request);
  try {
    return await request;
  } finally {
    pendingImdbRatings.delete(imdbId);
  }
}
 