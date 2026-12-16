import { adhkar } from '../data/content';
import type { CustomDhikr, TasbeehCompletion, TasbeehCompletionSound, TasbeehCompletionVibe } from '../types';

/**
 * Tasbeeh counting rules: the round the user is in, and exactly when the app may
 * alert. Kept pure so the behaviour can be tested without a screen.
 */

export type RoundState = {
  /** 1-based round number. */
  round: number;
  /** Count inside the current round, 1..target. */
  inRound: number;
  /** Cumulative count across rounds. */
  total: number;
  target: number;
  percent: number;
  /** True when the round is exactly at its target. */
  roundComplete: boolean;
};

/**
 * Count inside a round. At 33 with a target of 33 the round is finished, and the
 * 34th tap starts round 2 at 1 — progress restarts, the total keeps growing.
 */
export function roundState(total: number, target: number, rounds: boolean): RoundState {
  const safeTarget = Math.max(1, Math.round(target));
  const safeTotal = Math.max(0, Math.round(total));
  const cycle = safeTotal % safeTarget;
  const onTarget = cycle === 0 && safeTotal > 0;
  // The ring always measures the current pass towards the target, so it empties
  // when the count is reached even with round mode off, where the number keeps
  // counting past the target.
  const percent = onTarget ? 100 : Math.min(100, Math.round((cycle / safeTarget) * 100));
  if (!rounds) {
    return {
      round: 1,
      inRound: safeTotal,
      total: safeTotal,
      target: safeTarget,
      percent,
      roundComplete: onTarget,
    };
  }
  const finished = Math.floor(safeTotal / safeTarget);
  const inRound = onTarget ? safeTarget : cycle;
  return {
    // Landing exactly on the target finishes the round it belongs to; the next
    // tap is what opens a new one.
    round: onTarget ? finished : finished + 1,
    inRound,
    total: safeTotal,
    target: safeTarget,
    percent,
    roundComplete: inRound === safeTarget,
  };
}

/** The alert fires only when the count lands exactly on a multiple of the target. */
export function isTargetHit(total: number, target: number): boolean {
  const safeTarget = Math.max(1, Math.round(target));
  return total > 0 && total % safeTarget === 0;
}

export type Feedback = 'complete' | 'tick' | 'none';

/**
 * What the app may do on a tap. The completion alert only fires on the exact
 * number, never twice for the same count, and never when the count did not move.
 */
export function feedbackFor(args: {
  previous: number;
  next: number;
  target: number;
  haptics: boolean;
  sound: boolean;
}): Feedback {
  const { previous, next, target, haptics, sound } = args;
  if (next <= previous) return 'none';
  if (!haptics && !sound) return 'none';
  if (isTargetHit(next, target)) return 'complete';
  return 'tick';
}

export type TapCue = {
  haptic: 'tap' | 'done' | null;
  sound: 'tick' | 'complete' | null;
};

/**
 * The exact feedback for one tap. Reaching the target is its own choice: the
 * completion alert still fires when the per-tap vibration/sound are both off,
 * which is the behaviour people expect from a tasbeeh (a long buzz at 33).
 */
export function tapCue(args: {
  previous: number;
  next: number;
  target: number;
  tapHaptics: boolean;
  tapSound: boolean;
  completion: TasbeehCompletion;
  /** 'each' cues every tap; 'complete' stays quiet until the count is done. */
  when?: 'each' | 'complete';
}): TapCue {
  const { previous, next, target, tapHaptics, tapSound, completion, when = 'each' } = args;
  if (next <= previous) return { haptic: null, sound: null };
  if (isTargetHit(next, target)) {
    return {
      haptic: completion === 'both' || completion === 'vibrate' ? 'done' : null,
      sound: completion === 'both' || completion === 'sound' ? 'complete' : null,
    };
  }
  if (when === 'complete') return { haptic: null, sound: null };
  return {
    haptic: tapHaptics ? 'tap' : null,
    sound: tapSound ? 'tick' : null,
  };
}

/** Strip Arabic diacritics and unify letter shapes so "سبحان الله" matches "سُبْحَانَ اللَّهِ". */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The two completion switches, read out of the one stored value. */
export type CompletionToggles = { vibrate: boolean; sound: boolean };

export function completionToggles(completion: TasbeehCompletion): CompletionToggles {
  return { vibrate: completion === 'both' || completion === 'vibrate', sound: completion === 'both' || completion === 'sound' };
}

/** Flip one switch and keep the other where it was. */
export function withCompletionToggle(completion: TasbeehCompletion, patch: Partial<CompletionToggles>): TasbeehCompletion {
  const now = { ...completionToggles(completion), ...patch };
  if (now.vibrate && now.sound) return 'both';
  if (now.vibrate) return 'vibrate';
  if (now.sound) return 'sound';
  return 'off';
}

/** Everything the completion alert needs, read from the one set of stored settings. */
export function completionFeedback(s: {
  tasbeehCompletion?: TasbeehCompletion;
  tasbeehCompletionSound?: TasbeehCompletionSound;
  tasbeehCompletionVibe?: TasbeehCompletionVibe;
}): { vibrate: boolean; sound: boolean; soundId: TasbeehCompletionSound; vibe: TasbeehCompletionVibe } {
  return {
    ...completionToggles(s.tasbeehCompletion ?? 'both'),
    soundId: s.tasbeehCompletionSound ?? 'complete',
    vibe: s.tasbeehCompletionVibe ?? 'long',
  };
}

export const COMPLETION_SOUNDS: TasbeehCompletionSound[] = ['complete', 'bell', 'chime', 'soft'];
export const COMPLETION_VIBES: TasbeehCompletionVibe[] = ['long', 'success', 'strong', 'double'];

export type BuiltinPhrase = { id: string; text: string; target: number };

/** The short tasbeeh phrases, with a sensible default count each. */
export const BUILTIN_PHRASES: BuiltinPhrase[] = [
  { id: 'tb_subhan', text: 'سُبْحَانَ اللَّهِ', target: 33 },
  { id: 'tb_hamd', text: 'الْحَمْدُ لِلَّهِ', target: 33 },
  { id: 'tb_akbar', text: 'اللَّهُ أَكْبَرُ', target: 33 },
  { id: 'tb_hawla', text: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', target: 100 },
  // The four phrases the user asked for. «سُبْحَانَ اللَّهِ وَبِحَمْدِهِ» is not
  // repeated here: m17 already carries it with a target of 100, and listing it
  // twice would show the same dhikr twice in the picker.
  { id: 'tb_subhan_hamd_azim', text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ سُبْحَانَ اللَّهِ الْعَظِيمِ', target: 100 },
  { id: 'tb_tahlil', text: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ', target: 100 },
  { id: 'tb_azim', text: 'سُبْحَانَ اللَّهِ الْعَظِيمِ', target: 33 },
];

/**
 * Built-in phrases the user does not already have, compared on the normalised
 * text so a phrase is never listed twice under two spellings.
 */
export function missingBuiltins(existing: string[]): BuiltinPhrase[] {
  const seen = new Set(existing.map(normalizeArabic));
  return BUILTIN_PHRASES.filter((phrase) => !seen.has(normalizeArabic(phrase.text)));
}


/**
 * The preset titles as they are shown in the tasbeeh picker, fully vocalised so
 * they match the short phrases. Wording is byte-for-byte the same as the Adhkar
 * entries; only the harakat were added, and a test proves it.
 */
export const PRESET_DISPLAY_TITLES: Record<string, string> = {
  m17: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
  m22: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
};

/** True when the text carries at least one harakah. */
export function hasDiacritics(text: string): boolean {
  return /[\u064B-\u0652]/.test(text);
}

/** The vocalised form of a preset title, falling back to the stored title. */
export function displayTitle(id: string, stored: string): string {
  return PRESET_DISPLAY_TITLES[id] ?? stored;
}

export type TasbeehPhrase = { id: string; title: string; text: string; target: number; custom: boolean };

const PRESET_IDS = ['m17', 'm22'];

/**
 * Every phrase the tasbeeh screen offers: the remembered adhkar presets, the
 * short phrases the user does not already have, then their own additions. The
 * home counter resolves the same list, so both screens count the same phrase.
 */
export function tasbeehPhrases(custom: Pick<CustomDhikr, 'id' | 'text' | 'target'>[]): TasbeehPhrase[] {
  const presets: TasbeehPhrase[] = PRESET_IDS.map((id) => {
    const item = adhkar.find((a) => a.id === id);
    return {
      id,
      title: displayTitle(id, item?.title ?? id),
      text: item?.text ?? '',
      target: item && item.count > 1 ? item.count : 33,
      custom: false,
    };
  }).filter((p) => p.title !== p.id);
  const mine: TasbeehPhrase[] = custom.map((c) => ({ id: c.id, title: c.text, text: c.text, target: c.target, custom: true }));
  // Short phrases are added unless the user already has them, compared without
  // diacritics so the same phrase never appears twice.
  const existing = [...presets.map((p) => p.text), ...mine.map((p) => p.text)];
  const builtins: TasbeehPhrase[] = missingBuiltins(existing).map((phrase) => ({
    id: phrase.id,
    title: phrase.text,
    text: phrase.text,
    target: phrase.target,
    custom: false,
  }));
  return [...builtins,...presets, ...mine,];
}
