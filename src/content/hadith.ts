import type { Provider } from './types';
import { AVAILABLE } from './types';
import { getNawawiSnapshot } from './nawawi-store';
import type { HadithItem } from '../data/content';

export type HadithCollection = { id: string; nameAr: string; nameEn: string; count: number };

/**
 * The bundled records carry their reference as one string ("الأربعون النووية 1"),
 * so the collection name and the hadith number are read from it. Nothing is
 * invented: if a record had no reference, it simply gets no collection.
 */
export function splitReference(source: string): { collection: string; number: string } {
  const match = source.trim().match(/^(.*?)[\s\u00A0]*(\d+)\s*$/);
  if (!match) return { collection: source.trim(), number: '' };
  return { collection: match[1].trim(), number: match[2] };
}

export function collectionIdOf(name: string): string {
  return name.trim().replace(/\s+/g, '-');
}

/** Collections derived from the current records, in the order they appear. */
export function hadithCollections(items: HadithItem[] = hadithItems()): HadithCollection[] {
  const map = new Map<string, HadithCollection>();
  for (const item of items) {
    const { collection } = splitReference(item.source);
    const id = collectionIdOf(collection);
    const found = map.get(id);
    if (found) found.count += 1;
    else map.set(id, { id, nameAr: collection, nameEn: collection, count: 1 });
  }
  return [...map.values()];
}

/** The records loaded right now; empty until the downloaded edition is read. */
export function hadithItems(): HadithItem[] {
  return getNawawiSnapshot().items;
}

/**
 * The Forty Hadith of Imam al-Nawawi. The text comes from the downloaded
 * `book-nawawi40` edition (AhmedBaset/hadith-json, pinned commit), not from the
 * bundle, and every record is in the same collection.
 */
export const hadithProvider: Provider<HadithItem> & {
  collections: HadithCollection[];
  byCollection(id: string): HadithItem[];
  byId(id: string): HadithItem | null;
  /** The derived collection a hadith belongs to, or null when its reference has none. */
  collectionId(hadithId: string): string | null;
  readMinutes(hadithId: string): number;
} = {
  source: {
    id: 'downloaded-book-nawawi40',
    nameAr: 'الأربعون النووية',
    nameEn: 'The Forty Hadith of Imam Nawawi',
    attribution:
      'الأربعون النووية للإمام يحيى بن شرف النووي، النص من مشروع hadith-json (github.com/AhmedBaset/hadith-json)',
    version: '1',
  },
  availability: AVAILABLE,
  all: () => hadithItems(),
  get collections() {
    return hadithCollections();
  },
  byId(id) {
    return hadithItems().find((h) => h.id === id) ?? null;
  },
  collectionId(hadithId) {
    const item = hadithItems().find((h) => h.id === hadithId);
    if (!item) return null;
    const { collection } = splitReference(item.source);
    return collection ? collectionIdOf(collection) : null;
  },
  readMinutes() {
    return 0;
  },
  byCollection(id: string) {
    return hadithItems().filter((h) => collectionIdOf(splitReference(h.source).collection) === id);
  },
};
