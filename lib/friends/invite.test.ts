import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { clearInvite, inviteCode, inviteMessage, inviteUrl, parseInvite, readInvite, storeInvite, userIdFromInviteCode, whatsAppUrl } from './invite.ts';

const ID = '3f2a9c10-ffee-4bbb-8f01-0123456789ab';
const DAY = 24 * 60 * 60 * 1000;
afterEach(() => { Reflect.deleteProperty(globalThis, 'localStorage'); });

test('de code in de link hoort bij precies één gebruiker', () => {
  for (const id of [ID, '00000000-0000-4000-8000-000000000001', 'ffffffff-ffff-ffff-bfff-ffffffffffff', crypto.randomUUID()]) {
    const code = inviteCode(id)!;
    assert.match(code, /^[\w-]{22}$/);
    assert.equal(userIdFromInviteCode(code), id);
  }
  assert.equal(inviteCode('geen-id'), null);
  for (const code of ['', 'kort', '../../inloggen', 'a'.repeat(23), 'é'.repeat(22)]) assert.equal(userIdFromInviteCode(code), null);
});

test('het WhatsApp-bericht bevat jouw link', () => {
  assert.ok(inviteMessage(ID).endsWith(inviteUrl(ID)));
  assert.equal(new URL(whatsAppUrl(inviteMessage(ID))).searchParams.get('text'), inviteMessage(ID));
});

test('een uitnodiging blijft twee weken bewaard', () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value), removeItem: (key: string) => store.delete(key),
  } });
  storeInvite({ id: ID, name: 'Sanne' }, 0);
  assert.deepEqual(readInvite(13 * DAY), { id: ID, name: 'Sanne' });
  assert.equal(readInvite(15 * DAY), null);
  clearInvite();
  assert.equal(readInvite(0), null);
});

test('rommel is geen uitnodiging', () => {
  for (const value of [null, 'x', {}, { id: 'x', name: 'y' }, { id: 5 }]) assert.equal(parseInvite(value), null);
  assert.equal(readInvite(), null);
});
