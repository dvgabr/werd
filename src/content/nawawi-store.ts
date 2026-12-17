import type { HadithEdition } from '../lib/hadith-parse';
import type { HadithItem } from '../data/content';

/**
 * The loaded state of the Forty Hadith, kept apart from the code that fetches
 * it so the screens and the tests can read it without pulling in the device
 * modules the download needs.
 */
export type NawawiStatus = 'loading' | 'ready' | 'missing';

export type NawawiSnapshot = { status: NawawiStatus; items: HadithItem[] };

let snapshot: NawawiSnapshot = { status: 'loading', items: [] };
const listeners = new Set<() => void>();

export function publishNawawi(next: NawawiSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

export function subscribeNawawi(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getNawawiSnapshot(): NawawiSnapshot {
  return snapshot;
}

/** The hadith of one downloaded edition, in the shape the screens already use. */
export function nawawiItems(edition: HadithEdition | null): HadithItem[] {
  if (!edition) return [];
  return edition.hadiths.map((row) => ({
    id: `nawawi-${row.number}`,
    source: `الأربعون النووية ${row.number}`,
    text: row.text,
  }));
}
