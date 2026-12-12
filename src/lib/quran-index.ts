import rawQuran from '../data/quran.json';

type Surah = { n: number; ayahs: [string, number, number, number][] };
const SURAHS = (rawQuran as unknown as { surahs: Surah[] }).surahs;

export type Position = { surah: number; ayah: number };

/**
 * Where each juz and hizb begins, read from the bundled ayah tuples
 * ([text, page, juz, hizbQuarter]). Nothing is estimated: the first ayah that
 * carries the juz/hizb number is the start.
 */
function buildStarts(pick: (t: [string, number, number, number]) => number, count: number): Position[] {
  const out: Position[] = [];
  for (let target = 1; target <= count; target += 1) {
    let found: Position | null = null;
    for (const surah of SURAHS) {
      for (let i = 0; i < surah.ayahs.length; i += 1) {
        if (pick(surah.ayahs[i]) === target) {
          found = { surah: surah.n, ayah: i + 1 };
          break;
        }
      }
      if (found) break;
    }
    if (found) out.push(found);
  }
  return out;
}

let juzCache: Position[] | null = null;
let hizbCache: Position[] | null = null;

/** 30 juz starts. */
export function juzStarts(): Position[] {
  if (!juzCache) juzCache = buildStarts((t) => t[2], 30);
  return juzCache;
}

/** 60 hizb starts: a hizb opens at its first quarter (1, 3, 5, ... 119). */
export function hizbStarts(): Position[] {
  if (!hizbCache) hizbCache = buildStarts((t) => t[3], 240).filter((_, i) => i % 2 === 0).slice(0, 60);
  return hizbCache;
}
