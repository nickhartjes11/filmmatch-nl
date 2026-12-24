import assert from 'node:assert/strict';
import test from 'node:test';
import { formatChatTime, formatDay, groupReactions, readChatTarget, toChat, withMyReaction } from './chat.ts';

const now = new Date(2026, 11, 24, 0, 30);
const at = (day: number, hour = 23, month = 11, year = 2026) => new Date(year, month, day, hour, 5).toISOString();

test('gisteravond laat heet gisteren, ook al is het pas een halfuur geleden', () => {
  assert.equal(formatDay(at(23), now), 'Gisteren');
  assert.equal(formatChatTime(at(23), now), 'gisteren');
  assert.equal(formatDay(at(24, 0), now), 'Vandaag');
  assert.equal(formatChatTime(at(24, 0), now), '00:05');
});

test('oudere berichten krijgen de dag of de datum', () => {
  assert.equal(formatDay(at(21), now), 'maandag');
  assert.equal(formatDay(at(1), now), '1 december');
  assert.equal(formatDay(at(1, 12, 5, 2025), now), '1 juni 2025');
});

test('link uit een melding: alleen een geldige vriend en film', () => {
  const id = '22222222-2222-4222-8222-222222222222';
  assert.deepEqual(readChatTarget(new URLSearchParams(`met=${id}&film=438631`)), { friendId: id, movieId: 438631 });
  for (const query of ['', `met=${id}`, `met=${id}&film=0`, `met=${id}&film=1.5`, 'met=abc&film=1', `met=${id}x&film=1`]) {
    assert.equal(readChatTarget(new URLSearchParams(query)), null, query);
  }
});

test('getallen uit de database worden echte getallen, een lege naam wordt Vriend', () => {
  const chat = toChat({ friend_id: 'a', display_name: ' ', movie_id: '12', last_body: 'hoi', last_mine: true, last_at: '', message_count: '3', unread: '0', muted: false });
  assert.equal(chat.movieId, 12);
  assert.equal(chat.unread, 0);
  assert.equal(chat.friendName, 'Vriend');
});

test('emoji per bericht: eigen keuze vervangen en weghalen, die van je vriend blijft', () => {
  const grouped = groupReactions([{ message_id: '7', mine: false, emoji: 'wow' }, { message_id: 7, mine: true, emoji: 'heart' }, { message_id: 8, mine: true, emoji: 'onbekend' }]);
  assert.deepEqual(Object.keys(grouped), ['7']);
  assert.deepEqual(withMyReaction(grouped[7], 'popcorn'), [{ mine: false, emoji: 'wow' }, { mine: true, emoji: 'popcorn' }]);
  assert.deepEqual(withMyReaction(grouped[7], null), [{ mine: false, emoji: 'wow' }]);
  assert.deepEqual(withMyReaction(undefined, null), []);
});
