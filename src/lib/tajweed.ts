import rawTajweed from '../data/quran-tajweed.json';

/**
 * Tajweed colouring for the mushaf.
 *
 * The bundled data was produced by aligning the Uthmani tajweed markup from
 * quran.com with the exact words of `quran.json`, so every coloured range points
 * at characters the reader can actually see on the page. Each entry holds one
 * class code per UTF-16 character of the word, which keeps the file small and
 * lets the renderer split a word into coloured runs without guessing again.
 */
export type TajweedRule = 'madd' | 'ghunnah' | 'qalqalah' | 'ikhfa' | 'idgham' | 'iqlab' | 'silent';

export type TajweedRun = { text: string; rule: TajweedRule | null };

/** Colour choices that stay legible on the mushaf paper. */
export const TAJWEED_COLORS: Record<TajweedRule, string> = {
  madd: '#C0392B',
  ghunnah: '#1E8449',
  qalqalah: '#7D3C98',
  ikhfa: '#C77C12',
  idgham: '#2471A3',
  iqlab: '#0E7C72',
  silent: '#9A8C7A',
};

export const TAJWEED_LEGEND: { rule: TajweedRule; labelKey: string }[] = [
  { rule: 'madd', labelKey: 'tajweed.madd' },
  { rule: 'ghunnah', labelKey: 'tajweed.ghunnah' },
  { rule: 'qalqalah', labelKey: 'tajweed.qalqalah' },
  { rule: 'ikhfa', labelKey: 'tajweed.ikhfa' },
  { rule: 'idgham', labelKey: 'tajweed.idgham' },
  { rule: 'iqlab', labelKey: 'tajweed.iqlab' },
  { rule: 'silent', labelKey: 'tajweed.silent' },
];

const CODE_TO_RULE: Record<string, TajweedRule> = {
  m: 'madd',
  g: 'ghunnah',
  q: 'qalqalah',
  k: 'ikhfa',
  d: 'idgham',
  b: 'iqlab',
  s: 'silent',
};

type TajweedData = Record<string, string[]>;

const DATA = rawTajweed as TajweedData;

/** The class codes for one word, or an empty string when no data exists. */
export function wordTajweedClasses(surah: number, ayah: number, word: number): string {
  const words = DATA[`${surah}:${ayah}`];
  const code = words?.[word - 1];
  if (!code || code === '!') return '';
  return code;
}

export function hasTajweedData(surah: number, ayah: number): boolean {
  return DATA[`${surah}:${ayah}`] !== undefined;
}

/** Split a word into colour runs, falling back to a local reader when data is missing. */
export function tajweedRuns(text: string, classes?: string): TajweedRun[] {
  const codes =
    classes && classes.length === text.length && !classes.includes('!')
      ? classes
      : heuristicClasses(text);
  const runs: TajweedRun[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const rule = CODE_TO_RULE[codes[i]] ?? null;
    const previous = runs[runs.length - 1];
    if (previous && previous.rule === rule) previous.text += text[i];
    else runs.push({ text: text[i], rule });
  }
  return runs;
}

/* ------------------------------- local reader ------------------------------ */

/**
 * A conservative fallback for a word outside the bundled data. It only marks
 * rules that are visible inside one word (a shadda, a madd letter, a qalqalah),
 * so a missing entry can never paint the page incorrectly.
 */
const SHADDA = 0x0651;
const SUKOON = 0x0652;
const FATHA = 0x064e;
const DAMMA = 0x064f;
const KASRA = 0x0650;
const TANWEEN = new Set([0x064b, 0x064c, 0x064d]);
const MADDAH = 0x0653;
const SUPERSCRIPT_ALEF = 0x0670;
const SILENT_MARKS = new Set([0x06df, 0x06e0]);
const QALQALAH = new Set(['ق', 'ط', 'ب', 'ج', 'د']);
const GHUNNAH = new Set(['ن', 'م']);

function isMark(code: number): boolean {
  return (
    (code >= 0x0610 && code <= 0x061a) ||
    (code >= 0x064b && code <= 0x065f) ||
    code === 0x0670 ||
    (code >= 0x06d6 && code <= 0x06dc) ||
    (code >= 0x06df && code <= 0x06e4) ||
    (code >= 0x06e7 && code <= 0x06e8) ||
    (code >= 0x06ea && code <= 0x06ed) ||
    code === 0x06e5 ||
    code === 0x06e6 ||
    code === 0x0640
  );
}

type Unit = { base: string; indices: number[]; marks: number[] };

function unitsOf(text: string): Unit[] {
  const units: Unit[] = [];
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i += 1) {
    const code = chars[i].charCodeAt(0);
    if (code === 0x0640 || isMark(code)) {
      const unit = units[units.length - 1];
      if (unit) {
        unit.indices.push(i);
        unit.marks.push(code);
      }
      continue;
    }
    units.push({ base: chars[i], indices: [i], marks: [] });
  }
  return units;
}

function heuristicClasses(text: string): string {
  const classes = new Array(text.length).fill('0');
  const units = unitsOf(text);
  const paint = (unit: Unit, rule: string) => {
    unit.indices.forEach((i) => {
      classes[i] = rule;
    });
  };

  units.forEach((unit, index) => {
    const previous = units[index - 1];
    const has = (code: number) => unit.marks.includes(code);
    const silentMark = unit.marks.some((code) => SILENT_MARKS.has(code));
    const shamsiLam =
      index === 1 &&
      units[0]?.base === 'ٱ' &&
      unit.base === 'ل' &&
      !!units[2] &&
      units[2].marks.includes(SHADDA);

    if (unit.base === 'ٱ' || silentMark || shamsiLam) paint(unit, 's');

    if (QALQALAH.has(unit.base) && has(SUKOON)) paint(unit, 'q');

    if ((GHUNNAH.has(unit.base) && has(SHADDA)) || unit.marks.includes(MADDAH)) {
      paint(unit, GHUNNAH.has(unit.base) && has(SHADDA) ? 'g' : 'm');
    }

    if (unit.base === 'ا' || unit.base === 'ى') {
      if (!previous || previous.marks.includes(FATHA) || previous.marks.some((code) => TANWEEN.has(code))) paint(unit, 'm');
    }
    if (unit.base === 'و' && previous?.marks.includes(DAMMA) && unit.marks.length === 0) paint(unit, 'm');
    if (unit.base === 'ي' && previous?.marks.includes(KASRA) && unit.marks.length === 0) paint(unit, 'm');
    if (unit.marks.includes(SUPERSCRIPT_ALEF)) paint(unit, 'm');
  });

  return classes.join('');
}
