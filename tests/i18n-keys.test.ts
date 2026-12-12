import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Guards against a raw key like `track.percent` reaching a screen: every literal
 * key passed to `t('...')` anywhere in the app must exist in both dictionaries.
 */

const ROOT = join(import.meta.dirname, '..');

function dictKeys(source: string, marker: string): Set<string> {
  const start = source.indexOf(marker);
  const body = source.slice(start, source.indexOf('\n};', start));
  const keys = new Set<string>();
  for (const match of body.matchAll(/^\s*'([^']+)':/gm)) keys.add(match[1]);
  return keys;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === '.expo' || name === '.git') continue;
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !/i18n\/index\.ts$/.test(full)) out.push(full);
  }
  return out;
}

test('every literal translation key used in the app exists in Arabic and English', () => {
  const source = readFileSync(join(ROOT, 'src/i18n/index.ts'), 'utf8');
  const ar = dictKeys(source, 'const ar: Dict = {');
  const en = dictKeys(source, 'const en: Dict = {');
  const missing: string[] = [];

  for (const file of [...walk(join(ROOT, 'app')), ...walk(join(ROOT, 'src'))]) {
    const code = readFileSync(file, 'utf8');
    for (const match of code.matchAll(/\bt\(\s*'([a-zA-Z][\w.]*)'/g)) {
      const key = match[1];
      if (!ar.has(key) || !en.has(key)) missing.push(`${key} (${file.replace(ROOT + '/', '')})`);
    }
  }
  assert.deepEqual([...new Set(missing)], [], 'no raw translation key may reach a screen');
});

test('key families built dynamically in the UI are complete', () => {
  const source = readFileSync(join(ROOT, 'src/i18n/index.ts'), 'utf8');
  const ar = dictKeys(source, 'const ar: Dict = {');
  const families: Record<string, string[]> = {
    track: ['boolean', 'counter', 'duration', 'quantity', 'checklist', 'percent'],
    verify: ['muakkadah', 'sunnah', 'mustahabb', 'personal'],
    sched: ['daily', 'weekdays', 'monthDays', 'weeklyTarget', 'monthlyTarget', 'once'],
    period: ['day', 'week', 'month'],
    cat: ['prayer', 'sunnah', 'adhkar', 'quran', 'hadith', 'tafsir', 'dhikr', 'fasting', 'habit', 'learning'],
  };
  const missing: string[] = [];
  for (const [prefix, values] of Object.entries(families)) {
    for (const value of values) {
      const key = `${prefix}.${value}`;
      if (!ar.has(key)) missing.push(key);
    }
  }
  assert.deepEqual(missing, [], 'every dynamically built key exists');
});

test('both dictionaries carry the same keys', () => {
  const source = readFileSync(join(ROOT, 'src/i18n/index.ts'), 'utf8');
  const ar = dictKeys(source, 'const ar: Dict = {');
  const en = dictKeys(source, 'const en: Dict = {');
  const onlyAr = [...ar].filter((k) => !en.has(k));
  const onlyEn = [...en].filter((k) => !ar.has(k));
  assert.deepEqual(onlyAr, [], 'keys only in Arabic');
  assert.deepEqual(onlyEn, [], 'keys only in English');
});
