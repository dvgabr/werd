import raw from './content.json';

export type DhikrGroup = 'morning' | 'evening' | 'after' | 'sleep' | 'waking' | 'home' | 'mosque' | 'general';

export type DhikrItem = {
  id: string;
  group: DhikrGroup;
  title: string;
  text: string;
  count: number;
  source: string;
};

export type HadithItem = { id: string; text: string; source: string };
export type TafsirItem = {
  id: string;
  ref: string;
  surah: string;
  numberInSurah: number;
  ayah: string;
  text: string;
  source: string;
};
export type SunnahItem = { id: string; title: string; detail: string; source: string };

type Content = {
  adhkar: DhikrItem[];
  hadith: HadithItem[];
  tafsir: TafsirItem[];
  sunan: SunnahItem[];
  fastSources: Record<string, string>;
};

const content = raw as unknown as Content;

export const adhkar = content.adhkar;
export const hadiths = content.hadith;
export const tafsirs = content.tafsir;
export const sunan = content.sunan;

export function adhkarByGroup(group: DhikrGroup): DhikrItem[] {
  return adhkar.filter((a) => a.group === group);
}

export const ADHKAR_GROUPS: { key: DhikrGroup; labelKey: string }[] = [
  { key: 'morning', labelKey: 'adhkar.morning' },
  { key: 'evening', labelKey: 'adhkar.evening' },
  { key: 'after', labelKey: 'adhkar.after' },
  { key: 'sleep', labelKey: 'adhkar.sleepWaking' },
  { key: 'home', labelKey: 'adhkar.home' },
  { key: 'mosque', labelKey: 'adhkar.mosque' },
  { key: 'general', labelKey: 'adhkar.general' },
];
