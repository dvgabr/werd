import rawQuran from '../data/quran.json';

type AyahRow = [string, number, number, number];
type SurahRow = { n: number; name: string; ayahs: AyahRow[] };
const SURAHS = (rawQuran as unknown as { surahs: SurahRow[] }).surahs;

/** The portion a memorisation day covers, in mushaf terms. */
export type PortionUnit = 'quarter' | 'half' | 'page' | 'twoPages' | 'hizb';

/**
 * A hizb is 10 pages, so half of it is 5 and a quarter is 2.5. Fractions are
 * kept here and turned into ayat per surah when a day is built, because a page
 * holds a different number of ayat in each surah.
 */
export const PORTION_PAGES: Record<PortionUnit, number> = {
  quarter: 2.5,
  half: 5,
  page: 1,
  twoPages: 2,
  hizb: 10,
};

export type MemoPlan = {
  /** First day of the plan, as a day key. */
  startDate: string;
  /** Study days each week, 1 to 7. The other days are rest days. */
  daysPerWeek: number;
  unit: PortionUnit;
  /** The surah he is memorising now. */
  surah: number;
  /** The ayah he is at in it. */
  fromAyah: number;
};

export type MemoPlanDay = {
  date: string;
  surah: number;
  fromAyah: number;
  toAyah: number;
  /** Pages this day actually crosses, counted from the mushaf pages. */
  pages: number;
  /** True when this day finishes the surah it is in. */
  endsSurah: boolean;
};

const row = (surah: number): SurahRow | undefined => SURAHS.find((s) => s.n === surah);
const pageOf = (surah: number, ayah: number): number => row(surah)?.ayahs[ayah - 1]?.[1] ?? 0;

export function surahLength(surah: number): number {
  return row(surah)?.ayahs.length ?? 0;
}

/** The pages a surah spans, and how many ayat a page holds in it on average. */
export function surahPages(surah: number): number {
  const length = surahLength(surah);
  if (!length) return 0;
  return pageOf(surah, length) - pageOf(surah, 1) + 1;
}

export function ayahsPerPage(surah: number): number {
  const pages = surahPages(surah);
  return pages > 0 ? surahLength(surah) / pages : 0;
}

/** How many ayat a portion of this unit comes to in this surah, never zero. */
export function portionAyahs(surah: number, unit: PortionUnit): number {
  const perPage = ayahsPerPage(surah);
  return Math.max(1, Math.round(PORTION_PAGES[unit] * perPage));
}

/**
 * The weekdays a plan studies on, as getDay numbers with Sunday as 0. The study
 * days are spread across the week rather than piled at its start, so five days a
 * week leaves two rest days apart instead of a weekend at the end.
 */
export function studyWeekdays(daysPerWeek: number): number[] {
  const n = Math.max(1, Math.min(7, Math.round(daysPerWeek)));
  const days = new Set<number>();
  for (let i = 0; i < n; i += 1) days.add(Math.round((i * 7) / n) % 7);
  return [...days].sort((a, b) => a - b);
}

// Day keys are calendar days, so they are stepped in UTC: a local midnight in a
// timezone ahead of UTC is the previous day once it is written as an ISO string.
function atUtc(dayKey: string): Date {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
}

function addDays(dayKey: string, days: number): string {
  const d = atUtc(dayKey);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const weekdayOf = (dayKey: string): number => atUtc(dayKey).getUTCDay();

/** One day's portion, never crossing into the next surah. */
function takePortion(surah: number, fromAyah: number, unit: PortionUnit): { toAyah: number; pages: number } {
  const length = surahLength(surah);
  const start = Math.max(1, Math.min(fromAyah, length));
  const count = portionAyahs(surah, unit);
  const toAyah = Math.max(start, Math.min(length, start + count - 1));
  const pages = Math.max(0, pageOf(surah, toAyah) - pageOf(surah, start) + 1);
  return { toAyah, pages };
}

/**
 * The plan's next study days, in order. Rest days are skipped, so the dates jump
 * over them, and a day that finishes a surah moves the next day to the surah
 * after it. Nothing is invented past the end of the Quran: the plan stops at
 * An-Nas 114:6.
 */
export function memoPlanDays(plan: MemoPlan, count: number): MemoPlanDay[] {
  const studyDays = new Set(studyWeekdays(plan.daysPerWeek));
  const out: MemoPlanDay[] = [];
  let date = plan.startDate;
  let surah = Math.max(1, Math.min(114, plan.surah));
  let fromAyah = Math.max(1, plan.fromAyah);
  let guard = 0;
  while (out.length < Math.max(0, count) && guard < 4000) {
    guard += 1;
    if (!studyDays.has(weekdayOf(date))) {
      date = addDays(date, 1);
      continue;
    }
    if (surah > 114 || !surahLength(surah)) break;
    const { toAyah, pages } = takePortion(surah, fromAyah, plan.unit);
    const endsSurah = toAyah >= surahLength(surah);
    out.push({ date, surah, fromAyah, toAyah, pages, endsSurah });
    if (endsSurah) {
      surah += 1;
      fromAyah = 1;
    } else {
      fromAyah = toAyah + 1;
    }
    date = addDays(date, 1);
  }
  return out;
}

/** Days the plan needs to finish one surah, from the ayah he is at. */
export function daysForSurah(surah: number, fromAyah: number, unit: PortionUnit): number {
  const length = surahLength(surah);
  if (!length) return 0;
  const perDay = portionAyahs(surah, unit);
  return Math.max(1, Math.ceil((length - Math.max(1, Math.min(fromAyah, length)) + 1) / perDay));
}

const UNITS: PortionUnit[] = ['quarter', 'half', 'page', 'twoPages', 'hizb'];

/**
 * A stored plan read back from settings. Anything that is not a plan the engine
 * can run becomes null, so a half-written or older value never breaks the screen.
 */
export function sanitizeMemoPlan(value: unknown): MemoPlan | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const unit = UNITS.includes(raw.unit as PortionUnit) ? (raw.unit as PortionUnit) : null;
  const surah = Number(raw.surah);
  const fromAyah = Number(raw.fromAyah);
  const daysPerWeek = Number(raw.daysPerWeek);
  const startDate = typeof raw.startDate === 'string' ? raw.startDate.slice(0, 10) : '';
  if (!unit || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  if (!Number.isFinite(surah) || surah < 1 || surah > 114) return null;
  const length = surahLength(Math.round(surah));
  if (!length) return null;
  return {
    startDate,
    daysPerWeek: Math.max(1, Math.min(7, Math.round(Number.isFinite(daysPerWeek) ? daysPerWeek : 7))),
    unit,
    surah: Math.round(surah),
    fromAyah: Math.max(1, Math.min(length, Math.round(Number.isFinite(fromAyah) ? fromAyah : 1))),
  };
}
