/**
 * The eight Arabic tafsirs bundled by the Quran-Data-JSON dataset.
 *
 * The dataset ships one file per surah, per tafsir:
 * `tafsir/ar/<id>/<NNN>.json`. Only the metadata lives here; the text is either
 * bundled (Muyassar) or downloaded once per surah and cached on the device.
 */
export type TafsirSource = {
  id: string;
  nameAr: string;
  nameEn: string;
  authorAr: string;
  authorEn: string;
  /** Bundled with the app, so this source also works offline before any download. */
  bundled?: boolean;
};

export const TAFSIR_SOURCES: TafsirSource[] = [
  {
    id: 'muyassar',
    nameAr: 'التفسير الميسر',
    nameEn: 'Tafsir al-Muyassar',
    authorAr: 'مجمع الملك فهد لطباعة المصحف الشريف',
    authorEn: 'King Fahd Quran Printing Complex',
    bundled: true,
  },
  {
    id: 'jalalayn',
    nameAr: 'تفسير الجلالين',
    nameEn: 'Tafsir al-Jalalayn',
    authorAr: 'جلال الدين المحلي وجلال الدين السيوطي',
    authorEn: 'Jalal al-Din al-Mahalli and al-Suyuti',
  },
  {
    id: 'saadi',
    nameAr: 'تفسير السعدي',
    nameEn: "Tafsir al-Sa'di",
    authorAr: 'عبد الرحمن بن ناصر السعدي',
    authorEn: "Abd al-Rahman al-Sa'di",
  },
  {
    id: 'baghawi',
    nameAr: 'تفسير البغوي',
    nameEn: 'Tafsir al-Baghawi',
    authorAr: 'أبو محمد الحسين بن مسعود البغوي',
    authorEn: 'Al-Baghawi',
  },
  {
    id: 'wasit-tantawi',
    nameAr: 'تفسير الوسيط لطنطاوي',
    nameEn: 'Al-Wasit by Tantawi',
    authorAr: 'محمد سيد طنطاوي',
    authorEn: 'Muhammad Sayyid Tantawi',
  },
  {
    id: 'ibn-kathir',
    nameAr: 'تفسير ابن كثير',
    nameEn: 'Tafsir Ibn Kathir',
    authorAr: 'إسماعيل بن عمر بن كثير',
    authorEn: 'Ibn Kathir',
  },
  {
    id: 'qurtubi',
    nameAr: 'تفسير القرطبي',
    nameEn: 'Tafsir al-Qurtubi',
    authorAr: 'أبو عبد الله محمد بن أحمد القرطبي',
    authorEn: 'Al-Qurtubi',
  },
  {
    id: 'tabari',
    nameAr: 'تفسير الطبري',
    nameEn: 'Tafsir al-Tabari',
    authorAr: 'أبو جعفر محمد بن جرير الطبري',
    authorEn: 'Al-Tabari',
  },
];

export const DEFAULT_TAFSIR_SOURCE = 'muyassar';

const SOURCE_BY_ID = new Map(TAFSIR_SOURCES.map((source) => [source.id, source]));

export function tafsirSourceById(id: string | null | undefined): TafsirSource | null {
  if (!id) return null;
  return SOURCE_BY_ID.get(id) ?? null;
}

/** Unknown or missing ids fall back to the bundled source instead of crashing. */
export function resolveTafsirSource(id: string | null | undefined): TafsirSource {
  return tafsirSourceById(id) ?? tafsirSourceById(DEFAULT_TAFSIR_SOURCE) ?? TAFSIR_SOURCES[0];
}

export function tafsirSurahFile(surah: number): string {
  return `${String(surah).padStart(3, '0')}.json`;
}

/**
 * Pinned to one commit rather than to `main`: the tafsir is downloaded on first
 * open, and a moving branch would silently change the text under a reader who
 * saved nothing. Bumping this constant is how the text is updated, on purpose.
 * Commit 12fd3205, 2026-12-12.
 */
const DATASET_COMMIT = '12fd3205013774830bc1eb1f9f061def327ba007';
const CDN_BASE = `https://cdn.jsdelivr.net/gh/meibassam/Quran-Data-JSON@${DATASET_COMMIT}/tafsir/ar`;
const RAW_BASE = `https://raw.githubusercontent.com/meibassam/Quran-Data-JSON/${DATASET_COMMIT}/tafsir/ar`;

/** Primary URL (jsDelivr) and the raw GitHub fallback for one surah. */
export function tafsirSurahUrls(sourceId: string, surah: number): [string, string] {
  const file = tafsirSurahFile(surah);
  return [`${CDN_BASE}/${sourceId}/${file}`, `${RAW_BASE}/${sourceId}/${file}`];
}
