import test from 'node:test';
import assert from 'node:assert/strict';

import { renderDataReport, summarizeData, tableLabel } from '../src/lib/data-export';

/**
 * The "what do you hold about me" summary (Stage 6 §3/§6). It counts the user's
 * own rows and reports a date span; it never includes the bundled content.
 */

const tables = {
  daily_records: [{ id: 'a', date: '2026-12-01' }, { id: 'b', date: '2026-12-05' }],
  prayer_records: [{ id: 'p', date: '2026-11-30' }],
  reading_sessions: [{ id: 's', started_at: '2026-12-04T06:00:00.000Z' }],
  settings: [{ key: 'lang', value: '"ar"' }],
  quran_records: [],
};

test('E1: the summary counts every table that has rows and skips the empty ones', () => {
  const s = summarizeData(tables, 'ar');
  assert.equal(s.total, 5);
  assert.deepEqual(s.lines.map((l) => l.table), ['settings', 'daily_records', 'prayer_records', 'reading_sessions']);
  assert.ok(!s.lines.some((l) => l.table === 'quran_records'), 'an empty table is not listed');
});

test('E2: the date span covers days and session timestamps', () => {
  const s = summarizeData(tables, 'ar');
  assert.equal(s.firstDate, '2026-11-30');
  assert.equal(s.lastDate, '2026-12-05');
});

test('E3: an empty app produces an honest empty summary, not a fake date', () => {
  const s = summarizeData({}, 'ar');
  assert.equal(s.total, 0);
  assert.equal(s.firstDate, null);
  assert.match(renderDataReport(s, 'ar'), /مفيش تواريخ مسجلة/);
});

test('E4: the report is readable and labelled in both languages', () => {
  const s = summarizeData(tables, 'en');
  const text = renderDataReport(s, 'en');
  assert.match(text, /Your Ward data/);
  assert.match(text, /Daily activity records: 2/);
  assert.match(text, /Total: 5/);
  assert.equal(tableLabel('daily_records', 'ar'), 'سجلات الأنشطة اليومية');
});
