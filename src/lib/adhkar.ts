/**
 * Adhkar reader display preferences. Kept pure so the controls, the persisted
 * setting and the tests all agree on the same bounds and steps.
 */
import type { TasbeehCompletion } from '../types';
import { DEFAULT_READER_ALIGN, READER_ALIGN_OPTIONS, resolveReaderAlign } from './reader';

export const ADHKAR_FONT_MIN = 15;
export const ADHKAR_FONT_MAX = 31;
export const ADHKAR_FONT_STEP = 2;
export const DEFAULT_ADHKAR_FONT_SIZE = 19;

export const ADHKAR_COMPLETION_OPTIONS: TasbeehCompletion[] = ['both', 'vibrate', 'sound', 'off'];
export const DEFAULT_ADHKAR_COMPLETION: TasbeehCompletion = 'vibrate';

/** The reader offers right (the Arabic default), centred, and left alignment. */
export const ADHKAR_ALIGN_OPTIONS = READER_ALIGN_OPTIONS;
export const DEFAULT_ADHKAR_ALIGN = DEFAULT_READER_ALIGN;
export const resolveAdhkarAlign = resolveReaderAlign;

/** A stored value from an older build or a bad write falls back to vibration-only. */
export function resolveAdhkarCompletion(value: unknown): TasbeehCompletion {
  return ADHKAR_COMPLETION_OPTIONS.includes(value as TasbeehCompletion)
    ? (value as TasbeehCompletion)
    : DEFAULT_ADHKAR_COMPLETION;
}

/** Snap any stored value onto the supported 15, 17, … 31 scale. */
export function clampAdhkarFontSize(value: unknown): number {
  const raw = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_ADHKAR_FONT_SIZE;
  const steps = Math.round((raw - ADHKAR_FONT_MIN) / ADHKAR_FONT_STEP);
  const snapped = ADHKAR_FONT_MIN + Math.max(0, steps) * ADHKAR_FONT_STEP;
  return Math.min(ADHKAR_FONT_MAX, Math.max(ADHKAR_FONT_MIN, snapped));
}

/** Move one step up or down; the ends of the scale stay put. */
export function stepAdhkarFontSize(current: unknown, delta: number): number {
  const size = clampAdhkarFontSize(current);
  if (delta === 0) return size;
  return clampAdhkarFontSize(size + Math.sign(delta) * ADHKAR_FONT_STEP);
}

/** Reading text needs room for Arabic diacritics; keep the ratio in one place. */
export function adhkarLineHeight(fontSize: unknown): number {
  return Math.round(clampAdhkarFontSize(fontSize) * 1.8);
}
