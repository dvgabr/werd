import { hadiths as raw } from '../data/content';
import { AVAILABLE, type Provider } from './types';

export type HadithItem = { id: string; source: string; text: string };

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

/**
 * The bundled hadith set: the Forty Hadith of Imam al-Nawawi. The text comes from
 * the nawawi40.json book in AhmedBaset/hadith-json, and every record is in the
 * same collection, so the browse screen derives one filter from the references.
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
    id: 'bundled-nawawi40',
    nameAr: 'الأربعون النووية',
    nameEn: 'The Forty Hadith of Imam Nawawi',
    attribution: 'الأربعون النووية للإمام يحيى بن شرف النووي، النص من مشروع hadith-json (github.com/AhmedBaset/hadith-json)',
    version: '1',
  },
  availability: AVAILABLE,
  all: () => raw as HadithItem[],
  /** Collections derived from the bundled references; chapters are not modelled. */
  collections: (() => {
    const map = new Map<string, HadithCollection>();
    for (const item of raw as HadithItem[]) {
      const { collection } = splitReference(item.source);
      const id = collectionIdOf(collection);
      const found = map.get(id);
      if (found) found.count += 1;
      else map.set(id, { id, nameAr: collection, nameEn: collection, count: 1 });
    }
    return [...map.values()];
  })(),
  byId(id) {
    return (raw as HadithItem[]).find((h) => h.id === id) ?? null;
  },
  collectionId(hadithId) {
    const item = (raw as HadithItem[]).find((h) => h.id === hadithId);
    if (!item) return null;
    const { collection } = splitReference(item.source);
    return collection ? collectionIdOf(collection) : null;
  },
  readMinutes() {
    return 0;
  },
  byCollection(id: string) {
    return (raw as HadithItem[]).filter((h) => collectionIdOf(splitReference(h.source).collection) === id);
  },
};
