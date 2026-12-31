import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_DRAFT_KEY, packAccountDraft, readAccountDraft, type OnboardingDraft } from './onboardingDraft.ts';

const draft: OnboardingDraft = {
  savedAt: 1, displayName: 'Sanne', avatarId: 'popcorn', services: ['Netflix'],
  favorites: [862, 157336, 671], dislikes: [808, 8587], unseen: [120], dislikedGenres: ['Horror'],
  metadata: { 862: { id: 862, title: 'Toy Story' } },
};
// Zoals Supabase het teruggeeft: eenmaal door JSON heen.
const metadataOf = (value: unknown) => JSON.parse(JSON.stringify({ display_name: 'Sanne', [ACCOUNT_DRAFT_KEY]: value }));

describe('smaak bij je account', () => {
  test('alle keuzes komen terug op een ander apparaat', () => {
    const read = readAccountDraft(metadataOf(packAccountDraft(draft)));
    assert.ok(read);
    for (const key of ['displayName', 'avatarId', 'services', 'favorites', 'dislikes', 'unseen', 'dislikedGenres'] as const) assert.deepEqual(read[key], draft[key]);
    assert.equal((read.metadata[862] as { title: string }).title, 'Toy Story');
    assert.equal(Object.keys(read.metadata).length, 6);
  });

  test('blijft klein genoeg voor de logincookie, ook met heel veel films', () => {
    const many = Array.from({ length: 500 }, (_, index) => 1_000_000 + index);
    assert.ok(JSON.stringify(packAccountDraft({ ...draft, favorites: many, dislikes: many, unseen: many })).length < 2500);
  });

  test('niets, gewist, onvolledig of rommel geeft geen smaak terug', () => {
    assert.equal(readAccountDraft(undefined), null);
    assert.equal(readAccountDraft({ display_name: 'Sanne' }), null);
    assert.equal(readAccountDraft(metadataOf(null)), null);
    assert.equal(readAccountDraft(metadataOf({ ...packAccountDraft(draft), favorites: [862] })), null);
    assert.equal(readAccountDraft(metadataOf({ ...packAccountDraft(draft), services: [] })), null);
    assert.equal(readAccountDraft(metadataOf({ services: 'x', favorites: ['a', -1, {}] })), null);
  });
});
