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

test('T5: the short phrases are offered once, with their own default counts', () => {
  const targets = Object.fromEntries(BUILTIN_PHRASES.map((p) => [p.id, p.target]));
  assert.equal(targets.tb_subhan, 33);
  assert.equal(targets.tb_hamd, 33);
  assert.equal(targets.tb_akbar, 33);
  assert.equal(targets.tb_hawla, 100);
  assert.equal(targets.tb_subhan_hamd_azim, 100);
  assert.equal(targets.tb_tahlil, 100);
  assert.equal(targets.tb_azim, 33);
  assert.equal(BUILTIN_PHRASES.length, 7);

  const all = missingBuiltins([]);
  assert.equal(all.length, 7, 'a fresh install gets all seven');

  // The same phrase written with diacritics or a different alef is not offered twice.
  const alreadyHas = ['سُبْحَانَ اللَّهِ', 'الحمد لله'];
  const missing = missingBuiltins(alreadyHas);
  assert.equal(missing.length, 5);
  assert.deepEqual(missing.map((p) => p.id), ['tb_akbar', 'tb_hawla', 'tb_subhan_hamd_azim', 'tb_tahlil', 'tb_azim']);
  assert.equal(normalizeArabic('لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ'), normalizeArabic('لا حول ولا قوة الا بالله'));
});

test('T6: every phrase in the picker is vocalised, and the wording never changed', async () => {
  const { PRESET_DISPLAY_TITLES, displayTitle, hasDiacritics } = await import('../src/lib/tasbeeh');
  const { adhkar } = await import('../src/data/content');

  // Every short phrase carries full diacritics.
  for (const phrase of BUILTIN_PHRASES) assert.ok(hasDiacritics(phrase.text), `${phrase.id} is vocalised`);

  // Every preset shows a vocalised title...
  for (const id of ['m17', 'm22']) {
    const stored = adhkar.find((a) => a.id === id)?.title ?? '';
    const shown = displayTitle(id, stored);
    assert.ok(hasDiacritics(shown), `${id} is vocalised in the picker`);
    // ...and stripping the harakat gives back exactly the stored wording.
    assert.equal(normalizeArabic(shown), normalizeArabic(stored), `${id} keeps its exact wording`);
  }
  assert.equal(Object.keys(PRESET_DISPLAY_TITLES).length, 2);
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

test('T13: the phrases the user asked to drop are gone, and his four are in', async () => {
  const { tasbeehPhrases } = await import('../src/lib/tasbeeh');
  const list = tasbeehPhrases([]);
  const ids = list.map((p) => p.id);

  // m6 and a6 were removed from the shared list, so neither screen can show them.
  assert.equal(ids.includes('m6'), false);
  assert.equal(ids.includes('a6'), false);

  // His wording, exactly, including the tahlil that carries a comma.
  const texts = list.map((p) => p.text);
  assert.ok(texts.includes('سُبْحَانَ اللَّهِ وَبِحَمْدِهِ سُبْحَانَ اللَّهِ الْعَظِيمِ'));
  assert.ok(texts.includes('لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ'));
  assert.ok(texts.includes('سُبْحَانَ اللَّهِ الْعَظِيمِ'));
  // «سُبْحَانَ اللَّهِ وَبِحَمْدِهِ» stays once: m17 already carries it at 100.
  const shortHamd = list.filter((p) => normalizeArabic(p.text) === normalizeArabic('سُبْحَانَ اللَّهِ وَبِحَمْدِهِ') || normalizeArabic(p.title) === normalizeArabic('سُبْحَانَ اللَّهِ وَبِحَمْدِهِ'));
  assert.equal(shortHamd.length, 1);
  assert.equal(shortHamd[0].id, 'm17');

  // No phrase is listed twice under two spellings.
  const seen = new Set<string>();
  for (const phrase of list) {
    const key = normalizeArabic(phrase.title);
    assert.equal(seen.has(key), false, `${phrase.id} is a duplicate of another phrase`);
    seen.add(key);
  }
});

test('T14: a saved id that no longer exists falls back to the first phrase', async () => {
  const { tasbeehPhrases } = await import('../src/lib/tasbeeh');
  const list = tasbeehPhrases([]);
  // The home card and the tasbih screen both resolve the saved id this way.
  const resolve = (id: string) => list.find((p) => p.id === id) ?? list[0];
  assert.equal(resolve('m6').id, list[0].id, 'a removed preset renders the first phrase, never nothing');
  assert.equal(resolve('a6').id, list[0].id);
  assert.equal(resolve('m17').id, 'm17', 'a live id still wins');
});

test('T15: the completion switches are independent and both can be on', async () => {
  const { completionToggles, withCompletionToggle } = await import('../src/lib/tasbeeh');

  // The default: both on, and each switch reads its real stored value.
  assert.deepEqual(completionToggles('both'), { vibrate: true, sound: true });
  assert.deepEqual(completionToggles('vibrate'), { vibrate: true, sound: false });
  assert.deepEqual(completionToggles('sound'), { vibrate: false, sound: true });
  assert.deepEqual(completionToggles('off'), { vibrate: false, sound: false });

  // Turning one off leaves the other exactly where it was.
  assert.equal(withCompletionToggle('both', { sound: false }), 'vibrate');
  assert.equal(withCompletionToggle('both', { vibrate: false }), 'sound');
  assert.equal(withCompletionToggle('off', { sound: true }), 'sound');
  assert.equal(withCompletionToggle('vibrate', { sound: true }), 'both');
  assert.equal(withCompletionToggle('sound', { vibrate: true }), 'both');
  assert.equal(withCompletionToggle('sound', { sound: false }), 'off');
  // Every combination round-trips, so no switch can strand the stored value.
  for (const start of ['both', 'vibrate', 'sound', 'off'] as const) {
    for (const v of [true, false]) {
      for (const s of [true, false]) {
        const next = withCompletionToggle(withCompletionToggle(start, { vibrate: v }), { sound: s });
        assert.deepEqual(completionToggles(next), { vibrate: v, sound: s });
      }
    }
  }
});

test('T16: every completion sound and pattern has a name in both languages', async () => {
  const { COMPLETION_SOUNDS, COMPLETION_VIBES } = await import('../src/lib/tasbeeh');
  const { readFileSync } = await import('node:fs');
  const i18n = readFileSync(new URL('../src/i18n/index.ts', import.meta.url), 'utf8');
  assert.equal(COMPLETION_SOUNDS.length, 4);
  assert.equal(COMPLETION_VIBES.length, 4);
  for (const s of COMPLETION_SOUNDS) {
    const hits = i18n.split(`'tasbeeh.sound.${s}':`).length - 1;
    assert.equal(hits, 2, `${s} is named in both languages`);
  }
  for (const v of COMPLETION_VIBES) {
    const hits = i18n.split(`'tasbeeh.vibe.${v}':`).length - 1;
    assert.equal(hits, 2, `${v} is named in both languages`);
  }
});

test('T17: one completion config feeds both counters', async () => {
  const { completionFeedback } = await import('../src/lib/tasbeeh');
  // Nothing stored yet: both switches on, the first tone and the first pattern.
  assert.deepEqual(completionFeedback({}), { vibrate: true, sound: true, soundId: 'complete', vibe: 'long' });
  assert.deepEqual(completionFeedback({ tasbeehCompletion: 'vibrate', tasbeehCompletionSound: 'bell', tasbeehCompletionVibe: 'double' }), {
    vibrate: true,
    sound: false,
    soundId: 'bell',
    vibe: 'double',
  });
  assert.deepEqual(completionFeedback({ tasbeehCompletion: 'off' }), { vibrate: false, sound: false, soundId: 'complete', vibe: 'long' });
  // The adhkar reader derives its completion mode from the same object, so the
  // two screens can never disagree.
  for (const c of ['both', 'vibrate', 'sound', 'off'] as const) {
    const f = completionFeedback({ tasbeehCompletion: c });
    assert.deepEqual({ vibrate: f.vibrate, sound: f.sound }, completionTogglesOf(c));
  }
  function completionTogglesOf(c: 'both' | 'vibrate' | 'sound' | 'off') {
    return { vibrate: c === 'both' || c === 'vibrate', sound: c === 'both' || c === 'sound' };
  }
});
