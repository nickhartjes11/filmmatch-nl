import assert from 'node:assert/strict';
import test from 'node:test';
import { createGuardedFetch, trackDatabase } from './databaseGuard.ts';

type Context = { after: (fn: () => void) => void };
function withDatabase(t: Context, answer: (init?: RequestInit) => Promise<Response>) {
  const realFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = realFetch; });
  let calls = 0;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => { calls++; return answer(init); }) as typeof fetch;
  return () => calls;
}
const read = (db: typeof fetch, init?: RequestInit) => trackDatabase(() => db('https://db.test', init).then(() => 'ok', () => 'mislukt'));

test('gezond antwoord is volledig, ook als er geen cijfer in de database staat', async (t) => {
  withDatabase(t, async () => Response.json([]));
  assert.deepEqual(await read(createGuardedFetch()), { result: 'ok', incomplete: false });
});

test('fout van de database: onvolledig, en daarna slaat de noodrem over tot de pauze voorbij is', async (t) => {
  let status = 503;
  const calls = withDatabase(t, async () => new Response(null, { status }));
  const db = createGuardedFetch({ pauseMs: 100 });
  assert.equal((await read(db)).incomplete, true);
  status = 200;
  assert.deepEqual(await read(db), { result: 'mislukt', incomplete: true });
  assert.equal(calls(), 1);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal((await read(db)).incomplete, false);
});

test('te trage database: onvolledig', async (t) => {
  withDatabase(t, (init) => new Promise((_resolve, reject) => {
    // Houdt de test wakker; de tijdslimiet zelf doet dat niet.
    const keepAlive = setTimeout(() => {}, 5000);
    init?.signal?.addEventListener('abort', () => { clearTimeout(keepAlive); reject(init.signal?.reason); });
  }));
  assert.deepEqual(await read(createGuardedFetch({ timeoutMs: 20 })), { result: 'mislukt', incomplete: true });
});

test('andere leesfouten zijn onvolledig, maar een pagina voorbij het einde niet', async (t) => {
  let status = 401;
  withDatabase(t, async () => new Response(null, { status }));
  const db = createGuardedFetch();
  assert.equal((await read(db)).incomplete, true);
  status = 416;
  assert.equal((await read(db)).incomplete, false);
});

test('mislukt opslaan maakt het antwoord niet onvolledig en zet de noodrem niet aan', async (t) => {
  withDatabase(t, async (init) => {
    if (init?.method === 'POST') return new Response(null, { status: 503 });
    if (init?.method === 'PATCH') throw new TypeError('fetch failed');
    return Response.json([]);
  });
  const db = createGuardedFetch();
  assert.equal((await read(db, { method: 'POST' })).incomplete, false);
  assert.deepEqual(await read(db, { method: 'PATCH' }), { result: 'mislukt', incomplete: false });
  assert.deepEqual(await read(db), { result: 'ok', incomplete: false });
});

test('gelijktijdige bezoeken beïnvloeden elkaar niet', async (t) => {
  const answers = [400, 200];
  withDatabase(t, async () => {
    const status = answers.shift();
    await new Promise((resolve) => setTimeout(resolve, 10));
    return new Response(null, { status });
  });
  const db = createGuardedFetch();
  const results = await Promise.all([read(db), read(db)]);
  assert.deepEqual(results.map((item) => item.incomplete), [true, false]);
});
