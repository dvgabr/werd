import { tafsirs as raw } from '../data/content';
import { AVAILABLE, type Provider } from './types';

export type TafsirEntry = {
  id: string;
  ref: string;
  surah: string;
  numberInSurah: number;
  ayah: string;
  text: string;
  source?: string;
};

const ENTRIES = raw as TafsirEntry[];

/** One verified tafsir source is bundled (Muyassar). Others can be added here. */
export const tafsirProvider: Provider<TafsirEntry> & {
  sources: { id: string; nameAr: string; nameEn: string }[];
  byId(id: string): TafsirEntry | null;
  forAyah(surah: number, ayah: number): TafsirEntry[];
  forSurah(surah: number): TafsirEntry[];
} = {
  source: {
    id: 'muyassar',
    nameAr: 'تفسير المیسر',
    nameEn: 'Tafsir al-Muyassar',
    attribution: 'تفسير المیسر (مجمع الملك فهد) — نص مضمّن كما ورد',
    version: '1',
  },
  availability: AVAILABLE,
  all: () => ENTRIES,
  sources: [{ id: 'muyassar', nameAr: 'تفسير المیسر', nameEn: 'Tafsir al-Muyassar' }],
  byId(id) {
    return ENTRIES.find((t) => t.id === id) ?? null;
  },
  forAyah(surah, ayah) {
    return ENTRIES.filter((t) => t.ref === `${surah}:${ayah}`);
  },
  forSurah(surah) {
    return ENTRIES.filter((t) => Number(t.ref.split(':')[0]) === surah);
  },
};
