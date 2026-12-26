import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { cardReviewCopy } from '../lib/card-review-copy.js';

const source = await readFile(new URL('../app/app/field-proven-premium-ui.tsx', import.meta.url), 'utf8');
test('all seven languages explain possible exceedances and unreadable days', () => {
  assert.deepEqual(Object.keys(cardReviewCopy).sort(), ['bg', 'de', 'en', 'hu', 'ro', 'ru', 'sr']);
  for (const copy of Object.values(cardReviewCopy)) {
    for (const key of ['possible', 'crew', 'unreadable', 'lost']) assert.ok(copy[key]?.length > 5, key);
  }
});
test('the screen separates possible from certain findings and names unreadable days', () => {
  assert.match(source, /f\.status === "review"/);
  assert.match(source, /analysis\.unreadableDates/);
  assert.match(source, /analysis\.recordsLost/);
});
