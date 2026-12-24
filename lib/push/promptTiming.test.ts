import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ASK_AGAIN_AFTER_MS, mayAskAgain } from './promptTiming.ts';

const now = 1_800_000_000_000;

test('nog nooit weggeklikt of een kapotte waarde: de vraag mag', () => {
  assert.equal(mayAskAgain(null, now), true);
  assert.equal(mayAskAgain('onzin', now), true);
});

test('na "Nu niet" een maand rust, daarna mag het weer', () => {
  assert.equal(mayAskAgain(String(now), now), false);
  assert.equal(mayAskAgain(String(now - ASK_AGAIN_AFTER_MS + 1), now), false);
  assert.equal(mayAskAgain(String(now - ASK_AGAIN_AFTER_MS), now), true);
});
