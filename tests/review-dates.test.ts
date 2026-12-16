import test from 'node:test';
import assert from 'node:assert/strict';

import { dayKeyOf, dayWithName, instantDayLabel } from '../src/lib/format';

/** The day key the device's own calendar gives this instant. */
const localKey = (iso: string): string => {
  const d = new Date(iso);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
};

test('D1: a stored instant is read in the device timezone, not in UTC', () => {
  const iso = '2026-12-15T22:30:00Z';
  // Near midnight the UTC date and the local date are different days; the plan
  // has to follow the calendar the reader is living in.
  assert.equal(dayKeyOf(iso), localKey(iso));
  assert.match(dayKeyOf(iso), /^\d{4}-\d{2}-\d{2}$/);
  // A missing or broken value never becomes "NaN-NaN-NaN" on screen.
  assert.equal(dayKeyOf(null), '');
  assert.equal(dayKeyOf(''), '');
  assert.equal(dayKeyOf('not a date'), 'not a date');
});

test('D2: a review date reads as a weekday and a date, with no clock time', () => {
  const label = instantDayLabel('2026-12-16T03:45:04.129Z', 'ar');
  assert.ok(label.length > 0);
  assert.equal(label.includes('T'), false, 'no ISO separator');
  assert.equal(label.includes(':'), false, 'no clock time');
  assert.match(label, /\d/, 'carries the day number');
  assert.equal(label.includes('ديسمبر'), true, 'names the month in Arabic');
  // The weekday comes first: "الأربعاء ١٦ ديسمبر".
  assert.ok(label.split(' ').length >= 3, label);
});

test('D3: the weekday matches the date it is shown with', () => {
  // 16 December 2026 is a Wednesday.
  assert.equal(dayWithName('2026-12-16', 'ar').includes('الأربعاء'), true);
  assert.equal(dayWithName('2026-12-16', 'en').includes('Wednesday'), true);
  assert.equal(dayWithName('', 'ar'), '');
});
