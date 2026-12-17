import test from 'node:test';
import type { KhatmaPlan } from '../src/types';
import assert from 'node:assert/strict';

import { KHATMA_PAGES, khatmaMarkDay, khatmaPagesPerDay, khatmaPortionRecords, khatmaPageRecordFrom, khatmaPortionEnds, khatmaPortionRangeLabel, khatmaPortionVerses, khatmaProgress, khatmaSchedule, khatmaSetPage, khatmaStats, khatmaUndoPage, khatmaUnmarkDay, type KhatmaDay, khatmaCoveredDays, khatmaPageFromInput, khatmaPosition, khatmaReachPage } from '../src/lib/khatma';

const plan = (days: number, startDate = '2026-12-12', completed: number[] = []) => ({
  id: 'khatma-test',
  startDate,
  days,
  createdAt: '2026-12-12T08:00:00.000Z',
  completed,
});

test('a 30-day khatma follows the Quran’s juz, not a page average', () => {
  const schedule = khatmaSchedule(plan(30));
  assert.equal(schedule.length, 30);
  assert.equal(schedule[0].fromPage, 1);
  assert.equal(schedule[0].toPage, 21);
  assert.equal(schedule[schedule.length - 1].toPage, KHATMA_PAGES);
  assert.deepEqual(schedule.map((d) => d.juz), Array.from({ length: 30 }, (_, i) => i + 1));
  assert.equal(schedule.reduce((sum, d) => sum + d.pages, 0), KHATMA_PAGES);
  for (let i = 1; i < schedule.length; i += 1) {
    assert.equal(schedule[i].fromPage, schedule[i - 1].toPage + 1);
  }
  // The parts differ in length, which is the point of following them.
  assert.deepEqual(khatmaPagesPerDay(30), { min: 19, max: 23 });
  assert.deepEqual(schedule.map((d) => d.pages), [21, 20, 20, 20, 20, 19, 21, 20, 20, 19, 21, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 23]);
});

test('a 30-day khatma starts each juz on its real first page', () => {
  const schedule = khatmaSchedule(plan(30));
  assert.deepEqual(
    schedule.map((d) => d.fromPage),
    [1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582],
  );
});

test('the remainder goes to the first days, not the last', () => {
  const schedule = khatmaSchedule(plan(7));
  assert.deepEqual(schedule.map((d) => d.pages), [87, 87, 86, 86, 86, 86, 86]);
  assert.equal(schedule.reduce((sum, d) => sum + d.pages, 0), KHATMA_PAGES);
});

test('any duration other than 30 days is still an even page split', () => {
  for (const days of [29, 31]) {
    const schedule = khatmaSchedule(plan(days));
    assert.equal(schedule.length, days);
    assert.ok(schedule.every((d) => d.juz === undefined));
    const sizes = new Set(schedule.map((d) => d.pages));
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.equal(schedule.reduce((sum, d) => sum + d.pages, 0), KHATMA_PAGES);
  }
});

test('one page a day is the longest plan the book can fill', () => {
  const schedule = khatmaSchedule(plan(700));
  assert.equal(schedule.length, KHATMA_PAGES);
  assert.ok(schedule.every((d) => d.pages === 1));
});

test('each day gets a consecutive date from the start date', () => {
  const schedule = khatmaSchedule(plan(3, '2026-12-30'));
  assert.deepEqual(schedule.map((d) => d.date), ['2026-12-30', '2026-12-31', '2027-01-01']);
});

test('progress counts only completed days', () => {
  const stats = khatmaStats(plan(30, '2026-12-12', [1, 2]), '2026-12-14');
  assert.equal(stats.daysDone, 2);
  assert.equal(stats.pagesDone, 41);
  assert.equal(stats.today?.day, 3);
  assert.equal(stats.todayDone, false);
  assert.equal(stats.state, 'active');
  assert.equal(stats.complete, false);

  const done = khatmaStats(plan(30, '2026-12-12', [1, 2, 3]), '2026-12-14');
  assert.equal(done.todayDone, true);
});

test('upcoming and ended plans are not mistaken for today’s portion', () => {
  assert.equal(khatmaStats(plan(3, '2026-12-20'), '2026-12-12').state, 'upcoming');
  assert.equal(khatmaStats(plan(3, '2026-12-20'), '2026-12-12').today, null);
  assert.equal(khatmaStats(plan(3, '2026-12-01'), '2026-12-12').state, 'ended');
  assert.equal(khatmaStats(plan(3, '2026-12-01'), '2026-12-12').today, null);
});

test('a portion that crosses a surah boundary logs records summing to its pages', () => {
  const day: KhatmaDay = { day: 1, date: '2026-12-12', fromPage: 1, toPage: 20, pages: 20 };
  const records = khatmaPortionRecords(day);
  assert.ok(records.some((r) => r.surah === 1), 'al-Fatiha is in the portion');
  assert.ok(records.some((r) => r.surah === 2), 'al-Baqarah is in the portion');
  assert.equal(records.reduce((sum, r) => sum + r.pages, 0), 20);
  for (const r of records) {
    assert.ok(r.ayahStart >= 1 && r.ayahEnd >= r.ayahStart);
    assert.ok(r.pages > 0);
  }
});

test('every generated portion logs exactly its own pages', () => {
  for (const days of [7, 30, 604]) {
    for (const day of khatmaSchedule(plan(days))) {
      const records = khatmaPortionRecords(day);
      assert.equal(
        records.reduce((sum, r) => sum + r.pages, 0),
        day.pages,
        `days=${days}, day=${day.day}, pages=${day.fromPage}–${day.toPage}`,
      );
    }
  }
});

test('a portion counts its ayat once, across surah boundaries too', () => {
  const day: KhatmaDay = { day: 1, date: '2026-12-12', fromPage: 1, toPage: 20, pages: 20 };
  const records = khatmaPortionRecords(day);
  const expected = records.reduce((sum, r) => sum + (r.ayahEnd - r.ayahStart + 1), 0);
  assert.equal(khatmaPortionVerses(day), expected);
  assert.ok(expected > 0, 'a 20-page portion holds ayat');

  for (const days of [7, 30]) {
    for (const portion of khatmaSchedule(plan(days))) {
      assert.ok(khatmaPortionVerses(portion) > 0, `days=${days}, day=${portion.day}`);
    }
  }
});

test('K7: the page reached drives progress, so reading ahead counts', () => {
  const base = plan(30);
  const before = khatmaProgress(base, '2026-12-12');
  assert.equal(before.position, 0);
  assert.equal(before.remaining, KHATMA_PAGES);
  assert.equal(before.fromPage, 1);

  // Page 60 is past the end of the first juz, so it is surplus for day one.
  const ahead = khatmaProgress({ ...base, page: 60 }, '2026-12-12');
  assert.equal(ahead.position, 60);
  assert.equal(ahead.remaining, KHATMA_PAGES - 60);
  assert.equal(ahead.fromPage, 61);
  assert.ok(ahead.surplus > 0, 'reading past the day is recorded as surplus');
  assert.ok(ahead.targetPerDay <= before.targetPerDay, 'the daily target shrinks');

  const marks = khatmaProgress({ ...base, completed: [1, 2] }, '2026-12-12');
  assert.equal(marks.position, khatmaSchedule(base)[1].toPage);
  assert.equal(marks.daysDone, 2);
});

test('K8: a marked day can be undone and the target follows', () => {
  const base = plan(30);
  const marked = khatmaMarkDay(khatmaMarkDay(base, 1), 2);
  assert.deepEqual(marked.completed, [1, 2]);
  const undone = khatmaUnmarkDay(marked, 2);
  assert.deepEqual(undone.completed, [1]);
  assert.equal(khatmaProgress(undone, '2026-12-12').position, khatmaSchedule(base)[0].toPage);

  // A page he entered is not thrown away by unmarking a day.
  const withPage = { ...marked, page: 200 };
  const afterUndo = khatmaUnmarkDay(withPage, 2);
  assert.equal(khatmaProgress(afterUndo, '2026-12-12').position, 200);

  // Undo is idempotent and never resurrects a day.
  assert.deepEqual(khatmaUnmarkDay(undone, 2).completed, [1]);
});

test('K9: an entered page can be undone, and a smaller page is an explicit correction', () => {
  const base = plan(30);
  const entered = khatmaSetPage(base, 120);
  assert.equal(entered.page, 120);
  // The user correcting a typo is the only way the page moves down; nothing else
  // lowers it on its own.
  assert.equal(khatmaSetPage(entered, 90).page, 90, 'a smaller page is taken as typed');
  assert.equal(khatmaSetPage(entered, 90).previousPage, 120, 'the page it replaced is kept for undo');
  const undone = khatmaUndoPage(entered);
  assert.equal(undone.page, undefined);
  assert.equal(khatmaProgress(undone, '2026-12-12').position, 0);
  assert.equal(khatmaSetPage(base, 9999).page, KHATMA_PAGES, 'clamped to the book');
});

test('K10: older plans without a page keep working from their marks', () => {
  const legacy = plan(30);
  assert.equal(legacy.page, undefined);
  const progress = khatmaProgress(legacy, '2026-12-12');
  assert.equal(progress.position, 0);
  assert.equal(progress.schedule.length, 30);
  assert.equal(progress.state, 'active');
});

test('K11: a page entry records only the pages it crossed', () => {
  // Day 1 covers pages 1-21; entering page 60 must count 22-60, not 1-60.
  const marked = khatmaMarkDay(plan(30), 1);
  assert.equal(khatmaPageRecordFrom(marked, '2026-12-12'), 22);
  const entered = { ...khatmaSetPage(marked, 60), pageRecord: { date: '2026-12-12', from: 22, to: 60 } };
  // A second entry on the same day keeps the same starting page, so nothing is
  // counted twice.
  assert.equal(khatmaPageRecordFrom(entered, '2026-12-12'), 22);
  // The next day starts after everything already counted.
  assert.equal(khatmaPageRecordFrom(entered, '2026-12-13'), 61);
  const pages = khatmaPortionRecords({ fromPage: 22, toPage: 60 }).reduce((sum, r) => sum + r.pages, 0);
  assert.equal(pages, 39);
});

test('K12: undoing an entry keeps the pages that are still read', () => {
  const marked = khatmaMarkDay(plan(30), 1);
  const first = { ...khatmaSetPage(marked, 60), pageRecord: { date: '2026-12-12', from: 22, to: 60 } };
  const second = { ...khatmaSetPage(first, 100), pageRecord: { date: '2026-12-12', from: 22, to: 100 } };
  const undone = khatmaUndoPage(second);
  assert.equal(undone.page, 60);
  // 22-60 stays inside the entry's own range, so it survives the undo.
  const written = { date: '2026-12-12', from: 22, to: 60 };
  assert.ok((undone.page ?? 0) >= written.from);
  assert.equal(khatmaPortionRecords({ fromPage: written.from, toPage: undone.page ?? 0 }).reduce((sum, r) => sum + r.pages, 0), 39);
  // Undoing the first entry drops below the range, so nothing stays counted.
  const cleared = khatmaUndoPage(undone);
  assert.equal(cleared.page, undefined);
  assert.ok((cleared.page ?? 0) < written.from);
});

test('K13: a day portion names the ayat it starts and ends on', () => {
  const first = khatmaPortionEnds(1, 21);
  assert.ok(first);
  assert.equal(first.start.surah, 1);
  assert.equal(first.start.ayah, 1);
  assert.ok(first.end.surah >= 1);
  assert.match(khatmaPortionRangeLabel(1, 21, String), /:/);

  const whole = khatmaPortionEnds(1, 604);
  assert.ok(whole);
  assert.equal(whole.start.surah, 1);
  assert.equal(whole.start.ayah, 1);
  assert.equal(whole.end.surah, 114);
  assert.equal(whole.end.ayah, 6);
  assert.ok(khatmaPortionRangeLabel(1, 604, String).includes('—'));

  // A range the bundle has no ayah on gives nothing rather than a guess.
  assert.equal(khatmaPortionEnds(605, 700), null);
  assert.equal(khatmaPortionRangeLabel(605, 700, String), '');
});

test('K14: a finished khatma reads 100% and no days left', () => {
  const done = { ...plan(1), completed: [1] };
  const progress = khatmaProgress(done, '2026-12-12');
  assert.equal(progress.position, KHATMA_PAGES);
  assert.equal(progress.remaining, 0);
  assert.equal(progress.percent, 100);
  assert.equal(progress.daysDone, 1);
  assert.equal(progress.daysLeft, 0, 'no days are left once the book is finished');
  // Marking the single day records the whole book, page for page.
  assert.equal(
    khatmaPortionRecords({ fromPage: 1, toPage: KHATMA_PAGES }).reduce((sum, r) => sum + r.pages, 0),
    KHATMA_PAGES,
  );
});

test('a page entry finishes every day it reaches, and no more', () => {
  const plan = { startDate: '2026-12-01', days: 30 };
  // 604 pages over 30 days: the first day ends around page 21.
  const firstDay = khatmaCoveredDays(plan, 21);
  assert.deepEqual(firstDay, [1], 'the first day is finished at its last page');
  assert.deepEqual(khatmaCoveredDays(plan, 20), [], 'one page short leaves the day open');
  const upToThree = khatmaCoveredDays(plan, 62);
  assert.deepEqual(upToThree, [1, 2, 3], 'days are listed in order');
  assert.equal(khatmaCoveredDays(plan, 604).length, 30, 'the last page finishes the whole plan');
  assert.deepEqual(khatmaCoveredDays(plan, 0), [], 'a page below the first finishes nothing');
});

test('a typed page is read in Latin or Arabic-Indic digits, and rejected when it is not a page', () => {
  assert.equal(khatmaPageFromInput('100'), 100);
  assert.equal(khatmaPageFromInput('١٠٠'), 100, 'Arabic-Indic digits');
  assert.equal(khatmaPageFromInput('۴۲'), 42, 'Persian digits');
  assert.equal(khatmaPageFromInput(' 42 '), 42, 'spaces are ignored');
  assert.equal(khatmaPageFromInput(''), null);
  assert.equal(khatmaPageFromInput('0'), null, 'page 0 does not exist');
  assert.equal(khatmaPageFromInput('605'), null, 'past the last page');
  assert.equal(khatmaPageFromInput('abc'), null);
});

test('the page reached is read back from the stored plan, not held on the screen', () => {
  const plan = {
    id: 'k',
    startDate: '2026-12-01',
    days: 30,
    completed: [] as number[],
    page: 200,
  } as unknown as KhatmaPlan;
  // Round trip through storage: the screen only ever sees what was saved.
  const stored = JSON.parse(JSON.stringify(plan)) as KhatmaPlan;
  assert.equal(khatmaPosition(stored), 200, 'the entered page survives a reload');
  assert.equal(khatmaProgress(stored, '2026-12-05').position, 200);
  // Marks can carry the position further than the page ever did.
  const marked = { ...stored, page: 0, completed: [1, 2, 3] } as unknown as KhatmaPlan;
  assert.equal(khatmaPosition(marked), khatmaSchedule(marked)[2].toPage, 'marks count as reached pages');
});

test('the page can be corrected downwards, and the days it no longer reaches go back to unread', () => {
  const plan = { id: 'k', startDate: '2026-12-01', days: 30, completed: [] as number[], page: 0 } as unknown as KhatmaPlan;

  const up = khatmaReachPage(plan, 200);
  assert.equal(up.page, 200);
  assert.deepEqual(up.completed, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'ten days finished by page 200');

  const down = khatmaReachPage(up, 100);
  assert.equal(down.page, 100, 'a lower page is accepted, not ignored');
  assert.deepEqual(down.completed, [1, 2, 3, 4], 'only the days page 100 finishes stay read');
  assert.equal(khatmaProgress(down, '2026-12-01').position, 100);

  const back = khatmaReachPage(down, 200);
  assert.equal(back.page, 200, 'and up again');
  assert.equal(back.completed.length, 10);
});

test('setting the same page twice changes nothing', () => {
  const plan = { id: 'k', startDate: '2026-12-01', days: 30, completed: [] as number[], page: 50 } as unknown as KhatmaPlan;
  assert.equal(khatmaSetPage(plan, 50), plan);
});
