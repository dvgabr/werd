import type { ReaderAlign } from '../types';

/** One reading size for the whole app, and the range it may take. */
export const READER_FONT_MIN = 15;
export const READER_FONT_MAX = 30;
export const DEFAULT_READER_SIZE = 19;

export function clampReaderFontSize(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_READER_SIZE;
  return Math.min(READER_FONT_MAX, Math.max(READER_FONT_MIN, Math.round(value)));
}

export function resolveReaderAlign(value: unknown): ReaderAlign {
  return value === 'left' || value === 'center' || value === 'right' ? value : 'right';
}

/** Line height for a reading size, used by every reader so the rhythm matches. */
export function readerLineHeight(size: number): number {
  return Math.round(size * 1.9);
}
