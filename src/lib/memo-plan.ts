import rawQuran from '../data/quran.json';

type AyahRow = [string, number, number, number];
type SurahRow = { n: number; name: string; ayahs: AyahRow[] };
const SURAHS = (rawQuran as unknown as { surahs: SurahRow[] }).surahs;

/** The portion a memorisation day covers, in mushaf terms. */
export type PortionUnit = 'quarter' | 'half' | 'page' | 'twoPages' | 'hizb';

/**
 * Every portion is a share of a single mushaf page: a quarter of a page is 0.25,
 * a half is 0.5, and a hizb is the 10 pages it is made of. The page is the unit
 * the reader sees, so these are page fractions, not hizb fractions. Fractions
 * are kept here and turned into ayat per surah when a day is built, because a
 * page holds a different number of ayat in each surah.
 */
export const PORTION_PAGES: Record<PortionUnit, number> = {
  quarter: 0.25,
  half: 0.5,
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
  /** Portion by page share (the default) or by a fixed number of ayat a day. */
  mode?: 'portion' | 'ayahs';
  /** Ayat a day when `mode` is `ayahs`. */
  ayahsPerDay?: number;
};

/** Ayat a day for this plan, whichever way he chose to set the portion. */
export function perDayAyahs(surah: number, plan: Pick<MemoPlan, 'unit' | 'mode' | 'ayahsPerDay'>): number {
  if (plan.mode === 'ayahs') {
    const wanted = Number(plan.ayahsPerDay);
    return Math.max(1, Math.min(surahLength(surah) || 1, Math.round(Number.isFinite(wanted) ? wanted : 1)));
  }
  return portionAyahs(surah, plan.unit);
}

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

/**
 * How many ayat a portion of this unit comes to in this surah. It stays a
 * fraction on purpose: a quarter of a page is often 1.5 ayat, and rounding it up
 * to 2 would halve the plan. The day builder carries the fraction from one day
 * to the next, and `daysForSurah` divides by it.
 */
export function portionAyahs(surah: number, unit: PortionUnit): number {
  const perPage = ayahsPerPage(surah);
  return Math.max(0.01, PORTION_PAGES[unit] * perPage);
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

/**
 * One day's portion, never crossing into the next surah. `consumed` is how many
 * ayat the plan has already taken from this surah, kept as a fraction so a
 * quarter-page plan alternates two and three ayat instead of rounding every day
 * up and finishing the surah early.
 */
function takePortion(
  surah: number,
  consumed: number,
  perDay: number,
): { fromAyah: number; toAyah: number; pages: number; nextConsumed: number } {
  const length = surahLength(surah);
  const start = Math.max(0, Math.min(consumed, length));
  const fromAyah = Math.min(length, Math.floor(start) + 1);
  const nextConsumed = start + Math.max(1, perDay);
  const toAyah = Math.max(fromAyah, Math.min(length, Math.floor(nextConsumed)));
  const pages = Math.max(0, pageOf(surah, toAyah) - pageOf(surah, fromAyah) + 1);
  return { fromAyah, toAyah, pages, nextConsumed };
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
  // Ayat already taken from the current surah, as a fraction of a day's portion.
  let consumed = Math.max(0, plan.fromAyah - 1);
  let guard = 0;
  while (out.length < Math.max(0, count) && guard < 4000) {
    guard += 1;
    if (!studyDays.has(weekdayOf(date))) {
      date = addDays(date, 1);
      continue;
    }
    if (surah > 114 || !surahLength(surah)) break;
    const { fromAyah, toAyah, pages, nextConsumed } = takePortion(surah, consumed, perDayAyahs(surah, plan));
    const endsSurah = toAyah >= surahLength(surah);
    out.push({ date, surah, fromAyah, toAyah, pages, endsSurah });
    if (endsSurah) {
      surah += 1;
      consumed = 0;
    } else {
      consumed = nextConsumed;
    }
    date = addDays(date, 1);
  }
  return out;
}

/**
 * Days the plan needs to finish one surah, from the ayah he is at. It divides the
 * remaining ayat by the day's portion, so it answers in page terms: a two-page
 * surah at a quarter page a day is eight days, not two.
 */
export function daysForSurah(
  surah: number,
  fromAyah: number,
  unit: PortionUnit,
  ayahsPerDay?: number,
): number {
  const length = surahLength(surah);
  if (!length) return 0;
  const perDay = ayahsPerDay == null
    ? portionAyahs(surah, unit)
    : perDayAyahs(surah, { unit, mode: 'ayahs', ayahsPerDay });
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
  const mode = raw.mode === 'ayahs' ? 'ayahs' : 'portion';
  const wantedPerDay = Number(raw.ayahsPerDay);
  return {
    startDate,
    daysPerWeek: Math.max(1, Math.min(7, Math.round(Number.isFinite(daysPerWeek) ? daysPerWeek : 7))),
    unit,
    surah: Math.round(surah),
    fromAyah: Math.max(1, Math.min(length, Math.round(Number.isFinite(fromAyah) ? fromAyah : 1))),
    mode,
    ayahsPerDay: mode === 'ayahs'
      ? Math.max(1, Math.min(length, Math.round(Number.isFinite(wantedPerDay) ? wantedPerDay : 1)))
      : undefined,
  };
}
