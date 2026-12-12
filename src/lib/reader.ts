/**
 * Reading preferences shared by the text readers (adhkar, tafsir). Kept pure so
 * the screen controls, the stored settings and the tests agree.
 */
import type { ReaderAlign } from '../types';

export const READER_ALIGN_OPTIONS: ReaderAlign[] = ['right', 'center', 'left'];
export const DEFAULT_READER_ALIGN: ReaderAlign = 'right';

/** A stored value from an older build or a bad write falls back to right-aligned. */
export function resolveReaderAlign(value: unknown): ReaderAlign {
  return READER_ALIGN_OPTIONS.includes(value as ReaderAlign) ? (value as ReaderAlign) : DEFAULT_READER_ALIGN;
}
