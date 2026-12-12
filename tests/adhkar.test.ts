import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ADHKAR_ALIGN_OPTIONS,
  ADHKAR_FONT_MAX,
  ADHKAR_FONT_MIN,
  DEFAULT_ADHKAR_ALIGN,
  DEFAULT_ADHKAR_COMPLETION,
  DEFAULT_ADHKAR_FONT_SIZE,
  adhkarLineHeight,
  clampAdhkarFontSize,
  resolveAdhkarAlign,
  resolveAdhkarCompletion,
  stepAdhkarFontSize,
} from '../src/lib/adhkar';
import { DEFAULT_SETTINGS } from '../src/store/defaults';
import { tapCue } from '../src/lib/tasbeeh';

test('the adhkar text size stays on its 15–31 scale', () => {
  assert.equal(ADHKAR_FONT_MIN, 15);
  assert.equal(ADHKAR_FONT_MAX, 31);
  assert.equal(DEFAULT_ADHKAR_FONT_SIZE, 19);

  assert.equal(clampAdhkarFontSize(undefined), 19);
  assert.equal(clampAdhkarFontSize(null), 19);
  assert.equal(clampAdhkarFontSize(Number.NaN), 19);
  assert.equal(clampAdhkarFontSize('23'), 19, 'raw strings fall back to the default');
  assert.equal(clampAdhkarFontSize(9), 15);
  assert.equal(clampAdhkarFontSize(90), 31);
  assert.equal(clampAdhkarFontSize(17), 17);
  assert.equal(clampAdhkarFontSize(23), 23);
});

test('the +/- controls move one step and stop at the ends', () => {
  assert.equal(stepAdhkarFontSize(19, 1), 21);
  assert.equal(stepAdhkarFontSize(19, -1), 17);
  assert.equal(stepAdhkarFontSize(15, -1), 15);
  assert.equal(stepAdhkarFontSize(31, 1), 31);
  assert.equal(stepAdhkarFontSize(19, 0), 19);
  assert.equal(stepAdhkarFontSize(undefined, 1), 21);
  assert.equal(stepAdhkarFontSize(30, 1), 31, 'a stored off-scale value snaps before stepping');
});

test('line height scales with the chosen text size', () => {
  assert.equal(adhkarLineHeight(19), 34);
  assert.equal(adhkarLineHeight(15), 27);
  assert.equal(adhkarLineHeight(31), 56);
  assert.equal(adhkarLineHeight(undefined), 34);
});

test('an unknown completion value falls back to vibration only', () => {
  assert.equal(DEFAULT_ADHKAR_COMPLETION, 'vibrate');
  for (const value of ['both', 'vibrate', 'sound', 'off'] as const) {
    assert.equal(resolveAdhkarCompletion(value), value);
  }
  assert.equal(resolveAdhkarCompletion('nope'), 'vibrate');
  assert.equal(resolveAdhkarCompletion(undefined), 'vibrate');
  assert.equal(resolveAdhkarCompletion(null), 'vibrate');
});

test('new adhkar preferences have safe defaults', () => {
  assert.equal(DEFAULT_SETTINGS.adhkarFontSize, 19);
  assert.equal(DEFAULT_SETTINGS.adhkarHaptics, true);
  assert.equal(DEFAULT_SETTINGS.adhkarSound, false);
  assert.equal(DEFAULT_SETTINGS.adhkarCompletion, 'vibrate');
  assert.equal(DEFAULT_SETTINGS.adhkarAlign, 'right');
});

test('text alignment offers right, centre and left, and defaults to right', () => {
  assert.deepEqual(ADHKAR_ALIGN_OPTIONS, ['right', 'center', 'left']);
  assert.equal(DEFAULT_ADHKAR_ALIGN, 'right');
  for (const value of ADHKAR_ALIGN_OPTIONS) {
    assert.equal(resolveAdhkarAlign(value), value);
  }
  assert.equal(resolveAdhkarAlign('nope'), 'right');
  assert.equal(resolveAdhkarAlign(undefined), 'right');
  assert.equal(resolveAdhkarAlign(null), 'right');
  assert.equal(resolveAdhkarAlign(1), 'right');
});

test('the feedback cues follow the adhkar toggles', () => {
  const base = {
    previous: 0,
    next: 1,
    target: 3,
    tapHaptics: true,
    tapSound: false,
    completion: 'vibrate' as const,
  };
  assert.deepEqual(tapCue(base), { haptic: 'tap', sound: null });

  // Tapping vibration off leaves end-of-count feedback alone.
  assert.deepEqual(tapCue({ ...base, tapHaptics: false }), { haptic: null, sound: null });
  assert.deepEqual(tapCue({ ...base, previous: 2, next: 3 }), { haptic: 'done', sound: null });
  assert.deepEqual(tapCue({ ...base, previous: 2, next: 3, completion: 'both' }), {
    haptic: 'done',
    sound: 'complete',
  });
  assert.deepEqual(tapCue({ ...base, previous: 2, next: 3, completion: 'off' }), {
    haptic: null,
    sound: null,
  });
  // The count never exceeds its target, so the alert cannot repeat.
  assert.deepEqual(tapCue({ ...base, previous: 3, next: 3 }), { haptic: null, sound: null });
});
