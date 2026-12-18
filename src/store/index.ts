import { create } from 'zustand';
import { groupCompleted, nextDhikrSession, normalizeTarget } from '../lib/dhikr';
import type { HabitCategory, Routine, RoutineRecord, RoutineStep, ScheduleHistoryEntry ,
  Activity,
  HadithRead,
  MemorizationReview,
  TafsirRead,
  ReadingSession,
  DailyRecord,
  DhikrSession,
  FastingRecord,
  PrayerKey,
  PrayerRecord,
  Memorization,
  PrayerStatus,
  QuranRecord,
  KhatmaPlan,
  Reminder,
  CustomDhikr,
  Settings,
  Bookmark,
  UndoAction,
} from '../types';
import type { KhatmaDay } from '../lib/khatma';
import { sanitizeMemoPlan } from '../lib/memo-plan';
import { khatmaPageNote, khatmaPageRecordFrom, khatmaPortionRecords, khatmaReachPage, khatmaSetPage, khatmaUndoPage, khatmaUnmarkDay, normaliseKhatmaDays } from '../lib/khatma';
import type { UserOccasion } from '../db/repositories';
import { DEFAULT_SETTINGS } from './defaults';
import { getDb, resetDatabase } from '../db';
import {
  archiveActivity as dbArchiveActivity,
  completeMemorizationReview as completeMemorizationReviewRaw,
  deleteMemorizationReview as deleteMemorizationReviewRaw,
  insertHadithRead as insertHadithReadRaw,
  insertMemorizationReview as insertMemorizationReviewRaw,
  insertTafsirRead as insertTafsirReadRaw,
  listAllScheduleHistory,
  listHabitCategories,
  listUserOccasions,
  insertUserOccasion as insertUserOccasionRaw,
  setUserOccasionConfirmation as setUserOccasionConfirmationRaw,
  deleteUserOccasion as deleteUserOccasionRaw,
  insertHabitCategory as insertHabitCategoryRaw,
  updateHabitCategory as updateHabitCategoryRaw,
  deleteHabitCategory as deleteHabitCategoryRaw,
  listRoutines,
  listAllRoutineSteps,
  routineRecordsBetween,
  insertRoutine as insertRoutineRaw,
  updateRoutine as updateRoutineRaw,
  deleteRoutine as deleteRoutineRaw,
  saveRoutineSteps as saveRoutineStepsRaw,
  upsertRoutineRecord as upsertRoutineRecordRaw,
  recordScheduleChange as recordScheduleChangeRaw,
  listHadithReads,
  listTafsirReads,
  rescheduleMemorizationReview as rescheduleMemorizationReviewRaw,
  reviewsDue,
  dhikrForDate,
  dhikrBetween,
  fastingForDate,
  freezeDay as freezeDayRaw,
  insertActivity as dbInsertActivity,
  deleteMemorization as deleteMemorizationRaw,
  deleteReminder as deleteReminderRaw,
  listCustomDhikr,
  insertCustomDhikr as dbInsertCustomDhikr,
  deleteCustomDhikr as dbDeleteCustomDhikr,
  deleteReadingSession as deleteReadingSessionRaw,
  findOpenReadingSession,
  insertBookmark as insertBookmarkRaw,
  insertReadingSession as insertReadingSessionRaw,
  updateReadingSession as updateReadingSessionRaw,
  listBookmarks,
  updateBookmarkNotes as updateBookmarkNotesRaw,
  deleteBookmark as deleteBookmarkRaw,
  insertMemorization as insertMemorizationRaw,
  insertQuran as insertQuranRaw,
  deleteQuranRecords as deleteQuranRecordsRaw,
  listMemorization,
  quranBetween,
  updateMemorization as updateMemorizationRaw,
  listActivities,
  loadSettingsRow,
  prayersForDate,
  recordsForDate,
  listReminders,
  upsertReminder as upsertReminderRaw,
  saveSettingsPatch as saveSettingsPatchRaw,
  updateActivity as dbUpdateActivity,
  upsertDaily as upsertDailyRaw,
  upsertDhikr as upsertDhikrRaw,
  upsertFasting as upsertFastingRaw,
  upsertPrayer as upsertPrayerRaw,} from '../db/repositories';
import { seedMissingDefaults } from '../db/seed';
import { addDays, dayKey, hhmm, uid } from '../lib/format';
import { canResume, completeSession, resumeSession } from '../lib/reading-session';
import { scheduleFor } from '../lib/prayer';
import { activityDue } from '../lib/report';
import { QURAN_UNIT_LABEL, normaliseQuranUnit, wirdGoal, wirdValue } from '../lib/quran-wird';
import { resolveTafsirSource } from '../data/tafsir-sources';
import { clampTafsirFontSize, resolveTafsirAlign, resolveTafsirSpacing } from '../lib/tafsir';
import { clampAdhkarFontSize, resolveAdhkarCompletion } from '../lib/adhkar';
import { resolveReaderAlign } from '../lib/reader';
import { clampReaderFontSize } from '../lib/reader-text';
import { adhkar } from '../data/content';
import { rescheduleAll } from '../lib/notifications';
import { writeFailureKind } from '../lib/write-errors';
import { rolloverDecision } from '../lib/day-rollover';
import { daysToBackfill } from '../lib/snapshot-backfill';
import { currentOffsetMinutes, timezoneChanged } from '../lib/timezone-watch';

/** Reading positions are small records; anything malformed is dropped, not trusted. */
function sanitizeHadithReading(value: unknown): Record<string, { opened: number[]; section: number; index: number }> {
  if (!value || typeof value !== 'object') return {};
  const out: Record<string, { opened: number[]; section: number; index: number }> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as { opened?: unknown; section?: unknown; index?: unknown };
    const opened = Array.isArray(row.opened) ? row.opened.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)) : [];
    const section = typeof row.section === 'number' && Number.isFinite(row.section) ? Math.max(0, Math.round(row.section)) : 0;
    const index = typeof row.index === 'number' && Number.isFinite(row.index) ? Math.max(0, Math.round(row.index)) : 0;
    out[key] = { opened, section, index };
  }
  return out;
}

type State = {
  ready: boolean;
  error: string | null;
  /** Set when a local write failed, so the UI can say so and offer a retry (Stage 6 §12). */
  writeError: string | null;
  settings: Settings;
  activities: Activity[];
  date: string;
  records: Record<string, DailyRecord>;
  prayers: Partial<Record<PrayerKey, PrayerRecord>>;
  dhikr: Record<string, DhikrSession>;
  fasting: FastingRecord | null;
  quran: QuranRecord[];
  /** The unfinished reading session, if any (Stage 3 §5). */
  session: ReadingSession | null;
  memorization: Memorization[];
  /** Scheduled revision sessions, newest first. */
  reviews: MemorizationReview[];
  /** Schedule/target changes per habit, so old days keep their meaning (Stage 4 §10). */
  scheduleHistory: ScheduleHistoryEntry[];
  /** Occasions the user added themselves (Stage 5). */
  userOccasions: UserOccasion[];
  /** User-defined habit categories (Stage 5). */
  habitCategories: HabitCategory[];
  /** Grouped routines and their steps (Stage 4 §3). */
  routines: Routine[];
  routineSteps: RoutineStep[];
  routineRecords: RoutineRecord[];
  /** Hadith reading records (Stage 3 §3.2) — the source of truth for hadith progress. */
  hadithReads: HadithRead[];
  tafsirReads: TafsirRead[];
  reminders: Reminder[];
  customDhikr: CustomDhikr[];
  bookmarks: Bookmark[];
  undo: UndoAction | null;
  suppressUndo: boolean;

  init: () => Promise<void>;
  setDate: (date: string) => Promise<void>;
  /** Called when the app comes back to the front: rolls the day over and refreshes reminders. */
  syncDay: () => Promise<void>;
  retryPendingWrites: () => Promise<void>;
  dismissWriteError: () => void;
  /** Drops queued writes; used after an erase or a restore, when they would resurrect old rows. */
  resetWriteQueue: () => void;
  loadDay: (date: string) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  toggleActivity: (activityId: string) => Promise<void>;
  setActivityValue: (activityId: string, value: number, options?: { silent?: boolean }) => Promise<void>;
  setActivityValueOn: (activityId: string, date: string, value: number) => Promise<void>;
  setActivityNotes: (activityId: string, notes: string) => Promise<void>;
  setPrayer: (prayer: PrayerKey, status: PrayerStatus, patch?: Partial<Pick<PrayerRecord, 'congregation' | 'notes' | 'actual'>>) => Promise<void>;
  setPrayerFor: (date: string, prayer: PrayerKey, status: PrayerStatus, patch?: Partial<Pick<PrayerRecord, 'congregation' | 'notes' | 'actual'>>) => Promise<void>;
  setDhikrItem: (dhikrId: string, count: number, target: number) => Promise<void>;
  setFasting: (completed: boolean, type?: string) => Promise<void>;
  addQuran: (rec: Omit<QuranRecord, 'id'>) => Promise<void>;
  removeQuran: (ids: string[]) => Promise<void>;
  createKhatma: (days: number, startDate?: string, startPage?: number) => Promise<void>;
  setMemoPlan: (plan: Settings['memoPlan']) => Promise<void>;
  completeKhatmaDay: (day: KhatmaDay) => Promise<void>;
  unmarkKhatmaDay: (day: number) => Promise<void>;
  setKhatmaPage: (page: number) => Promise<void>;
  /** Set the page he reached and mark the days that page finishes. */
  reachKhatmaPage: (page: number) => Promise<void>;
  undoKhatmaPage: () => Promise<void>;
  clearKhatma: () => Promise<void>;
  startSession: (contentType: ReadingSession['contentType'], contentRef: string, startRef: string) => Promise<void>;
  advanceSession: (endRef: string, achievedValue: number) => Promise<void>;
  finishSession: (patch?: { notes?: string | null }) => Promise<void>;
  cancelSession: () => Promise<void>;
  loadOpenSession: (contentType: ReadingSession['contentType']) => Promise<void>;
  addMemorization: (rec: Omit<Memorization, 'id' | 'createdAt'>) => Promise<void>;
  reviewMemorization: (id: string, quality: number) => Promise<void>;
  loadReviews: () => Promise<void>;
  scheduleReview: (memorizationId: string, inDays: number) => Promise<void>;
  completeReview: (reviewId: string, quality: number, notes?: string | null) => Promise<void>;
  rescheduleReview: (reviewId: string, inDays: number) => Promise<void>;
  dropReview: (reviewId: string) => Promise<void>;
  loadHadithReads: () => Promise<void>;
  markHadithRead: (hadithId: string) => Promise<void>;
  loadTafsirReads: () => Promise<void>;
  markTafsirRead: (tafsirId: string, durationSeconds?: number) => Promise<void>;
  editMemorization: (id: string, patch: Partial<Pick<Memorization, 'notes' | 'difficulty' | 'durationMinutes' | 'type' | 'quality' | 'kind' | 'ayahStart' | 'ayahEnd'>>) => Promise<void>;
  removeMemorization: (id: string) => Promise<void>;
  addActivity: (a: Omit<Activity, 'id' | 'createdAt'>) => Promise<Activity>;
  saveActivity: (a: Activity) => Promise<void>;
  loadScheduleHistory: () => Promise<void>;
  loadHabitCategories: () => Promise<void>;
  loadUserOccasions: () => Promise<void>;
  addUserOccasion: (o: Omit<UserOccasion, 'id' | 'createdAt' | 'confirmation'>) => Promise<void>;
  setOccasionConfirmation: (id: string, confirmed: boolean) => Promise<void>;
  removeUserOccasion: (id: string) => Promise<void>;
  addHabitCategory: (c: Omit<HabitCategory, 'id' | 'createdAt'>) => Promise<HabitCategory>;
  saveHabitCategory: (c: HabitCategory) => Promise<void>;
  removeHabitCategory: (id: string) => Promise<void>;
  loadRoutines: () => Promise<void>;
  addRoutine: (r: Omit<Routine, 'id' | 'createdAt'>) => Promise<Routine>;
  saveRoutine: (r: Routine) => Promise<void>;
  removeRoutine: (id: string) => Promise<void>;
  saveRoutineSteps: (routineId: string, activityIds: string[]) => Promise<void>;
  setRoutineStatus: (routineId: string, date: string, status: RoutineRecord['status']) => Promise<void>;
  reorderActivities: (ids: string[]) => Promise<void>;
  archiveActivity: (id: string) => Promise<void>;
  eraseAll: () => Promise<void>;
  loadReminders: () => Promise<void>;
  saveReminder: (r: Reminder) => Promise<void>;
  removeReminder: (id: string) => Promise<void>;
  undoLast: () => Promise<void>;
  dismissUndo: () => void;
  toggleBookmark: (contentType: string, reference: string) => Promise<void>;
  setBookmarkNotes: (id: string, notes: string) => Promise<void>;
  setTasbeehCount: (phraseId: string, count: number, target: number) => Promise<void>;
  addCustomDhikr: (text: string, target: number) => Promise<CustomDhikr>;
  removeCustomDhikr: (id: string) => Promise<void>;
  tasbeehWeek: (days?: number) => Promise<{ date: string; total: number }[]>;
};

const PRAYER_AR: Record<PrayerKey, string> = {
  fajr: 'الفجر',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

function dayRecordFor(activity: Activity, date: string, existing?: DailyRecord): DailyRecord {
  return (
    existing ?? {
      id: uid('rec'),
      activityId: activity.id,
      date,
      value: 0,
      target: activity.target,
      completed: false,
      completedAt: null,
      notes: null,
    }
  );
}


/* ------------------------------ write failures ------------------------------ */
/* Stage 6 §12: a local write that fails must never look like a success. The
   screen still shows the tap (that is the user's intent), and the failed
   statement is kept so it can be retried instead of being lost. */

type PendingWrite = { id: string; at: string; retry: () => Promise<void> };
let pendingWrites: PendingWrite[] = [];

const writeFailureMessage = writeFailureKind;

function guardWrite<T extends (...args: never[]) => Promise<unknown>>(fn: T): T {
  return (async (...args: never[]) => {
    try {
      return await fn(...args);
    } catch (e) {
      const id = uid('w');
      pendingWrites = [...pendingWrites, { id, at: new Date().toISOString(), retry: async () => { await fn(...args); } }].slice(-20);
      useStore.setState({ writeError: writeFailureMessage(e) });
      return undefined as never;
    }
  }) as T;
}


/** Repository write functions, guarded: a failed write is reported and kept for a retry. */
const upsertDaily = guardWrite(upsertDailyRaw);
const upsertPrayer = guardWrite(upsertPrayerRaw);
const upsertDhikr = guardWrite(upsertDhikrRaw);
const upsertFasting = guardWrite(upsertFastingRaw);
const insertQuran = guardWrite(insertQuranRaw);
const deleteQuranRecords = guardWrite(deleteQuranRecordsRaw);
const insertBookmark = guardWrite(insertBookmarkRaw);
const deleteBookmark = guardWrite(deleteBookmarkRaw);
const updateBookmarkNotes = guardWrite(updateBookmarkNotesRaw);
const insertReadingSession = guardWrite(insertReadingSessionRaw);
const updateReadingSession = guardWrite(updateReadingSessionRaw);
const deleteReadingSession = guardWrite(deleteReadingSessionRaw);
const insertMemorization = guardWrite(insertMemorizationRaw);
const updateMemorization = guardWrite(updateMemorizationRaw);
const deleteMemorization = guardWrite(deleteMemorizationRaw);
const insertMemorizationReview = guardWrite(insertMemorizationReviewRaw);
const completeMemorizationReview = guardWrite(completeMemorizationReviewRaw);
const deleteMemorizationReview = guardWrite(deleteMemorizationReviewRaw);
const rescheduleMemorizationReview = guardWrite(rescheduleMemorizationReviewRaw);
const insertHadithRead = guardWrite(insertHadithReadRaw);
const insertTafsirRead = guardWrite(insertTafsirReadRaw);
const upsertReminder = guardWrite(upsertReminderRaw);
const deleteReminder = guardWrite(deleteReminderRaw);
const insertHabitCategory = guardWrite(insertHabitCategoryRaw);
const updateHabitCategory = guardWrite(updateHabitCategoryRaw);
const deleteHabitCategory = guardWrite(deleteHabitCategoryRaw);
const insertRoutine = guardWrite(insertRoutineRaw);
const updateRoutine = guardWrite(updateRoutineRaw);
const deleteRoutine = guardWrite(deleteRoutineRaw);
const saveRoutineSteps = guardWrite(saveRoutineStepsRaw);
const upsertRoutineRecord = guardWrite(upsertRoutineRecordRaw);
const recordScheduleChange = guardWrite(recordScheduleChangeRaw);
const insertUserOccasion = guardWrite(insertUserOccasionRaw);
const setUserOccasionConfirmation = guardWrite(setUserOccasionConfirmationRaw);
const deleteUserOccasion = guardWrite(deleteUserOccasionRaw);
const saveSettingsPatch = guardWrite(saveSettingsPatchRaw);
const freezeDay = guardWrite(freezeDayRaw);
const dbInsertCustomDhikrSafe = guardWrite(dbInsertCustomDhikr);
const dbDeleteCustomDhikrSafe = guardWrite(dbDeleteCustomDhikr);

export const useStore = create<State>()((set, get) => ({
  ready: false,
  error: null,
  writeError: null,
  settings: DEFAULT_SETTINGS,
  activities: [],
  date: dayKey(),
  records: {},
  prayers: {},
  dhikr: {},
  fasting: null,
  quran: [],
  session: null,
  memorization: [],
  reviews: [],
  scheduleHistory: [],
  habitCategories: [],
  userOccasions: [],
  routines: [],
  routineSteps: [],
  routineRecords: [],
  hadithReads: [],
  tafsirReads: [],
  reminders: [],
  customDhikr: [],
  bookmarks: [],
  undo: null,
  suppressUndo: false,

  init: async () => {
    try {
      await getDb();
      const saved = await loadSettingsRow();
      // A stored null (or a key written by an older build) must not shadow a
      // default: screens read settings fields directly and would crash on null.
      const clean: Partial<Settings> = {};
      for (const [key, value] of Object.entries(saved)) {
        if (value === null || value === undefined) continue;
        (clean as Record<string, unknown>)[key] = value;
      }
      const settings: Settings = {
        ...DEFAULT_SETTINGS,
        ...clean,
        // A minutes unit written by an older build becomes pages.
        quranUnit: normaliseQuranUnit(clean.quranUnit ?? DEFAULT_SETTINGS.quranUnit),
        // A source removed from a future build falls back to the bundled one.
        tafsirSource: resolveTafsirSource(clean.tafsirSource ?? DEFAULT_SETTINGS.tafsirSource).id,
        // Older builds did not store adhkar reading preferences.
        adhkarFontSize: clampAdhkarFontSize(clean.adhkarFontSize ?? DEFAULT_SETTINGS.adhkarFontSize),
        adhkarCompletion: resolveAdhkarCompletion(clean.adhkarCompletion ?? DEFAULT_SETTINGS.adhkarCompletion),
        adhkarFeedbackWhen: clean.adhkarFeedbackWhen === 'complete' ? 'complete' : 'each',
        adhkarAlign: resolveReaderAlign(clean.adhkarAlign ?? DEFAULT_SETTINGS.adhkarAlign),
        hadithReading: sanitizeHadithReading(clean.hadithReading),
        // A build before the swipe tip has no such key, so it reads as not shown yet.
        hadithSwipeHint: clean.hadithSwipeHint !== false,
        readerFontSize: clampReaderFontSize(clean.readerFontSize ?? clean.adhkarFontSize ?? DEFAULT_SETTINGS.readerFontSize),
        readerAlign: resolveReaderAlign(clean.readerAlign ?? clean.adhkarAlign ?? DEFAULT_SETTINGS.readerAlign),
        tafsirFontSize: clampTafsirFontSize(clean.tafsirFontSize ?? DEFAULT_SETTINGS.tafsirFontSize),
        tafsirAlign: resolveTafsirAlign(clean.tafsirAlign),
        tafsirSpacing: resolveTafsirSpacing(clean.tafsirSpacing),
        memoPlan: sanitizeMemoPlan(clean.memoPlan),
      };
      await seedMissingDefaults(settings);
      const activities = (await listActivities()).filter((a) => !a.archived);
      set({ settings, activities, scheduleHistory: await listAllScheduleHistory() });
      await get().loadHabitCategories();
      await get().loadUserOccasions();
      await get().loadRoutines();
      await get().loadDay(get().date);
      const from = dayKey(new Date(Date.now() - 90 * 86400000));
      set({ quran: await quranBetween(from, get().date), memorization: await listMemorization() });
      set({ bookmarks: await listBookmarks() });
      const reviewFrom = dayKey(new Date(Date.now() - 30 * 86400000));
      const reviewTo = dayKey(new Date(Date.now() + 60 * 86400000));
      set({ reviews: await reviewsDue(reviewFrom, reviewTo) });
      set({
        hadithReads: await listHadithReads(dayKey(new Date(Date.now() - 90 * 86400000)), dayKey(new Date(Date.now() + 86400000))),
        // Tafsir progress is cumulative, so every read is loaded, not just the
        // analytics window; otherwise old progress would silently disappear.
        tafsirReads: await listTafsirReads('2000-01-01', dayKey(new Date(Date.now() + 86400000))),
      });
      set({ ready: true, error: null });
      const reminders = await listReminders();
      const customDhikr = await listCustomDhikr();
      set({ reminders, customDhikr });
      rescheduleAll(settings, reminders, activities, get().routines).catch((e) => {
        useStore.setState({ writeError: writeFailureMessage(e) });
      });
      void backfillSnapshots(45, settings.snapshotThrough);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e), ready: true });
    }
  },

  loadDay: async (date: string) => {
    const [records, prayers, dhikr, fasting] = await Promise.all([
      recordsForDate(date),
      prayersForDate(date),
      dhikrForDate(date),
      fastingForDate(date),
    ]);
    const recordMap: Record<string, DailyRecord> = {};
    for (const r of records) recordMap[r.activityId] = r;
    const prayerMap: Partial<Record<PrayerKey, PrayerRecord>> = {};
    for (const p of prayers) prayerMap[p.prayer] = p;
    const dhikrMap: Record<string, DhikrSession> = {};
    for (const d of dhikr) dhikrMap[d.dhikrId] = d;
    set({ date, records: recordMap, prayers: prayerMap, dhikr: dhikrMap, fasting });
    await freezeDaySnapshot(date);
  },

  setDate: async (date: string) => {
    await get().loadDay(date);
  },

  /**
   * Runs when the app returns to the foreground and when the clock crosses
   * midnight. Without it, an app left open keeps writing to yesterday's records
   * and reminders stay scheduled on the old day and the old timezone. Screens
   * read the store, so the new day reaches them without a reload.
   */
  syncDay: async () => {
    const today = dayKey();
    // A new timezone moves every prayer time, so reminders are replanned even if
    // the day itself did not change.
    const offset = currentOffsetMinutes();
    const moved = timezoneChanged(get().settings.tzOffsetMinutes, offset);
    if (moved) await saveSettingsPatch({ tzOffsetMinutes: offset }).catch(() => {});
    if (moved) set({ settings: { ...get().settings, tzOffsetMinutes: offset } });
    const decision = rolloverDecision({
      date: get().date,
      todayKey: today,
      lastRun: get().settings.notifLastRun,
      now: Date.now(),
    });
    if (decision.reload) await get().loadDay(today);
    if (!decision.reschedule && !moved) return;
    const result = await rescheduleAll(get().settings, get().reminders, get().activities, get().routines).catch(() => null);
    if (result) set({ settings: { ...get().settings, notifScheduledCount: result.count, notifLastRun: result.at } });
  },

  retryPendingWrites: async () => {
    const queue = pendingWrites;
    pendingWrites = [];
    const failed: PendingWrite[] = [];
    for (const item of queue) {
      try {
        await item.retry();
      } catch {
        failed.push(item);
      }
    }
    pendingWrites = failed;
    set({ writeError: failed.length ? 'WRITE_FAILED' : null });
  },

  dismissWriteError: () => set({ writeError: null }),

  resetWriteQueue: () => {
    pendingWrites = [];
    set({ writeError: null });
  },

  updateSettings: async (patch: Partial<Settings>) => {
    const next = { ...get().settings, ...patch };
    set({ settings: next });
    await saveSettingsPatch(patch);
    if (
      patch.notifications != null ||
      patch.prayerReminders != null ||
      patch.adhkarReminders != null ||
      patch.wirdReminder != null ||
      patch.beforePrayerReminder != null ||
      patch.dailySummary != null ||
      patch.fastingReminder != null ||
      patch.method != null ||
      patch.madhab != null ||
      patch.lat != null ||
      patch.lon != null ||
      patch.quietStart != null ||
      patch.quietEnd != null
    ) {
      rescheduleAll(next, get().reminders, get().activities, get().routines, {
        ask: patch.notifications === true,
      }).catch((e) => {
        useStore.setState({ writeError: writeFailureMessage(e) });
      });
    }
    if (patch.quranGoal != null || patch.quranUnit != null || patch.dailyDhikrTarget != null) {
      const acts = get().activities;
      for (const a of acts) {
        if ((patch.quranGoal != null || patch.quranUnit != null) && a.key === 'quran_wird') {
          const label = QURAN_UNIT_LABEL[next.quranUnit];
          const target = wirdGoal(next);
          if (a.target !== target || a.unitAr !== label.ar || a.unitEn !== label.en) {
            await dbUpdateActivity({ ...a, target, unitAr: label.ar, unitEn: label.en });
          }
        }
        if (patch.dailyDhikrTarget != null && a.key === 'dhikr' && a.target !== patch.dailyDhikrTarget) {
          const updated = { ...a, target: patch.dailyDhikrTarget };
          await dbUpdateActivity(updated);
        }
      }
      const activities = await listActivities();
      set({ activities });
      if (patch.quranUnit != null) {
        const daily = activities.find((a) => a.key === 'quran_wird');
        if (daily) await get().setActivityValue(daily.id, wirdValue(get().quran, get().date, next.quranUnit));
      }
    }
  },

  toggleActivity: async (activityId: string) => {
    const { activities, records, date } = get();
    const activity = activities.find((a) => a.id === activityId);
    if (!activity) return;
    const existing = dayRecordFor(activity, date, records[activityId]);
    const done = existing.completed;
    const value = done ? 0 : activity.target;
    const previous = { value: existing.value, completed: existing.completed };
    const rec: DailyRecord = {
      ...existing,
      value,
      target: activity.target,
      completed: !done,
      completedAt: !done ? new Date().toISOString() : null,
    };
    set({ records: { ...records, [activityId]: rec } });
    await upsertDaily(rec);
    const label = get().settings.lang === 'en' ? activity.titleEn || activity.titleAr : activity.titleAr;
    if (!get().suppressUndo) set({
      undo: {
        id: uid('undo'),
        message: done ? `تم إلغاء تسجيل ${label}` : `تم تسجيل ${label}`,
        revert: async () => {
          await get().setActivityValue(activityId, previous.value);
        },
      },
    });
  },

  setActivityValue: async (activityId: string, value: number, options?: { silent?: boolean }) => {
    const { activities, records, date } = get();
    const activity = activities.find((a) => a.id === activityId);
    if (!activity) return;
    const existing = dayRecordFor(activity, date, records[activityId]);
    const previousValue = existing.value;
    const clamped = Math.max(0, value);
    const completed = clamped >= activity.target;
    const rec: DailyRecord = {
      ...existing,
      value: clamped,
      target: activity.target,
      completed,
      completedAt: completed ? existing.completedAt ?? new Date().toISOString() : null,
    };
    set({ records: { ...records, [activityId]: rec } });
    await upsertDaily(rec);
    if (clamped !== previousValue && !get().suppressUndo && !options?.silent) {
      const label = get().settings.lang === 'en' ? activity.titleEn || activity.titleAr : activity.titleAr;
      set({
        undo: {
          id: uid('undo'),
          message: `تم تحديث ${label}`,
          revert: async () => {
            await get().setActivityValue(activityId, previousValue);
          },
        },
      });
    }
  },

  setActivityValueOn: async (activityId: string, date: string, value: number) => {
    const { activities, records, date: current } = get();
    const activity = activities.find((a) => a.id === activityId);
    if (!activity) return;
    const existing = dayRecordFor(activity, date, current === date ? records[activityId] : undefined);
    const clamped = Math.max(0, value);
    const completed = clamped >= activity.target;
    const rec: DailyRecord = {
      ...existing,
      value: clamped,
      target: activity.target,
      completed,
      completedAt: completed ? existing.completedAt ?? new Date().toISOString() : null,
    };
    if (current === date) set({ records: { ...records, [activityId]: rec } });
    await upsertDaily(rec);
  },

  setActivityNotes: async (activityId: string, notes: string) => {
    const { activities, records, date } = get();
    const activity = activities.find((a) => a.id === activityId);
    if (!activity) return;
    const existing = dayRecordFor(activity, date, records[activityId]);
    const rec: DailyRecord = { ...existing, notes: notes.trim() ? notes : null };
    set({ records: { ...records, [activityId]: rec } });
    await upsertDaily(rec);
  },

  setPrayerFor: async (date, prayer, status, patch = {}) => {
    const { settings, prayers } = get();
    const sched = scheduleFor(new Date(`${date}T12:00:00`), settings);
    const existing = prayers[prayer];
    const previous = existing
      ? { status: existing.status, actual: existing.actual, congregation: existing.congregation, notes: existing.notes }
      : null;
    const rec: PrayerRecord = {
      id: existing?.id ?? uid('pray'),
      prayer,
      date,
      scheduled: hhmm(sched[prayer]),
      actual: status === 'ontime' || status === 'late' ? patch.actual ?? hhmm(new Date()) : null,
      status,
      congregation: patch.congregation ?? existing?.congregation ?? null,
      notes: patch.notes ?? existing?.notes ?? null,
      ...patch,
    };
    if (date === get().date) set({ prayers: { ...prayers, [prayer]: rec } });
    await upsertPrayer(rec);
    if (!get().suppressUndo && (previous?.status ?? 'none') !== status) {
      const name = PRAYER_AR[prayer];
      set({
        undo: {
          id: uid('undo'),
          message: `تم تحديث صلاة ${name}`,
          revert: async () => {
            await get().setPrayerFor(date, prayer, previous?.status ?? 'none', {
              actual: previous?.actual ?? null,
              congregation: previous?.congregation ?? null,
              notes: previous?.notes ?? null,
            });
          },
        },
      });
    }
  },

  setPrayer: async (prayer, status, patch = {}) => {
    await get().setPrayerFor(get().date, prayer, status, patch);
  },

  setDhikrItem: async (dhikrId, count, target) => {
    const { dhikr, date, activities, records } = get();
    const rec = nextDhikrSession({
      existing: dhikr[dhikrId],
      id: uid('dhikr'),
      dhikrId,
      date,
      count,
      target,
      nowIso: new Date().toISOString(),
    });
    const nextDhikr = { ...dhikr, [dhikrId]: rec };
    set({ dhikr: nextDhikr });

    // Keep the matching group activity in sync so today's progress reflects adhkar.
    // The Hisn al-Muslim reader tracks each invocation on its own; it must not
    // rewrite the curated morning/after-prayer activity.
    const item = dhikrId.startsWith('hisn_') ? undefined : adhkar.find((d) => d.id === dhikrId);
    if (!dhikrId.startsWith('hisn_')) {
      const groupKey = item?.group === 'after' ? 'adhkar_after' : 'adhkar_morning';
      const groupIds = new Set(adhkar.filter((d) => (item?.group === 'after' ? d.group === 'after' : d.group !== 'after')).map((d) => d.id));
      const activity = activities.find((a) => a.key === groupKey);
      if (activity) {
        const doneCount = groupCompleted(groupIds, nextDhikr);
        const dayRec: DailyRecord = {
          ...dayRecordFor(activity, date, records[activity.id]),
          value: doneCount,
          target: activity.target,
          completed: doneCount >= activity.target,
          completedAt: doneCount >= activity.target ? new Date().toISOString() : null,
        };
        set({ records: { ...get().records, [activity.id]: dayRec } });
        await upsertDaily(dayRec);
      }
    }
    await upsertDhikr(rec);
  },

  setFasting: async (completed, type = 'voluntary') => {
    const { date, fasting } = get();
    const rec: FastingRecord = {
      id: fasting?.id ?? uid('fast'),
      date,
      type,
      planned: fasting?.planned ?? false,
      completed,
      notes: fasting?.notes ?? null,
    };
    set({ fasting: rec });
    await upsertFasting(rec);
  },

  addQuran: async (rec) => {
    const record: QuranRecord = { ...rec, id: uid('quran') };
    await insertQuran(record);
    const quran = [...get().quran.filter((q) => q.id !== record.id), record];
    set({ quran });
    const daily = get().activities.find((a) => a.key === 'quran_wird');
    if (daily) {
      // Use the record's own day: a khatma portion can be completed for a past day.
      await get().setActivityValueOn(daily.id, record.date, wirdValue(quran, record.date, get().settings.quranUnit));
    }
  },

  removeQuran: async (ids) => {
    if (ids.length === 0) return;
    const doomed = get().quran.filter((r) => ids.includes(r.id));
    if (doomed.length === 0) return;
    await deleteQuranRecords(doomed.map((r) => r.id));
    const quran = get().quran.filter((r) => !ids.includes(r.id));
    set({ quran });
    const daily = get().activities.find((a) => a.key === 'quran_wird');
    if (daily) {
      // A removed record changes the day it belonged to, and only that day.
      for (const date of [...new Set(doomed.map((r) => r.date))]) {
        await get().setActivityValueOn(daily.id, date, wirdValue(quran, date, get().settings.quranUnit));
      }
    }
  },

  createKhatma: async (days, startDate, startPage) => {
    const start = startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : dayKey(new Date());
    const from = Number.isFinite(startPage) ? Math.round(startPage as number) : 0;
    const plan: KhatmaPlan = {
      id: uid('khatma'),
      startDate: start,
      days: normaliseKhatmaDays(days),
      createdAt: new Date().toISOString(),
      completed: [],
      // Starting from a page he has already reached keeps the first portions real.
      ...(from > 1 ? { page: Math.min(604, from) } : {}),
    };
    await get().updateSettings({ khatma: plan });
  },

  setMemoPlan: async (plan) => {
    await get().updateSettings({ memoPlan: sanitizeMemoPlan(plan) });
  },

  completeKhatmaDay: async (day) => {
    const plan = get().settings.khatma;
    if (!plan || plan.completed.includes(day.day)) return;
    const note = `khatma:${plan.id}:${day.day}`;
    if (!get().quran.some((r) => r.notes === note)) {
      // A page entry on the same day may already have counted part of this
      // portion, so only the pages still unrecorded are written.
      const covered = plan.pageRecord && plan.pageRecord.date === day.date ? plan.pageRecord.to : 0;
      const from = Math.max(day.fromPage, covered + 1);
      const portion = from <= day.toPage ? khatmaPortionRecords({ fromPage: from, toPage: day.toPage }) : [];
      for (const rec of portion) {
        await get().addQuran({
          date: day.date,
          surah: rec.surah,
          ayahStart: rec.ayahStart,
          ayahEnd: rec.ayahEnd,
          pages: rec.pages,
          minutes: 0,
          kind: 'reading',
          notes: note,
        });
      }
    }
    const latest = get().settings.khatma ?? plan;
    await get().updateSettings({
      khatma: { ...latest, completed: [...latest.completed, day.day].sort((a, b) => a - b) },
    });
  },

  unmarkKhatmaDay: async (day) => {
    const plan = get().settings.khatma;
    if (!plan || !plan.completed.includes(day)) return;
    // The mark's own records go with it; a page entry's records stay.
    const note = `khatma:${plan.id}:${day}`;
    const stale = get().quran.filter((r) => r.notes === note).map((r) => r.id);
    if (stale.length > 0) await get().removeQuran(stale);
    await get().updateSettings({ khatma: khatmaUnmarkDay(plan, day) });
  },

  setKhatmaPage: async (page) => {
    const plan = get().settings.khatma;
    if (!plan) return;
    const next = khatmaSetPage(plan, page);
    if (next === plan) return;
    const today = dayKey(new Date());
    const note = khatmaPageNote(plan.id, today);
    // Only the pages this entry crossed, so a marked portion already counted is
    // never counted twice.
    const from = khatmaPageRecordFrom(plan, today);
    const to = next.page ?? 0;
    const stale = get().quran.filter((r) => r.notes === note).map((r) => r.id);
    if (stale.length > 0) await get().removeQuran(stale);
    const patched: KhatmaPlan = { ...next };
    if (to >= from) {
      for (const rec of khatmaPortionRecords({ fromPage: from, toPage: to })) {
        await get().addQuran({
          date: today,
          surah: rec.surah,
          ayahStart: rec.ayahStart,
          ayahEnd: rec.ayahEnd,
          pages: rec.pages,
          minutes: 0,
          kind: 'reading',
          notes: note,
        });
      }
      patched.pageRecord = { date: today, from, to };
    } else {
      delete patched.pageRecord;
    }
    await get().updateSettings({ khatma: patched });
  },

  reachKhatmaPage: async (page) => {
    const plan = get().settings.khatma;
    if (!plan) return;
    // The page entry writes (or removes) today's reading record for the pages it
    // crosses, then the plan is written once with exactly the days that page
    // finishes — fewer days when he corrects the page downwards.
    await get().setKhatmaPage(page);
    const current = get().settings.khatma;
    if (!current) return;
    const next = khatmaReachPage(current, page);
    await get().updateSettings({ khatma: next });
  },

  undoKhatmaPage: async () => {
    const plan = get().settings.khatma;
    if (!plan) return;
    const next = khatmaUndoPage(plan);
    if (next === plan) return;
    const written = plan.pageRecord;
    const patched: KhatmaPlan = { ...next };
    if (written) {
      const note = khatmaPageNote(plan.id, written.date);
      const stale = get().quran.filter((r) => r.notes === note).map((r) => r.id);
      if (stale.length > 0) await get().removeQuran(stale);
      // Pages that are still behind the undone entry stay counted.
      const to = patched.page ?? 0;
      if (to >= written.from) {
        for (const rec of khatmaPortionRecords({ fromPage: written.from, toPage: to })) {
          await get().addQuran({
            date: written.date,
            surah: rec.surah,
            ayahStart: rec.ayahStart,
            ayahEnd: rec.ayahEnd,
            pages: rec.pages,
            minutes: 0,
            kind: 'reading',
            notes: note,
          });
        }
        patched.pageRecord = { date: written.date, from: written.from, to };
      } else {
        delete patched.pageRecord;
      }
    }
    await get().updateSettings({ khatma: patched });
  },

  clearKhatma: async () => {
    await get().updateSettings({ khatma: null });
  },

  startSession: async (contentType, contentRef, startRef) => {
    const now = new Date().toISOString();
    const open = get().session ?? (await findOpenReadingSession(contentType));
    if (canResume(open, contentType, contentRef, now)) {
      // Resume instead of opening a second session for the same reading.
      const merged = resumeSession(open as ReadingSession, {
        contentType,
        contentRef,
        startRef,
        endRef: startRef,
        targetValue: (open as ReadingSession).targetValue,
        achievedValue: (open as ReadingSession).achievedValue,
        startedAt: now,
      });
      await updateReadingSession(merged);
      set({ session: merged });
      return;
    }
    const fresh: ReadingSession = {
      id: uid('sess'),
      contentType,
      contentRef,
      startRef,
      endRef: startRef,
      startedAt: now,
      completedAt: null,
      durationSeconds: 0,
      targetValue: 0,
      achievedValue: 0,
      status: 'open',
      notes: null,
    };
    await insertReadingSession(fresh);
    set({ session: fresh });
  },

  advanceSession: async (endRef, achievedValue) => {
    const current = get().session;
    if (!current) return;
    const next: ReadingSession = {
      ...current,
      endRef,
      achievedValue: Math.max(current.achievedValue, achievedValue),
      status: 'open',
    };
    set({ session: next });
    await updateReadingSession(next);
  },

  finishSession: async (patch = {}) => {
    const current = get().session;
    if (!current) return;
    const done = { ...completeSession(current, new Date().toISOString()), notes: patch.notes ?? current.notes };
    await updateReadingSession(done);
    set({ session: null });
    if (done.contentType === 'quran') {
      const surah = Number(done.contentRef);
      const from = Number(done.startRef.split(':')[1] ?? 1);
      const to = Number(done.endRef.split(':')[1] ?? from);
      await get().addQuran({
        date: dayKey(new Date()),
        surah,
        ayahStart: Math.min(from, to),
        ayahEnd: Math.max(from, to),
        pages: Math.max(0.5, Math.round(((Math.max(from, to) - Math.min(from, to) + 1) / 15) * 10) / 10),
        minutes: Math.max(1, Math.round(done.durationSeconds / 60)),
        kind: 'reading',
        notes: null,
      });
    }
  },

  cancelSession: async () => {
    const current = get().session;
    if (!current) return;
    await deleteReadingSession(current.id);
    set({ session: null });
  },

  loadOpenSession: async (contentType) => {
    const open = await findOpenReadingSession(contentType);
    set({ session: canResume(open, contentType, open?.contentRef ?? '', new Date().toISOString()) ? open : null });
  },

  addMemorization: async (rec) => {
    const record: Memorization = { ...rec, id: uid('hifz'), createdAt: new Date().toISOString() };
    await insertMemorization(record);
    set({ memorization: [record, ...get().memorization] });
  },

  reviewMemorization: async (id, quality) => {
    const existing = get().memorization.find((m) => m.id === id);
    if (!existing) return;
    const gapDays = quality <= 2 ? 1 : quality === 3 ? 3 : quality === 4 ? 7 : 14;
    const today = new Date();
    const next = new Date(today.getTime() + gapDays * 86400000);
    const updated: Memorization = {
      ...existing,
      quality,
      lastReview: dayKey(today),
      nextReview: dayKey(next),
    };
    await updateMemorization(updated);
    set({ memorization: get().memorization.map((m) => (m.id === id ? updated : m)) });
  },

  loadScheduleHistory: async () => {
    set({ scheduleHistory: await listAllScheduleHistory() });
  },

  loadHabitCategories: async () => {
    set({ habitCategories: await listHabitCategories() });
  },

  loadUserOccasions: async () => {
    set({ userOccasions: await listUserOccasions() });
  },

  addUserOccasion: async (o) => {
    await insertUserOccasion({ ...o, id: uid('occ'), confirmation: 'calculated', createdAt: new Date().toISOString() });
    await get().loadUserOccasions();
  },

  setOccasionConfirmation: async (id, confirmed) => {
    await setUserOccasionConfirmation(id, confirmed ? 'confirmed' : 'calculated');
    await get().loadUserOccasions();
  },

  removeUserOccasion: async (id) => {
    await deleteUserOccasion(id);
    await get().loadUserOccasions();
  },

  addHabitCategory: async (c) => {
    const category: HabitCategory = { ...c, id: uid('cat'), createdAt: new Date().toISOString() };
    await insertHabitCategory(category);
    await get().loadHabitCategories();
    return category;
  },

  saveHabitCategory: async (c) => {
    await updateHabitCategory(c);
    await get().loadHabitCategories();
  },

  removeHabitCategory: async (id) => {
    // Habits keep existing; they just lose the link, so no history is touched.
    for (const activity of get().activities.filter((a) => a.categoryId === id)) {
      await dbUpdateActivity({ ...activity, categoryId: null });
    }
    await deleteHabitCategory(id);
    await get().loadHabitCategories();
    set({ activities: (await listActivities()).filter((a) => !a.archived) });
  },

  loadRoutines: async () => {
    const from = dayKey(new Date(Date.now() - 60 * 86400000));
    const to = dayKey(new Date(Date.now() + 86400000));
    const [routines, routineSteps, routineRecords] = await Promise.all([
      listRoutines(),
      listAllRoutineSteps(),
      routineRecordsBetween(from, to),
    ]);
    set({ routines, routineSteps, routineRecords });
  },

  addRoutine: async (r) => {
    const routine: Routine = { ...r, id: uid('rt'), createdAt: new Date().toISOString() };
    await insertRoutine(routine);
    await get().loadRoutines();
    return routine;
  },

  saveRoutine: async (r) => {
    await updateRoutine(r);
    await get().loadRoutines();
  },

  removeRoutine: async (id) => {
    await deleteRoutine(id);
    await get().loadRoutines();
  },

  saveRoutineSteps: async (routineId, activityIds) => {
    await saveRoutineSteps(routineId, activityIds.map((activityId, index) => ({
      id: uid('step'),
      routineId,
      activityId,
      sortOrder: index,
    })));
    await get().loadRoutines();
  },

  setRoutineStatus: async (routineId, date, status) => {
    const existing = get().routineRecords.find((r) => r.routineId === routineId && r.date === date);
    const rec: RoutineRecord = {
      id: existing?.id ?? uid('rr'),
      routineId,
      date,
      status,
      notes: existing?.notes ?? null,
      completedAt: status === 'completed' ? new Date().toISOString() : null,
    };
    await upsertRoutineRecord(rec);
    await get().loadRoutines();
  },

  loadReviews: async () => {
    const from = dayKey(new Date(Date.now() - 30 * 86400000));
    const to = dayKey(new Date(Date.now() + 60 * 86400000));
    set({ reviews: await reviewsDue(from, to) });
  },

  scheduleReview: async (memorizationId, inDays) => {
    const when = new Date();
    when.setDate(when.getDate() + Math.max(0, Math.round(inDays)));
    const at = when.toISOString();
    const review: MemorizationReview = {
      id: uid('rev'),
      memorizationId,
      scheduledAt: at,
      completedAt: null,
      quality: null,
      notes: null,
    };
    await insertMemorizationReview(review);
    const existing = get().memorization.find((m) => m.id === memorizationId);
    if (existing) {
      const updated: Memorization = { ...existing, nextReview: at };
      await updateMemorization(updated);
      set({ memorization: get().memorization.map((m) => (m.id === memorizationId ? updated : m)) });
    }
    await get().loadReviews();
  },

  completeReview: async (reviewId, quality, notes = null) => {
    const at = new Date().toISOString();
    await completeMemorizationReview(reviewId, at, quality, notes);
    const review = get().reviews.find((r) => r.id === reviewId);
    const target = review ? get().memorization.find((m) => m.id === review.memorizationId) : null;
    if (target) {
      // Same spacing rule the manual review uses, so both paths stay consistent.
      const gapDays = quality <= 2 ? 1 : quality === 3 ? 3 : quality === 4 ? 7 : 14;
      const next = new Date();
      next.setDate(next.getDate() + gapDays);
      const updated: Memorization = { ...target, quality, lastReview: at, nextReview: next.toISOString() };
      await updateMemorization(updated);
      set({ memorization: get().memorization.map((m) => (m.id === target.id ? updated : m)) });
      // Keep the plan rolling: completing a revision schedules the next one.
      await insertMemorizationReview({
        id: uid('rev'),
        memorizationId: target.id,
        scheduledAt: next.toISOString(),
        completedAt: null,
        quality: null,
        notes: null,
      });
    }
    await get().loadReviews();
  },

  rescheduleReview: async (reviewId, inDays) => {
    const when = new Date();
    when.setDate(when.getDate() + Math.max(0, Math.round(inDays)));
    await rescheduleMemorizationReview(reviewId, when.toISOString());
    await get().loadReviews();
  },

  dropReview: async (reviewId) => {
    await deleteMemorizationReview(reviewId);
    await get().loadReviews();
  },

  loadHadithReads: async () => {
    const from = dayKey(new Date(Date.now() - 90 * 86400000));
    set({ hadithReads: await listHadithReads(from, dayKey(new Date(Date.now() + 86400000))) });
  },

  markHadithRead: async (hadithId) => {
    const now = new Date().toISOString();
    const rec: HadithRead = { id: uid('hr'), hadithId, readAt: now, notes: null };
    await insertHadithRead(rec);
    await get().loadHadithReads();
    await get().updateSettings({ hadithLastId: hadithId });
    // The Today dashboard keeps reading from the activity engine, so the hadith
    // activity is driven by the real reading count instead of a manual checkbox.
    const daily = get().activities.find((a) => a.key === 'hadith');
    if (daily) {
      const today = dayKey(new Date());
      const count = get().hadithReads.filter((r) => r.readAt.slice(0, 10) === today).length;
      await get().setActivityValue(daily.id, count, { silent: true });
    }
  },

  loadTafsirReads: async () => {
    // Cumulative progress needs every read, so the window starts at the epoch.
    set({ tafsirReads: await listTafsirReads('2000-01-01', dayKey(new Date(Date.now() + 86400000))) });
  },

  markTafsirRead: async (tafsirId, durationSeconds = 0) => {
    const rec: TafsirRead = { id: uid('tr'), tafsirId, readAt: new Date().toISOString(), durationSeconds, notes: null };
    await insertTafsirRead(rec);
    await get().loadTafsirReads();
    await get().updateSettings({ tafsirLastId: tafsirId });
    const daily = get().activities.find((a) => a.key === 'tafsir');
    if (daily) {
      const today = dayKey(new Date());
      const count = get().tafsirReads.filter((r) => r.readAt.slice(0, 10) === today).length;
      await get().setActivityValue(daily.id, count, { silent: true });
    }
  },

  editMemorization: async (id, patch) => {
    const existing = get().memorization.find((m) => m.id === id);
    if (!existing) return;
    const updated: Memorization = { ...existing, ...patch };
    await updateMemorization(updated);
    set({ memorization: get().memorization.map((m) => (m.id === id ? updated : m)) });
    await get().loadReviews();
  },

  removeMemorization: async (id) => {
    await deleteMemorization(id);
    set({ memorization: get().memorization.filter((m) => m.id !== id) });
  },

  addActivity: async (a) => {
    const activity: Activity = { ...a, id: uid('act'), createdAt: new Date().toISOString() };
    await dbInsertActivity(activity);
    set({ activities: [...get().activities, activity] });
    return activity;
  },

  saveActivity: async (a) => {
    const clean = { ...a, target: normalizeTarget(a.target) };
    const previous = get().activities.find((x) => x.id === a.id) ?? null;
    const scheduleChanged =
      !!previous &&
      ((previous.scheduleConfig ?? null) !== (clean.scheduleConfig ?? null) ||
        previous.target !== clean.target ||
        (previous.targetPeriod ?? 'day') !== (clean.targetPeriod ?? 'day'));
    await dbUpdateActivity(clean);
    if (scheduleChanged) {
      await recordScheduleChange({
        id: uid('sch'),
        activityId: clean.id,
        scheduleConfig: clean.scheduleConfig ?? null,
        targetValue: clean.target,
        targetPeriod: clean.targetPeriod ?? 'day',
        effectiveFrom: dayKey(new Date()),
        effectiveUntil: null,
      });
      await get().loadScheduleHistory();
    }
    set({ activities: get().activities.map((x) => (x.id === a.id ? a : x)) });
  },

  reorderActivities: async (ids) => {
    const { activities } = get();
    const byId = new Map(activities.map((a) => [a.id, a]));
    const head = ids.map((id) => byId.get(id)).filter((a): a is Activity => !!a);
    const tail = activities.filter((a) => !ids.includes(a.id));
    const next = [...head, ...tail].map((a, i) => ({ ...a, sortOrder: i }));
    set({ activities: next });
    for (const a of next) {
      const old = byId.get(a.id);
      if (!old || old.sortOrder !== a.sortOrder) await dbUpdateActivity(a);
    }
  },

  archiveActivity: async (id) => {
    await dbArchiveActivity(id);
    const activities = (await listActivities()).filter((a) => !a.archived);
    set({ activities, reminders: await listReminders() });
  },

  loadReminders: async () => {
    set({ reminders: await listReminders() });
  },

  saveReminder: async (r) => {
    await upsertReminder(r);
    const reminders = await listReminders();
    set({ reminders });
    rescheduleAll(get().settings, reminders, get().activities, get().routines).catch((e) => {
      useStore.setState({ writeError: writeFailureMessage(e) });
    });
  },

  removeReminder: async (id) => {
    await deleteReminder(id);
    const reminders = await listReminders();
    set({ reminders });
    rescheduleAll(get().settings, reminders, get().activities, get().routines).catch((e) => {
      useStore.setState({ writeError: writeFailureMessage(e) });
    });
  },

  undoLast: async () => {
    const action = get().undo;
    if (!action) return;
    set({ undo: null, suppressUndo: true });
    try {
      await action.revert();
    } finally {
      set({ undo: null, suppressUndo: false });
    }
  },

  dismissUndo: () => set({ undo: null }),

  toggleBookmark: async (contentType, reference) => {
    const { bookmarks } = get();
    const existing = bookmarks.find((b) => b.contentType === contentType && b.reference === reference);
    if (existing) {
      await deleteBookmark(existing.id);
      set({ bookmarks: bookmarks.filter((b) => b.id !== existing.id) });
      return;
    }
    const bm: Bookmark = { id: uid('bm'), contentType, reference, notes: null, createdAt: new Date().toISOString(), collectionId: null };
    await insertBookmark(bm);
    set({ bookmarks: [bm, ...bookmarks] });
  },

  setBookmarkNotes: async (id, notes) => {
    const clean = notes.trim() ? notes : null;
    await updateBookmarkNotes(id, clean);
    set({ bookmarks: get().bookmarks.map((b) => (b.id === id ? { ...b, notes: clean } : b)) });
  },

  setTasbeehCount: async (phraseId, count, target) => {
    const { dhikr, date, activities, records } = get();
    const key = `tasbeeh_${phraseId}`;
    const existing = dhikr[key];
    const rec: DhikrSession = {
      id: existing?.id ?? uid('dhikr'),
      dhikrId: key,
      date,
      count,
      target,
      completedAt: count >= target ? existing?.completedAt ?? new Date().toISOString() : null,
    };
    const nextDhikr = { ...dhikr, [key]: rec };
    set({ dhikr: nextDhikr });
    await upsertDhikr(rec);

    // The daily dhikr activity follows the sum of today's tasbeeh sessions.
    const daily = activities.find((a) => a.key === 'dhikr');
    if (!daily) return;
    const total = Object.values(nextDhikr)
      .filter((d) => d.dhikrId.startsWith('tasbeeh_'))
      .reduce((sum, d) => sum + d.count, 0);
    const base = dayRecordFor(daily, date, records[daily.id]);
    const dayRec: DailyRecord = {
      ...base,
      value: total,
      target: daily.target,
      completed: total >= daily.target,
      completedAt: total >= daily.target ? base.completedAt ?? new Date().toISOString() : null,
    };
    set({ records: { ...get().records, [daily.id]: dayRec } });
    await upsertDaily(dayRec);
  },

  addCustomDhikr: async (text, target) => {
    const rec: CustomDhikr = {
      id: uid('cdh'),
      text: text.trim(),
      target: Math.max(1, Math.round(target) || 33),
      createdAt: new Date().toISOString(),
    };
    await dbInsertCustomDhikrSafe(rec);
    set({ customDhikr: await listCustomDhikr() });
    return rec;
  },

  removeCustomDhikr: async (id) => {
    await dbDeleteCustomDhikrSafe(id);
    const dhikr = { ...get().dhikr };
    delete dhikr[`tasbeeh_${id}`];
    set({ customDhikr: await listCustomDhikr(), dhikr });
  },

  tasbeehWeek: async (days = 7) => {
    const today = get().date;
    const from = dayKey(addDays(new Date(), -(days - 1)));
    const rows = await dhikrBetween(from, today);
    const totals = new Map<string, number>();
    for (let i = 0; i < days; i += 1) totals.set(dayKey(addDays(new Date(), -(days - 1 - i))), 0);
    for (const r of rows) {
      if (!r.dhikrId.startsWith('tasbeeh_')) continue;
      totals.set(r.date, (totals.get(r.date) ?? 0) + r.count);
    }
    return [...totals.entries()].map(([date, total]) => ({ date, total }));
  },

  eraseAll: async () => {
    // A queued write from before the erase would put an old row back afterwards.
    pendingWrites = [];
    await resetDatabase();
    set({ records: {}, prayers: {}, dhikr: {}, fasting: null, activities: [], settings: DEFAULT_SETTINGS, writeError: null });
    await get().init();
  },
}));

export function useSettings<T>(selector: (s: Settings) => T): T {
  return useStore((s) => selector(s.settings));
}

/**
 * Past days keep the activities and targets that were in force when they happened:
 * editing a habit or switching one off must never rewrite history.
 */
async function freezeDaySnapshot(date: string): Promise<void> {
  const todayKey = dayKey(new Date());
  if (date >= todayKey) return; // today stays live until it is over
  try {
    const { activities, settings } = useStore.getState();
    const day = new Date(`${date}T12:00:00`);
    const rows = activities
      .filter((a) => activityDue(a, day, settings.hijriOffset, settings))
      .map((a) => ({
        date,
        activityId: a.id,
        category: a.category,
        key: a.key ?? null,
        titleAr: a.titleAr,
        titleEn: a.titleEn,
        target: a.target,
      }));
    await freezeDay(date, rows);
  } catch {
    // history freezing is best effort; never block loading a day
  }
}

/**
 * Freeze the recent past once, so history is stable even for days never opened.
 * Only the days not covered by the stored mark are visited: the first launch does
 * the 45-day walk, later launches do one or none.
 */
async function backfillSnapshots(days: number, through: string | null): Promise<void> {
  const today = dayKey();
  const pending = daysToBackfill({ through, today, days });
  if (!pending.length) return;
  try {
    for (const key of pending) await freezeDaySnapshot(key);
    await saveSettingsPatch({ snapshotThrough: today });
    useStore.setState({ settings: { ...useStore.getState().settings, snapshotThrough: today } });
  } catch {
    // history freezing is best effort; never block the app on it
  }
}
