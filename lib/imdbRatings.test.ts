import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveImdbRatings } from './imdbRatings.ts';

// Nepdatabase: kent één cijfer en onthoudt wat er wordt opgeslagen.
function fakeDatabase() {
  const saved: Record<string, Array<{ imdb_id: string }>> = {};
  const client = {
    from: (table: string) => ({
      select: () => ({
        in: async () => ({ data: table === 'movie_imdb_cache' ? [{ imdb_id: 'tt1', imdb_rating: 8.5, imdb_votes: 900 }] : [], error: null }),
      }),
      upsert: async (rows: Array<{ imdb_id: string }>) => { saved[table] = rows; return { error: null }; },
    }),
  };
  return { client: client as unknown as SupabaseClient, saved };
}

// OMDb die pas na een tijdje antwoordt.
function withSlowOmdb(t: { after: (fn: () => void) => void }, delayMs: number) {
  const realFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = realFetch; });
  globalThis.fetch = (async (url: string) => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return Response.json(String(url).includes('tt2') ? { imdbRating: '7.1', imdbVotes: '1,234' } : { Response: 'False' });
  }) as typeof fetch;
}

test('zoeken wacht niet op OMDb en slaat het cijfer daarna op', async (t) => {
  withSlowOmdb(t, 200);
  const { client, saved } = fakeDatabase();
  const tasks: Array<() => Promise<void>> = [];
  const start = performance.now();
  const result = await resolveImdbRatings(client, ['tt1', 'tt2', 'tt3'], new Map(), 'test', (task) => { tasks.push(task); });
  assert.ok(performance.now() - start < 100);
  assert.equal(result.get('tt1')?.rating, '8.5');
  assert.equal(result.get('tt2')?.rating, null);
  assert.equal(tasks.length, 1);
  await tasks[0]();
  assert.deepEqual(saved.movie_imdb_cache.map((row) => row.imdb_id), ['tt2']);
  assert.deepEqual(saved.imdb_rating_misses.map((row) => row.imdb_id), ['tt3']);
});

test('buiten het zoeken komt het cijfer nog steeds meteen mee', async (t) => {
  withSlowOmdb(t, 20);
  const { client, saved } = fakeDatabase();
  let saving: Promise<void> | undefined;
  const result = await resolveImdbRatings(client, ['tt1', 'tt2'], new Map(), 'test', undefined, (work) => { saving = work; });
  assert.deepEqual(result.get('tt2'), { rating: '7.1', votes: 1234 });
  // Het opslaan wordt doorgegeven, zodat de server erop kan wachten.
  assert.ok(saving);
  await saving;
  assert.deepEqual(saved.movie_imdb_cache.map((row) => row.imdb_id), ['tt2']);
});

test('alles al bekend: niets op de achtergrond', async () => {
  const { client } = fakeDatabase();
  const tasks: unknown[] = [];
  await resolveImdbRatings(client, ['tt1'], new Map(), 'test', (task) => { tasks.push(task); });
  assert.equal(tasks.length, 0);
});
