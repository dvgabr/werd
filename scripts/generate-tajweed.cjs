/*
 * Regenerates src/data/quran-tajweed.json.
 *
 * The mushaf colours come from the Uthmani tajweed markup published by
 * quran.com. That markup is character based, so it is aligned onto the exact
 * words of src/data/quran.json; the app then only has to split a word into
 * runs, never guess a rule at runtime.
 *
 * Usage:
 *   node scripts/generate-tajweed.cjs                 # fetch the API
 *   node scripts/generate-tajweed.cjs --input all.json
 *
 * The script refuses to write a file when any ayah cannot be aligned, so a
 * silent regression is impossible: fix the alignment first, then rerun.
 */
const fs = require('fs');
const path = require('path');

const API = 'https://api.quran.com/api/v4/quran/verses/uthmani_tajweed';
const OUTPUT = path.join(__dirname, '..', 'src', 'data', 'quran-tajweed.json');
const QURAN = path.join(__dirname, '..', 'src', 'data', 'quran.json');

/** Markup class -> compact code understood by src/lib/tajweed.ts. */
const CLASS_MAP = {
  ham_wasl: 's',
  laam_shamsiyah: 's',
  slnt: 's',
  madda_normal: 'm',
  madda_permissible: 'm',
  madda_obligatory: 'm',
  madda_necessary: 'm',
  ghunnah: 'g',
  qalaqah: 'q',
  ikhafa: 'k',
  ikhafa_shafawi: 'k',
  idgham_wo_ghunnah: 'd',
  idgham_ghunnah: 'd',
  idgham_shafawi: 'd',
  idgham_mutajanisayn: 'd',
  idgham_mutaqaribayn: 'd',
  iqlab: 'b',
};

const isMark = (cp) =>
  (cp >= 0x0610 && cp <= 0x061a) ||
  (cp >= 0x064b && cp <= 0x065f) ||
  cp === 0x0670 ||
  (cp >= 0x0672 && cp <= 0x0675) ||
  (cp >= 0x06d6 && cp <= 0x06dc) ||
  (cp >= 0x06df && cp <= 0x06e4) ||
  (cp >= 0x06e7 && cp <= 0x06e8) ||
  (cp >= 0x06ea && cp <= 0x06ed) ||
  cp === 0x06e5 ||
  cp === 0x06e6 ||
  cp === 0x0640;

const isMarkerWord = (word) =>
  /^[\u06D6-\u06DC\u06DE\u06E9\u06DD]+$/.test(word) || word === '۞' || word === '۩';

function parseTagged(tagged) {
  const chars = [];
  let cls = '0';
  let i = 0;
  while (i < tagged.length) {
    if (tagged.startsWith('<span class=end>', i)) {
      i = tagged.indexOf('</span>', i) + '</span>'.length;
      continue;
    }
    if (tagged.startsWith('<tajweed class=', i)) {
      const close = tagged.indexOf('>', i);
      cls = CLASS_MAP[tagged.slice(i + 15, close).trim()] || '0';
      i = close + 1;
      continue;
    }
    if (tagged.startsWith('</tajweed>', i)) {
      cls = '0';
      i += '</tajweed>'.length;
      continue;
    }
    chars.push({ ch: tagged[i], cls });
    i += 1;
  }
  return chars;
}

function splitWords(chars) {
  const words = [];
  let current = [];
  for (const char of chars) {
    if (/\s/.test(char.ch)) {
      if (current.length) words.push(current);
      current = [];
    } else {
      current.push(char);
    }
  }
  if (current.length) words.push(current);
  return words;
}

function normalizeBase(ch) {
  const cp = ch.codePointAt(0);
  if (cp === 0x0622 || cp === 0x0623 || cp === 0x0625 || cp === 0x0671 || cp === 0x0621) return 'ا';
  if (cp === 0x0624) return 'و';
  if (cp === 0x0626 || cp === 0x0649) return 'ي';
  if (cp === 0x0629) return 'ه';
  return ch;
}

function unitsOf(chars) {
  const units = [];
  let current = null;
  for (const char of chars) {
    const cp = char.ch.codePointAt(0);
    if (isMark(cp)) {
      if (current) current.chars.push(char);
      else {
        current = { base: '', chars: [char] };
        units.push(current);
      }
      continue;
    }
    current = { base: normalizeBase(char.ch), chars: [char] };
    units.push(current);
  }
  return units;
}

function longestCommonSubsequence(a, b) {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const pairs = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i += 1;
    else j += 1;
  }
  return pairs;
}

function classesForWord(apiChars, ourText) {
  const apiUnits = unitsOf(apiChars);
  const ourUnits = unitsOf([...ourText].map((ch) => ({ ch, cls: '0' })));
  const apiBases = apiUnits.map((u) => u.base).filter(Boolean);
  const ourBases = ourUnits.map((u) => u.base).filter(Boolean);
  const pairs = longestCommonSubsequence(apiBases, ourBases);

  const apiBaseToUnit = new Map();
  let apiIndex = 0;
  apiUnits.forEach((unit, index) => {
    if (unit.base) apiBaseToUnit.set(apiIndex++, index);
  });
  const ourBaseToUnit = new Map();
  let ourIndex = 0;
  ourUnits.forEach((unit, index) => {
    if (unit.base) ourBaseToUnit.set(ourIndex++, index);
  });

  for (const [ai, oi] of pairs) {
    const apiUnit = apiUnits[apiBaseToUnit.get(ai)];
    const ourUnit = ourUnits[ourBaseToUnit.get(oi)];
    const baseCls = apiUnit.chars[0].cls || '0';
    ourUnit.chars[0].cls = baseCls;
    const ourMarks = ourUnit.chars.slice(1);
    if (!ourMarks.length) continue;
    const apiMarks = apiUnit.chars.slice(1);
    const used = new Set();
    // Match by code point first: a coloured fatha must not repaint a shadda.
    ourMarks.forEach((mark) => {
      const hit = apiMarks.findIndex((m, idx) => !used.has(idx) && m.ch === mark.ch && m.cls !== '0');
      if (hit >= 0) {
        mark.cls = apiMarks[hit].cls;
        used.add(hit);
      }
    });
    const remaining = apiMarks.filter((m, idx) => !used.has(idx) && m.cls !== '0');
    const fallback = remaining.length ? remaining[remaining.length - 1].cls : baseCls;
    ourMarks.forEach((mark) => {
      if (mark.cls === '0') mark.cls = fallback;
    });
  }

  const ratio = ourBases.length ? pairs.length / ourBases.length : 1;
  if (ratio < 0.5) return null;
  return ourUnits.flatMap((unit) => unit.chars.map((c) => c.cls)).join('');
}

function alignWords(apiWords, ourWords) {
  if (apiWords.length === ourWords.length) return apiWords;
  // The two editions occasionally disagree about a word boundary (e.g. 8:6).
  const merged = [];
  let j = 0;
  for (const ourWord of ourWords) {
    let taken = null;
    for (let k = 1; k <= 3 && j + k <= apiWords.length; k += 1) {
      const candidate = apiWords.slice(j, j + k).map((w) => w.map((c) => c.ch).join('')).join('');
      const bare = (text) =>
        [...text]
          .filter((ch) => !isMark(ch.codePointAt(0)))
          .map(normalizeBase)
          .join('');
      if (bare(candidate) === bare(ourWord)) {
        taken = apiWords.slice(j, j + k);
        j += k;
        break;
      }
    }
    if (taken) merged.push(taken.flat());
    else {
      merged.push(apiWords[j] || []);
      j += 1;
    }
  }
  return merged.length === ourWords.length ? merged : null;
}

async function loadVerses() {
  const inputIndex = process.argv.indexOf('--input');
  if (inputIndex >= 0) {
    const file = process.argv[inputIndex + 1];
    return JSON.parse(fs.readFileSync(file, 'utf8')).verses;
  }
  const response = await fetch(API);
  if (!response.ok) throw new Error(`quran.com returned ${response.status}`);
  return (await response.json()).verses;
}

async function main() {
  const verses = await loadVerses();
  const quran = JSON.parse(fs.readFileSync(QURAN, 'utf8'));
  const out = {};
  let words = 0;
  const failures = [];

  for (const verse of verses) {
    const [surahNo, ayahNo] = verse.verse_key.split(':').map(Number);
    const all = splitWords(parseTagged(verse.text_uthmani_tajweed));
    const oursAll = quran.surahs[surahNo - 1].ayahs[ayahNo - 1][0].split(/\s+/).filter(Boolean);
    const apiWords = all.filter((w) => !isMarkerWord(w.map((c) => c.ch).join('')));
    const ourIndices = oursAll.map((w, i) => (isMarkerWord(w) ? -1 : i)).filter((i) => i >= 0);
    const ourWords = ourIndices.map((i) => oursAll[i]);

    const aligned = alignWords(apiWords, ourWords);
    // Standalone pause marks and the rub-el-hizb glyph carry no tajweed class.
    const codes = oursAll.map(() => '');
    if (!aligned) {
      failures.push(`${verse.verse_key}: ${ourWords.length} words vs ${apiWords.length}`);
    } else {
      ourWords.forEach((word, k) => {
        const cls = classesForWord(aligned[k], word);
        if (cls === null) failures.push(`${verse.verse_key}: word ${k + 1} could not be aligned`);
        else codes[ourIndices[k]] = cls;
        words += 1;
      });
    }
    out[verse.verse_key] = codes;
  }

  if (failures.length) {
    console.error(failures.slice(0, 20).join('\n'));
    throw new Error(`${failures.length} words could not be aligned; nothing was written`);
  }
  fs.writeFileSync(OUTPUT, JSON.stringify(out));
  console.log(`wrote ${path.relative(process.cwd(), OUTPUT)} (${words} words)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
