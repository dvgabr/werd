import test from 'node:test';
import assert from 'node:assert/strict';

import { KAHF_DELAY_MIN, KAHF_HREF, planAllReminders, planKahfReminders } from '../src/lib/reminder-plan';
import { scheduleFor } from '../src/lib/prayer';
import { DEFAULT_SETTINGS } from '../src/store/defaults';

/** Thursday evening: the card is on, and the next Friday reminder is a day away. */
const THURSDAY = new Date(2026, 11, 17, 20, 0, 0);
/** The same Thursday before Fajr, so both prayer days are still ahead. */
const THURSDAY_DAWN = new Date(2026, 11, 17, 4, 0, 0);

test('the Kahf reminder is Friday only, once per Friday', () => {
  const plan = planKahfReminders({ settings: DEFAULT_SETTINGS, lang: 'ar', from: THURSDAY, days: 14 });
  assert.ok(plan.length >= 2, 'two Fridays inside a fortnight');
  for (const item of plan) {
    assert.equal(item.at.getDay(), 5, `planned on a day that is not Friday (${item.at.toString()})`);
    assert.equal(item.kind, 'kahf');
    assert.equal(item.href, KAHF_HREF, 'tapping it opens the surah');
  }
  const dates = new Set(plan.map((i) => `${i.at.getFullYear()}-${i.at.getMonth()}-${i.at.getDate()}`));
  assert.equal(dates.size, plan.length, 'no Friday gets two');
});

test('it lands an hour after that Friday’s own Fajr', () => {
  const [first] = planKahfReminders({ settings: DEFAULT_SETTINGS, lang: 'ar', from: THURSDAY, days: 14 });
  assert.ok(first);
  const fajr = scheduleFor(first.at, DEFAULT_SETTINGS).fajr;
  assert.equal(first.at.getTime() - fajr.getTime(), KAHF_DELAY_MIN * 60000);
});

test('switched off means no Kahf reminder at all', () => {
  const off = { ...DEFAULT_SETTINGS, kahfReminder: false };
  assert.equal(planKahfReminders({ settings: off, lang: 'ar', from: THURSDAY, days: 14 }).length, 0);
  assert.equal(planAllReminders({ settings: off, from: THURSDAY }).filter((p) => p.kind === 'kahf').length, 0);
});

test('a Friday carries the Kahf reminder, an ordinary weekday does not, and salawat come every day', () => {
  const quiet = { ...DEFAULT_SETTINGS, quietStart: '03:00', quietEnd: '04:00' };
  const plan = planAllReminders({ settings: quiet, from: THURSDAY_DAWN });
  const kahf = plan.filter((p) => p.kind === 'kahf');
  assert.equal(kahf.length >= 1, true);
  for (const item of kahf) assert.equal(item.at.getDay(), 5);

  const salawat = plan.filter((p) => p.kind === 'salawat');
  const perDay = new Map<string, number>();
  for (const item of salawat) {
    const key = `${item.at.getMonth()}-${item.at.getDate()}`;
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  assert.deepEqual([...perDay.values()], [5, 5], 'five every day, Friday and Saturday alike');
  for (const item of salawat) assert.notEqual(item.at.getDay(), undefined);
});
