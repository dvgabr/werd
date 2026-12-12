import test from 'node:test';
import assert from 'node:assert/strict';

import {
  activityDue,
  completedCount,
  currentStreak,
  dayPercent,
  longestStreak,
  optionalPercent,
  prayersDue,
  prayerStats,
  type DayItem,
} from '../src/lib/report';
import { fastingKind, isVoluntaryFastingDay } from '../src/lib/fasting';
import { currentPrayer, currentPrayerEnd, nextPrayer, scheduleFor, type PrayerConfig } from '../src/lib/prayer';
import { addDays, dayKey, diffDays, latinDigits, percentLabel, pct } from '../src/lib/format';
import { pageLayout, SURAHS } from '../src/lib/mushaf';
import rawPages from '../src/data/quran-pages.json';
import { MIGRATIONS } from '../src/db/schema';
import { canResume, completeSession, pageSpan, resumeSession } from '../src/lib/reading-session';
import { hadithProvider, quranProvider, tafsirProvider } from '../src/content';
import { memoOverview, memorizedAyahs, needsRevision, surahMemo } from '../src/lib/memorization';
import type { HadithRead, Memorization, MemorizationReview, QuranRecord, TafsirRead } from '../src/types';
import {
  consistencyPercent,
  hadithAnalytics,
  memorizationAnalytics,
  quranAnalytics,
  streakFrom,
  tafsirAnalytics,
  windowKeys,
} from '../src/lib/reading-analytics';

const memo = (patch: Partial<Memorization> & { id: string }): Memorization => ({
  surah: 1,
  ayahStart: 1,
  ayahEnd: 1,
  kind: 'new',
  quality: null,
  lastReview: null,
  nextReview: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  ...patch,
});
import type { Activity, PrayerRecord , DailyRecord, Settings } from '../src/types';

// ------------------------------------------------- history outlives settings

import { buildDayItems } from '../src/lib/report';
import { DEFAULT_SETTINGS } from '../src/store/defaults';

const CAIRO: PrayerConfig = { lat: 30.0444, lon: 31.2357, method: 'egyptian', madhab: 'shafi', highLat: 'none' };

function item(partial: Partial<DayItem> & { category: DayItem['category']; done: number; target: number }): DayItem {
  return {
    key: partial.key ?? partial.category,
    category: partial.category,
    titleAr: partial.titleAr ?? 'نشاط',
    titleEn: partial.titleEn ?? 'activity',
    done: partial.done,
    target: partial.target,
    percent: partial.target ? Math.round((partial.done / partial.target) * 100) : 0,
    kind: partial.kind ?? 'activity',
    activityId: partial.activityId,
  };
}

function activity(partial: Partial<Activity>): Activity {
  return {
    id: 'a1',
    key: null,
    category: 'habit',
    titleAr: 'عادة',
    titleEn: 'habit',
    descAr: null,
    descEn: null,
    tracking: 'boolean',
    target: 1,
    unitAr: null,
    unitEn: null,
    frequency: 'daily',
    days: null,
    icon: null,
    sortOrder: 0,
    enabled: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

// ---------------------------------------------------------------- day percent

test('dayPercent counts only obligatory prayers when prayers are present', () => {
  const items = [
    item({ category: 'prayer', done: 5, target: 5 }),
    item({ category: 'sunnah', done: 0, target: 12 }),
    item({ category: 'adhkar', done: 0, target: 18 }),
  ];
  assert.equal(dayPercent(items), 100, 'optional worship must never dilute the obligatory figure');
});

test('dayPercent averages the five prayers when they are the only prayers', () => {
  const items = [
    item({ category: 'prayer', done: 1, target: 1 }),
    item({ category: 'prayer', done: 1, target: 1 }),
    item({ category: 'prayer', done: 0, target: 1 }),
    item({ category: 'prayer', done: 0, target: 1 }),
    item({ category: 'prayer', done: 0, target: 1 }),
  ];
  assert.equal(dayPercent(items), 40);
});

test('dayPercent falls back to all activities when no prayer row exists', () => {
  const items = [
    item({ category: 'adhkar', done: 1, target: 2 }),
    item({ category: 'habit', done: 1, target: 1 }),
  ];
  assert.equal(dayPercent(items), 75);
});

test('dayPercent caps over-completion at the target and is 0 for an empty day', () => {
  assert.equal(dayPercent([]), 0);
  const items = [
    item({ category: 'prayer', done: 9, target: 5 }),
    item({ category: 'prayer', done: 5, target: 5 }),
  ];
  assert.equal(dayPercent(items), 100, 'extra dhikr or units must not push a day above 100%');
});

test('optionalPercent ignores prayers entirely', () => {
  const items = [
    item({ category: 'prayer', done: 0, target: 5 }),
    item({ category: 'quran', done: 5, target: 5 }),
    item({ category: 'dhikr', done: 50, target: 100 }),
  ];
  assert.equal(optionalPercent(items), 75);
  assert.equal(optionalPercent([item({ category: 'prayer', done: 0, target: 5 })]), 0);
});

test('completedCount counts finished activities out of all scheduled ones', () => {
  const items = [
    item({ category: 'prayer', done: 1, target: 1 }),
    item({ category: 'prayer', done: 0, target: 1 }),
    item({ category: 'adhkar', done: 18, target: 18 }),
  ];
  assert.deepEqual(completedCount(items), { completed: 2, total: 3 });
});

// -------------------------------------------------------------------- streaks

test('currentStreak counts back from today and tolerates a day still in progress', () => {
  const percents: Record<string, number> = {
    '2026-12-11': 10,
    '2026-12-10': 80,
    '2026-12-09': 90,
    '2026-12-08': 20,
  };
  assert.equal(currentStreak(percents, '2026-12-11'), 2, 'today below the threshold must not break the streak');
  assert.equal(currentStreak({ ...percents, '2026-12-11': 80 }, '2026-12-11'), 3);
});

test('currentStreak respects a custom threshold and stops at a gap', () => {
  const percents: Record<string, number> = { '2026-12-11': 100, '2026-12-09': 100, '2026-12-08': 100 };
  assert.equal(currentStreak(percents, '2026-12-11', 90), 1, 'a missing day ends the streak');
  assert.equal(currentStreak({ '2026-12-11': 55 }, '2026-12-11', 50), 1);
  assert.equal(currentStreak({}, '2026-12-11'), 0);
});

test('longestStreak finds the longest run of consecutive qualifying days', () => {
  const percents: Record<string, number> = {
    '2026-01-01': 80,
    '2026-01-02': 80,
    '2026-01-03': 10,
    '2026-01-04': 90,
    '2026-01-05': 90,
    '2026-01-06': 90,
  };
  assert.equal(longestStreak(percents), 3);
  assert.equal(longestStreak({}), 0);
});

// -------------------------------------------------------------- due schedule

test('activityDue follows frequency, weekday list, fasting calendar and enabled state', () => {
  const friday = new Date('2026-12-11T12:00:00');
  const thursday = new Date('2026-12-10T12:00:00');
  assert.equal(activityDue(activity({ frequency: 'weekly' }), friday), true);
  assert.equal(activityDue(activity({ frequency: 'weekly' }), thursday), false);
  assert.equal(activityDue(activity({ frequency: 'days', days: '0,4' }), friday), false, 'Friday is weekday 5, not in 0,4');
  assert.equal(activityDue(activity({ frequency: 'days', days: '5' }), friday), true);
  assert.equal(activityDue(activity({ frequency: 'days', days: '4' }), thursday), true);
  assert.equal(activityDue(activity({}), thursday), true, 'daily habits are due every day');
  assert.equal(activityDue(activity({ enabled: false }), thursday), false);
  assert.equal(activityDue(activity({ archived: true }), thursday), false);
});

test('a fasting activity is only due on a voluntary fasting day', () => {
  const fasting = activity({ category: 'fasting', tracking: 'boolean' });
  assert.equal(activityDue(fasting, new Date('2026-12-10T12:00:00')), true, 'Thursday');
  assert.equal(activityDue(fasting, new Date('2026-12-11T12:00:00')), false, 'Friday is not a voluntary fast by default');
});

test('prayersDue only counts prayers whose time has come today', () => {
  const times = scheduleFor(new Date('2026-12-11T12:00:00'), CAIRO);
  const morning = new Date(times.fajr.getTime() + 60000);
  const due = prayersDue('2026-12-11', times, morning, '2026-12-11');
  assert.deepEqual(due, ['fajr']);
  assert.deepEqual(prayersDue('2026-12-10', times, morning, '2026-12-11'), ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);
  assert.deepEqual(prayersDue('2026-12-12', times, morning, '2026-12-11'), []);
});

// --------------------------------------------------------------- prayer times

test('scheduleFor returns the five prayers in order for Cairo', () => {
  const t = scheduleFor(new Date('2026-12-11T12:00:00'), CAIRO);
  const order = [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].map((d) => d.getTime());
  for (let i = 1; i < order.length; i += 1) assert.ok(order[i] > order[i - 1], 'prayer times must be increasing');
  assert.ok(t.fajr.getHours() >= 4 && t.fajr.getHours() <= 6, `fajr looks wrong: ${t.fajr.toISOString()}`);
  assert.ok(t.isha.getHours() >= 17 && t.isha.getHours() <= 21, `isha looks wrong: ${t.isha.toISOString()}`);
});

test('nextPrayer rolls over to tomorrow fajr after isha', () => {
  const t = scheduleFor(new Date('2026-12-11T12:00:00'), CAIRO);
  const afterIsha = new Date(t.isha.getTime() + 60000);
  const next = nextPrayer(CAIRO, afterIsha);
  assert.equal(next.key, 'fajr');
  assert.ok(next.at.getTime() > afterIsha.getTime());
});

test('currentPrayer is null between sunrise and dhuhr, and its window ends at the next prayer', () => {
  const t = scheduleFor(new Date('2026-12-11T12:00:00'), CAIRO);
  const afterSunrise = new Date(t.sunrise.getTime() + 60000);
  assert.equal(currentPrayer(CAIRO, afterSunrise), null);
  const midDhuhr = new Date(t.dhuhr.getTime() + 60000);
  assert.equal(currentPrayer(CAIRO, midDhuhr), 'dhuhr');
  assert.equal(currentPrayerEnd(CAIRO, midDhuhr)?.getTime(), t.asr.getTime());
  const midFajr = new Date(t.fajr.getTime() + 60000);
  assert.equal(currentPrayerEnd(CAIRO, midFajr)?.getTime(), t.sunrise.getTime());
});

test('prayerStats separates on-time, late, missed and unrecorded', () => {
  const rec = (prayer: PrayerRecord['prayer'], status: PrayerRecord['status']): PrayerRecord =>
    ({ id: `${prayer}-${status}`, prayer, date: '2026-12-11', scheduled: '05:00', actual: null, status, congregation: null, notes: null } as PrayerRecord);
  const stats = prayerStats([rec('fajr', 'ontime'), rec('dhuhr', 'late'), rec('asr', 'missed'), rec('maghrib', 'none')]);
  assert.equal(stats.ontime, 1);
  assert.equal(stats.late, 1);
  assert.equal(stats.missed, 1);
  assert.equal(stats.none, 1);
  assert.equal(stats.total, 4);
  assert.equal(stats.onTimePercent, 33, 'unrecorded prayers are excluded from the on-time rate');
});

// ------------------------------------------------------------------- fasting

test('fastingKind reads the Hijri calendar for white days, Arafah and Ashura', () => {
  assert.equal(fastingKind(new Date('2026-12-10T12:00:00')), 'thursday');
  assert.equal(fastingKind(new Date('2026-12-14T12:00:00')), 'monday');
  const whiteDay = new Date('2026-12-23T12:00:00'); // 13 Rajab 1448
  assert.equal(fastingKind(whiteDay), 'white');
  assert.equal(isVoluntaryFastingDay(whiteDay), true);
  assert.equal(isVoluntaryFastingDay(new Date('2026-12-11T12:00:00')), false);
});

test('Ramadan is never counted as a voluntary fast', () => {
  // 1 Ramadan 1448 falls in February 2027.
  const ramadan = new Date('2027-02-08T12:00:00');
  assert.equal(fastingKind(ramadan), 'none');
});

// -------------------------------------------------------------------- format

test('day keys are local, stable and diffable', () => {
  const d = new Date(2026, 11, 11, 23, 30);
  assert.equal(dayKey(d), '2026-12-11');
  assert.equal(dayKey(addDays(d, 1)), '2026-12-12');
  assert.equal(dayKey(addDays(d, -11)), '2026-11-30');
  assert.equal(diffDays('2026-12-11', '2026-12-01'), 10);
});

test('percent labels round to whole numbers and clamp', () => {
  assert.equal(percentLabel(72.4, 'ar'), '72%');
  assert.equal(percentLabel(72.6, 'ar'), '73%');
  assert.equal(percentLabel(0, 'en'), '0%');
  assert.equal(pct(1, 0), 0, 'no divide-by-zero');
  assert.equal(pct(1, 2), 50);
});

test('latinDigits normalises Arabic-Indic digits for UI output', () => {
  assert.equal(latinDigits('٣٥ صفحة'), '35 صفحة');
  assert.equal(latinDigits('12'), '12');
});

function record(partial: Partial<DailyRecord> & { activityId: string; date: string }): DailyRecord {
  return {
    id: `r-${partial.activityId}`,
    value: 0,
    target: 1,
    completed: false,
    completedAt: null,
    notes: null,
    ...partial,
  };
}

const baseSettings: Settings = { ...DEFAULT_SETTINGS };
const day = new Date('2026-12-01T12:00:00');
const dayK = '2026-12-01';
const times = scheduleFor(day, baseSettings);

test('an archived activity keeps the days it was recorded on', () => {
  const archived = activity({ id: 'a-arch', archived: true, enabled: false, target: 3 });
  const items = buildDayItems({
    date: day,
    dateKey: dayK,
    todayKey: '2026-12-11',
    now: new Date('2026-12-11T12:00:00'),
    activities: [archived],
    records: { 'a-arch': record({ activityId: 'a-arch', date: dayK, value: 2, target: 3 }) },
    prayers: {},
    times,
    settings: baseSettings,
  });
  const found = items.find((i) => i.activityId === 'a-arch');
  assert.ok(found, 'the recorded day still shows the archived activity');
  assert.equal(found?.done, 2);
  assert.equal(found?.target, 3);
});

test('an archived activity with no record on that day is not added to the day', () => {
  const archived = activity({ id: 'a-arch2', archived: true, enabled: false });
  const items = buildDayItems({
    date: day,
    dateKey: dayK,
    todayKey: '2026-12-11',
    now: new Date('2026-12-11T12:00:00'),
    activities: [archived],
    records: {},
    prayers: {},
    times,
    settings: baseSettings,
  });
  assert.equal(items.find((i) => i.activityId === 'a-arch2'), undefined);
});

test('raising an activity target does not rewrite a past day that was already complete', () => {
  const targetNow = activity({ id: 'a-target', target: 10 });
  const frozen = [
    { activityId: 'a-target', key: null, category: 'habit', titleAr: 'عادة', titleEn: 'habit', target: 5 },
  ];
  const before = buildDayItems({
    date: day,
    dateKey: dayK,
    todayKey: '2026-12-11',
    now: new Date('2026-12-11T12:00:00'),
    activities: [targetNow],
    snapshot: frozen,
    records: { 'a-target': record({ activityId: 'a-target', date: dayK, value: 5, target: 5, completed: true }) },
    prayers: {},
    times,
    settings: baseSettings,
  });
  const itemBefore = before.find((i) => i.activityId === 'a-target');
  assert.equal(itemBefore?.target, 5);
  assert.equal(itemBefore?.percent, 100);
  // The day keeps the target it was recorded against, whatever the activity says now.
  assert.equal(itemBefore?.done, 5);
});

test('every mushaf page renders exactly the words of the layout data, none dropped', () => {
  const pages = rawPages.pages as { n: number; lines: Record<string, { k: string; f: number; n: number }[]> }[];
  const surahs = SURAHS;
  const ayahWords = (key: string) => {
    const [s, a] = key.split(':').map(Number);
    const surah = surahs.find((x) => x.n === s);
    return (surah?.ayahs[a - 1]?.[0] ?? '').split(/\s+/).filter(Boolean);
  };
  let checked = 0;
  for (const page of pages) {
    const expected: string[] = [];
    for (const lineKey of Object.keys(page.lines)) {
      for (const seg of page.lines[lineKey]) {
        const start = Math.max(0, seg.f - 1);
        expected.push(...ayahWords(seg.k).slice(start, start + seg.n));
      }
    }
    const rendered = pageLayout(page.n)
      .filter((l) => l.kind === 'text')
      .flatMap((l) => (l as { words: { text: string }[] }).words.map((w) => w.text));
    assert.equal(rendered.length, expected.length, `page ${page.n} word count`);
    assert.deepEqual(rendered, expected, `page ${page.n} words`);
    checked += 1;
  }
  assert.equal(checked, 604);
});

/* ------------------------------ Stage 3 additions ---------------------------- */

test('a reading session resumes only for the same content within the gap window', () => {
  const open = {
    id: 's1',
    contentType: 'quran' as const,
    contentRef: '2',
    startRef: '2:1',
    endRef: '2:10',
    startedAt: '2026-12-11T10:00:00.000Z',
    completedAt: null,
    durationSeconds: 0,
    targetValue: 5,
    achievedValue: 2,
    status: 'open' as const,
    notes: null,
  };
  assert.equal(canResume(open, 'quran', '2', '2026-12-11T11:00:00.000Z'), true);
  assert.equal(canResume(open, 'quran', '3', '2026-12-11T11:00:00.000Z'), false);
  assert.equal(canResume(open, 'hadith', '2', '2026-12-11T11:00:00.000Z'), false);
  assert.equal(canResume(open, 'quran', '2', '2026-12-11T20:00:00.000Z'), false);
  assert.equal(canResume({ ...open, status: 'completed' }, 'quran', '2', '2026-12-11T11:00:00.000Z'), false);
});

test('resuming keeps the earlier progress and never opens a second session', () => {
  const open = {
    id: 's1',
    contentType: 'quran' as const,
    contentRef: '2',
    startRef: '2:1',
    endRef: '2:10',
    startedAt: '2026-12-11T10:00:00.000Z',
    completedAt: null,
    durationSeconds: 0,
    targetValue: 5,
    achievedValue: 2,
    status: 'open' as const,
    notes: null,
  };
  const merged = resumeSession(open, {
    contentType: 'quran',
    contentRef: '2',
    startRef: '2:1',
    endRef: '2:20',
    targetValue: 3,
    achievedValue: 1,
    startedAt: '2026-12-11T11:00:00.000Z',
  });
  assert.equal(merged.id, 's1');
  assert.equal(merged.endRef, '2:20');
  assert.equal(merged.targetValue, 5);
  assert.equal(merged.achievedValue, 2);
  assert.equal(merged.status, 'open');
});

test('completing a session stamps the end time and adds the elapsed seconds', () => {
  const open = {
    id: 's1',
    contentType: 'tafsir' as const,
    contentRef: 't2_152',
    startRef: '2:152',
    endRef: '2:152',
    startedAt: '2026-12-11T10:00:00.000Z',
    completedAt: null,
    durationSeconds: 60,
    targetValue: 1,
    achievedValue: 1,
    status: 'open' as const,
    notes: null,
  };
  const done = completeSession(open, '2026-12-11T10:30:00.000Z');
  assert.equal(done.status, 'completed');
  assert.equal(done.completedAt, '2026-12-11T10:30:00.000Z');
  assert.equal(done.durationSeconds, 60 + 30 * 60);
});

test('pageSpan counts the pages a session covered, in either direction', () => {
  assert.equal(pageSpan(5, 5), 1);
  assert.equal(pageSpan(5, 9), 5);
  assert.equal(pageSpan(9, 5), 5);
  assert.equal(pageSpan(Number.NaN, 5), 0);
});

test('the schema only ever grows: migrations are ordered and never drop user data', () => {
  const versions = MIGRATIONS.map((m) => m.version);
  assert.deepEqual(versions, [...versions].sort((a, b) => a - b));
  assert.equal(new Set(versions).size, versions.length);
  const sql = MIGRATIONS.flatMap((m) => m.statements).join('\n').toUpperCase();
  assert.ok(!/DROP\s+TABLE/.test(sql), 'no migration may drop a table');
  assert.ok(!/DELETE\s+FROM/.test(sql), 'no migration may delete rows');
  const v4 = MIGRATIONS.find((m) => m.version === 4);
  assert.ok(v4, 'migration 4 exists');
  const v4sql = v4.statements.join('\n');
  for (const table of ['reading_sessions', 'memorization_reviews', 'hadith_reads', 'tafsir_reads', 'bookmark_collections']) {
    assert.ok(v4sql.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `${table} is created`);
  }
});

test('content providers expose the bundled data and never invent missing structure', () => {
  assert.equal(quranProvider.availability.available, true);
  assert.equal(quranProvider.surah(2)?.ayahs.length, 286);
  assert.equal(quranProvider.surah(115), null);
  const ayah = quranProvider.ayah(2, 255);
  assert.ok(ayah && ayah.text.length > 10);
  assert.equal(quranProvider.search('الكهف')[0]?.n, 18);
  // Collections are derived from the references that are actually bundled: no
  // collection is invented, and the counts add up to the bundled hadith count.
  const collections = hadithProvider.collections;
  assert.ok(collections.length > 0, 'collections come from the bundled references');
  const ids = collections.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'collection ids are unique');
  assert.equal(
    collections.reduce((sum, c) => sum + c.count, 0),
    hadithProvider.all().length,
    'every hadith belongs to exactly one derived collection',
  );
  for (const c of collections) {
    assert.equal(hadithProvider.byCollection(c.id).length, c.count, `${c.id} count matches its rows`);
    assert.ok(c.nameAr.length > 0);
  }
  assert.ok(hadithProvider.all().length > 0);
  assert.equal(tafsirProvider.forAyah(2, 152).length, 1);
  assert.deepEqual(tafsirProvider.sources.map((s) => s.id), ['muyassar']);
});

test('memorized ayahs merge overlapping ranges and never count twice', () => {
  const ranges = [
    memo({ id: 'a', surah: 2, ayahStart: 1, ayahEnd: 10 }),
    memo({ id: 'b', surah: 2, ayahStart: 5, ayahEnd: 20 }),
    memo({ id: 'c', surah: 2, ayahStart: 1, ayahEnd: 5 }),
  ];
  const set = memorizedAyahs(ranges).get(2);
  assert.equal(set?.size, 20);
  assert.equal(memoOverview(ranges, '2026-12-11T10:00:00.000Z').memorizedAyahs, 20);
});

test('a surah is partial until every ayah is inside a range', () => {
  const partial = surahMemo(2, [memo({ id: 'a', surah: 2, ayahStart: 1, ayahEnd: 10 })], '2026-12-11T10:00:00.000Z');
  assert.equal(partial.state, 'partial');
  assert.equal(partial.memorized, 10);
  assert.equal(partial.total, 286);
  const full = surahMemo(112, [memo({ id: 'b', surah: 112, ayahStart: 1, ayahEnd: 4 })], '2026-12-11T10:00:00.000Z');
  assert.equal(full.state, 'complete');
});

test('a memorized range goes to needsRevision when overdue or stale', () => {
  const fresh = memo({ id: 'a', surah: 112, ayahStart: 1, ayahEnd: 4, lastReview: '2026-12-10T10:00:00.000Z' });
  const overdue = memo({ id: 'b', surah: 112, ayahStart: 1, ayahEnd: 4, nextReview: '2026-12-01T10:00:00.000Z' });
  const stale = memo({ id: 'c', surah: 112, ayahStart: 1, ayahEnd: 4, lastReview: '2026-11-01T10:00:00.000Z' });
  assert.equal(needsRevision(fresh, '2026-12-11T10:00:00.000Z'), false);
  assert.equal(needsRevision(overdue, '2026-12-11T10:00:00.000Z'), true);
  const dueToday = memo({ id: 'd', surah: 112, ayahStart: 1, ayahEnd: 4, nextReview: '2026-12-11T18:00:00.000Z' });
  assert.equal(needsRevision(dueToday, '2026-12-11T10:00:00.000Z'), false);
  assert.equal(needsRevision(stale, '2026-12-11T10:00:00.000Z'), true);
  assert.equal(surahMemo(112, [stale], '2026-12-11T10:00:00.000Z').state, 'needsRevision');
});


/* ---------------------------- reading analytics ---------------------------- */

const TODAY = '2026-12-11';

function qrec(patch: Partial<QuranRecord>): QuranRecord {
  return { id: 'q', date: TODAY, surah: 2, ayahStart: 1, ayahEnd: 5, pages: 1, minutes: 5, kind: 'reading', notes: null, ...patch };
}

test('quran analytics counts each saved reading once and never double counts sessions', () => {
  const records = [
    qrec({ id: 'a', date: '2026-12-11', pages: 2, ayahStart: 1, ayahEnd: 10 }),
    qrec({ id: 'b', date: '2026-12-10', pages: 3, ayahStart: 11, ayahEnd: 25 }),
    qrec({ id: 'c', date: '2026-11-01', pages: 4, surah: 1, ayahStart: 1, ayahEnd: 7 }),
  ];
  const a = quranAnalytics({ records, sessions: [], todayKey: TODAY });
  assert.equal(a.pagesToday, 2);
  assert.equal(a.pagesWeek, 5);
  assert.equal(a.pagesMonth, 5);
  assert.equal(a.pagesTotal, 9);
  assert.equal(a.ayatTotal, 10 + 15 + 7);
  assert.equal(a.streak, 2);
  assert.equal(a.daysRead, 3);
  // Two of those days fall inside the last 30 days (the third is older).
  assert.equal(a.consistency, 7);
  // The furthest position is 2:25, which is still inside the first juz.
  assert.equal(a.juzCompleted, 0);
  assert.deepEqual(a.lastPosition, { surah: 2, ayah: 25 });
  // Reaching the start of juz 2 (2:142) is what completes juz 1.
  const further = quranAnalytics({
    records: [...records, qrec({ id: 'd', date: '2026-12-11', surah: 2, ayahStart: 140, ayahEnd: 142, pages: 1 })],
    sessions: [],
    todayKey: TODAY,
  });
  assert.equal(further.juzCompleted, 1);
  assert.equal(further.juzStarted, 1);
});

test('streak stops at a gap and does not invent a day for today', () => {
  const days = new Set(['2026-12-11', '2026-12-10', '2026-12-08']);
  assert.equal(streakFrom(days, TODAY), 2);
  assert.equal(streakFrom(new Set(['2026-12-10', '2026-12-09']), TODAY), 2);
  assert.equal(streakFrom(new Set(), TODAY), 0);
  assert.equal(consistencyPercent(new Set(['2026-12-11']), windowKeys(TODAY, 7)), 14);
});

test('memorization analytics reports real pages, quality spread and overdue revisions', () => {
  const memorization: Memorization[] = [
    { id: 'm1', surah: 112, ayahStart: 1, ayahEnd: 4, kind: 'new', quality: null, lastReview: null, nextReview: null, createdAt: '2026-12-09T10:00:00.000Z', notes: null, difficulty: null, durationMinutes: 10, type: 'new' },
    { id: 'm2', surah: 2, ayahStart: 1, ayahEnd: 20, kind: 'new', quality: null, lastReview: null, nextReview: null, createdAt: '2026-11-01T10:00:00.000Z', notes: null, difficulty: null, durationMinutes: 10, type: 'new' },
  ];
  const reviews: MemorizationReview[] = [
    { id: 'r1', memorizationId: 'm1', scheduledAt: '2026-12-10T08:00:00.000Z', completedAt: '2026-12-10T09:00:00.000Z', quality: 4, notes: null },
    { id: 'r2', memorizationId: 'm1', scheduledAt: '2026-12-09T08:00:00.000Z', completedAt: '2026-12-09T09:00:00.000Z', quality: 5, notes: null },
    { id: 'r3', memorizationId: 'm2', scheduledAt: '2026-12-08T08:00:00.000Z', completedAt: null, quality: null, notes: null },
    { id: 'r4', memorizationId: 'm2', scheduledAt: '2026-12-20T08:00:00.000Z', completedAt: null, quality: null, notes: null },
  ];
  const a = memorizationAnalytics({ memorization, reviews, todayKey: TODAY });
  assert.equal(a.memorizedAyahs, 24);
  assert.equal(a.completeSurahs, 1);
  assert.ok(a.memorizedPages > 0 && a.memorizedPages < 24, 'pages are distinct mushaf pages');
  assert.equal(a.newThisWeek, 1);
  assert.equal(a.reviewsCompleted, 2);
  assert.equal(a.reviewsDue, 1);
  assert.equal(a.overdue, 1);
  // Two completed out of three settled reviews.
  assert.equal(a.completionRate, 67);
  assert.equal(a.averageQuality, 4.5);
  assert.deepEqual(a.quality, [
    { quality: 4, count: 1 },
    { quality: 5, count: 1 },
  ]);
});

test('hadith analytics measures collection progress from the bundled references', () => {
  const reads: HadithRead[] = [
    { id: '1', hadithId: hadithProvider.all()[0].id, readAt: `${TODAY}T08:00:00.000Z`, notes: null },
    { id: '2', hadithId: hadithProvider.all()[0].id, readAt: `${TODAY}T09:00:00.000Z`, notes: null },
    { id: '3', hadithId: hadithProvider.all()[1].id, readAt: '2026-12-09T09:00:00.000Z', notes: null },
  ];
  const a = hadithAnalytics({
    reads,
    todayKey: TODAY,
    collections: hadithProvider.collections,
    collectionOf: (id) => hadithProvider.collectionId(id),
  });
  assert.equal(a.total, 3);
  assert.equal(a.distinct, 2);
  assert.equal(a.today, 2);
  assert.equal(a.activeDays, 2);
  // Two active days carrying three reads.
  assert.equal(a.dailyAverage, 1.5);
  const total = a.collections.reduce((sum, c) => sum + c.total, 0);
  assert.equal(total, hadithProvider.all().length);
  assert.equal(a.collections.reduce((sum, c) => sum + c.read, 0), 2, 'two distinct hadith read across collections');
});

test('tafsir analytics counts distinct explained ayat and completion of what is bundled', () => {
  const reads: TafsirRead[] = [
    { id: '1', tafsirId: tafsirProvider.all()[0].id, readAt: `${TODAY}T08:00:00.000Z`, durationSeconds: 120, notes: null },
    { id: '2', tafsirId: tafsirProvider.all()[0].id, readAt: `${TODAY}T09:00:00.000Z`, durationSeconds: 60, notes: null },
    { id: '3', tafsirId: tafsirProvider.all()[1].id, readAt: '2026-12-01T09:00:00.000Z', durationSeconds: 0, notes: null },
  ];
  const a = tafsirAnalytics({ reads, todayKey: TODAY, available: tafsirProvider.all().length });
  assert.equal(a.total, 3);
  assert.equal(a.distinct, 2);
  assert.equal(a.today, 2);
  assert.equal(a.month, 3);
  assert.equal(a.minutesTotal, 3);
  assert.equal(a.completion, Math.round((2 / tafsirProvider.all().length) * 100));
});
