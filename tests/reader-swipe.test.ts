import test from 'node:test';
import assert from 'node:assert/strict';

import { swipeTarget, swipeThreshold } from '../src/lib/reader-swipe';

const base = { dy: 0, width: 390, canPrev: true, canNext: true };

test('the swipe threshold is a real drag, never a quarter of the screen or more', () => {
  assert.equal(swipeThreshold(390), 90);
  assert.equal(swipeThreshold(240), 60);
  assert.equal(swipeThreshold(120), 48, 'a short screen still needs a deliberate drag');
});

test('in Arabic a rightward drag is the next entry, and a leftward one is previous', () => {
  // The next entry sits to the left in reading order, so the finger drags the
  // content to the right to bring it in — the same as the left-hand next arrow.
  assert.equal(swipeTarget({ ...base, dx: 120, rtl: true }), 'next');
  assert.equal(swipeTarget({ ...base, dx: -120, rtl: true }), 'prev');
  // English readers get the opposite, so the gesture matches their arrows.
  assert.equal(swipeTarget({ ...base, dx: -120, rtl: false }), 'next');
  assert.equal(swipeTarget({ ...base, dx: 120, rtl: false }), 'prev');
});

test('a short drag or a mostly vertical drag is not a page turn', () => {
  assert.equal(swipeTarget({ ...base, dx: 40, rtl: true }), null, 'under the threshold');
  assert.equal(swipeTarget({ ...base, dx: 120, dy: 110, rtl: true }), null, 'vertical scrolling wins');
  assert.equal(swipeTarget({ ...base, dx: 120, dy: 20, rtl: true }), 'next');
  // A flick counts even when it did not travel the full threshold.
  assert.equal(swipeTarget({ ...base, dx: 30, vx: 0.8, rtl: true }), 'next');
});

test('the first and last entry do not turn into nothing', () => {
  assert.equal(swipeTarget({ ...base, dx: 120, rtl: true, canNext: false }), null, 'last entry');
  assert.equal(swipeTarget({ ...base, dx: -120, rtl: true, canPrev: false }), null, 'first entry');
  assert.equal(swipeTarget({ ...base, dx: -120, rtl: true, canNext: false }), 'prev', 'the other way still works at the end');
});
