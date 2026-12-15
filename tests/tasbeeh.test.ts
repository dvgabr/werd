import test from 'node:test';
import assert from 'node:assert/strict';

import { BUILTIN_PHRASES, feedbackFor, isTargetHit, missingBuiltins, normalizeArabic, roundState, tapCue } from '../src/lib/tasbeeh';

test('T1: rounds restart progress while the total keeps counting', () => {
  const at33 = roundState(33, 33, true);
  assert.equal(at33.round, 1);
  assert.equal(at33.inRound, 33, 'the round finishes exactly on the target');
  assert.equal(at33.percent, 100);
  assert.equal(at33.roundComplete, true);

  const at34 = roundState(34, 33, true);
  assert.equal(at34.round, 2, 'the 34th count starts round two');
  assert.equal(at34.inRound, 1, 'progress restarts from one');
  assert.equal(at34.percent, 3);
  assert.equal(at34.total, 34, 'the total is untouched');

  const at67 = roundState(67, 33, true);
  assert.equal(at67.round, 3);
  assert.equal(at67.inRound, 1);

  const at66 = roundState(66, 33, true);
  assert.equal(at66.round, 2);
  assert.equal(at66.inRound, 33);
  assert.equal(at66.roundComplete, true);
});

test('T2: without round mode the count keeps going but the ring restarts each pass', () => {
  const state = roundState(34, 33, false);
  assert.equal(state.round, 1);
  assert.equal(state.inRound, 34);
  assert.equal(state.percent, 3, 'the ring restarts after the target is reached');
  assert.equal(state.total, 34);
  assert.equal(state.roundComplete, false);

  const hit = roundState(33, 33, false);
  assert.equal(hit.percent, 100, 'a full pass fills the ring');
  assert.equal(hit.roundComplete, true);

  assert.equal(roundState(66, 33, false).percent, 100);
  assert.equal(roundState(67, 33, false).percent, 3);
});

test('T3: the alert fires only on the exact number', () => {
  assert.equal(isTargetHit(33, 33), true);
  assert.equal(isTargetHit(66, 33), true, 'every completed round lands on a multiple');
  assert.equal(isTargetHit(32, 33), false);
  assert.equal(isTargetHit(34, 33), false);
  assert.equal(isTargetHit(100, 100), true);
  assert.equal(isTargetHit(1000, 1000), true);
  assert.equal(isTargetHit(999, 1000), false);
  assert.equal(isTargetHit(0, 33), false, 'zero is not a completion');
});

test('T4: feedback never repeats for the same number and respects the switches', () => {
  const base = { target: 33, haptics: true, sound: true };
  assert.equal(feedbackFor({ ...base, previous: 32, next: 33 }), 'complete');
  assert.equal(feedbackFor({ ...base, previous: 33, next: 33 }), 'none', 'standing still never alerts again');
  assert.equal(feedbackFor({ ...base, previous: 33, next: 34 }), 'tick');
  assert.equal(feedbackFor({ ...base, previous: 31, next: 32 }), 'tick');
  assert.equal(feedbackFor({ ...base, previous: 31, next: 32, haptics: false, sound: false }), 'none');
  assert.equal(feedbackFor({ ...base, previous: 32, next: 33, haptics: false, sound: true }), 'complete', 'sound alone still alerts');
  assert.equal(feedbackFor({ ...base, previous: 32, next: 33, haptics: true, sound: false }), 'complete');
});

test('T7: reaching the target alerts even when tap feedback is off', () => {
  const base = { previous: 32, next: 33, target: 33, tapHaptics: false, tapSound: false };
  assert.deepEqual(tapCue({ ...base, completion: 'both' }), { haptic: 'done', sound: 'complete' });
  assert.deepEqual(tapCue({ ...base, completion: 'vibrate' }), { haptic: 'done', sound: null });
  assert.deepEqual(tapCue({ ...base, completion: 'sound' }), { haptic: null, sound: 'complete' });
  assert.deepEqual(tapCue({ ...base, completion: 'off' }), { haptic: null, sound: null });
  assert.deepEqual(
    tapCue({ ...base, previous: 33, next: 34, tapHaptics: true, tapSound: true, completion: 'off' }),
    { haptic: 'tap', sound: 'tick' },
  );
  assert.deepEqual(tapCue({ ...base, previous: 33, next: 33, completion: 'both' }), { haptic: null, sound: null });
});

test('T5: the four short phrases are offered once, with their own default counts', () => {
  const targets = Object.fromEntries(BUILTIN_PHRASES.map((p) => [p.id, p.target]));
  assert.equal(targets.tb_subhan, 33);
  assert.equal(targets.tb_hamd, 33);
  assert.equal(targets.tb_akbar, 33);
  assert.equal(targets.tb_hawla, 100);
  assert.equal(BUILTIN_PHRASES.length, 4);

  const all = missingBuiltins([]);
  assert.equal(all.length, 4, 'a fresh install gets all four');

  // The same phrase written with diacritics or a different alef is not offered twice.
  const alreadyHas = ['سُبْحَانَ اللَّهِ', 'الحمد لله'];
  const missing = missingBuiltins(alreadyHas);
  assert.equal(missing.length, 2);
  assert.deepEqual(missing.map((p) => p.id), ['tb_akbar', 'tb_hawla']);
  assert.equal(normalizeArabic('لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ'), normalizeArabic('لا حول ولا قوة الا بالله'));
});

test('T6: every phrase in the picker is vocalised, and the wording never changed', async () => {
  const { PRESET_DISPLAY_TITLES, displayTitle, hasDiacritics } = await import('../src/lib/tasbeeh');
  const { adhkar } = await import('../src/data/content');

  // The four short phrases carry full diacritics.
  for (const phrase of BUILTIN_PHRASES) assert.ok(hasDiacritics(phrase.text), `${phrase.id} is vocalised`);

  // Every preset shows a vocalised title...
  for (const id of ['m17', 'm22', 'm6', 'a6']) {
    const stored = adhkar.find((a) => a.id === id)?.title ?? '';
    const shown = displayTitle(id, stored);
    assert.ok(hasDiacritics(shown), `${id} is vocalised in the picker`);
    // ...and stripping the harakat gives back exactly the stored wording.
    assert.equal(normalizeArabic(shown), normalizeArabic(stored), `${id} keeps its exact wording`);
  }
  assert.equal(Object.keys(PRESET_DISPLAY_TITLES).length, 4);
});

test('feedback fires on every tap or only when the count is done', () => {
  const base = { previous: 0, next: 1, target: 3, tapHaptics: true, tapSound: true, completion: 'both' as const };
  assert.equal(tapCue({ ...base, when: 'each' }).haptic, 'tap', 'each tap cues');
  assert.equal(tapCue({ ...base, when: 'complete' }).haptic, null, 'quiet until the count is done');
  assert.equal(tapCue({ ...base, when: 'complete' }).sound, null);
  const done = tapCue({ ...base, previous: 2, next: 3, when: 'complete' });
  assert.equal(done.haptic, 'done', 'the completion still cues');
  assert.equal(done.sound, 'complete');
});
