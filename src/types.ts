export type Lang = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';

export type MethodKey =
  | 'egyptian'
  | 'mwl'
  | 'ummAlQura'
  | 'dubai'
  | 'moonsighting'
  | 'isna'
  | 'kuwait'
  | 'qatar'
  | 'singapore'
  | 'turkey'
  | 'tehran';

export type Madhab = 'shafi' | 'hanafi';
export type HighLat = 'none' | 'middleOfNight' | 'seventhOfNight' | 'angleBased';

/** What happens when the tasbeeh count lands exactly on its target. */
export type TasbeehCompletion = 'both' | 'vibrate' | 'sound' | 'off';

/** Which completion sound the counter plays: all bundled, all offline. */
export type TasbeehCompletionSound = 'complete' | 'bell' | 'chime' | 'soft';

/** Which vibration pattern the counter uses when the count is complete. */
export type TasbeehCompletionVibe = 'long' | 'success' | 'strong' | 'double';

/** Text alignment inside reader cards (adhkar, tafsir). */
export type ReaderAlign = 'left' | 'center' | 'right';

export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type PrayerStatus = 'none' | 'ontime' | 'late' | 'missed';

export type Category =
  | 'prayer'
  | 'sunnah'
  | 'adhkar'
  | 'quran'
  | 'hadith'
  | 'tafsir'
  | 'dhikr'
  | 'fasting'
  | 'habit'
  | 'learning';

export type TrackingType = 'boolean' | 'counter' | 'duration' | 'quantity' | 'checklist' | 'percent';
export type Frequency = 'daily' | 'weekly' | 'days';

/** How firmly a practice is established, so the UI never calls a habit a Sunnah (Stage 4 §1.1). */
export type Verification = 'sunnah_muakkadah' | 'sunnah' | 'mustahabb' | 'personal';
/** Whether the target applies per day, per week or per month (Stage 4 §2.3). */
export type TargetPeriod = 'day' | 'week' | 'month';
export type ScheduleKind = 'daily' | 'weekdays' | 'monthDays' | 'weeklyTarget' | 'monthlyTarget' | 'once';

export type HabitSchedule = {
  kind: ScheduleKind;
  /** 0 = Sunday, for `weekdays`. */
  weekdays?: number[];
  /** 1..31, for `monthDays`. */
  monthDays?: number[];
  perWeek?: number;
  perMonth?: number;
  /** ISO day for `once`. */
  date?: string;
};

export interface HabitCategory {
  id: string;
  nameAr: string;
  nameEn: string;
  descAr: string | null;
  descEn: string | null;
  icon: string | null;
  color: string | null;
  sortOrder: number;
  createdAt: string;
}

/** One change of schedule or target, kept so old days keep their meaning (Stage 4 §10). */
export interface ScheduleHistoryEntry {
  id: string;
  activityId: string;
  scheduleConfig: string | null;
  targetValue: number;
  targetPeriod: TargetPeriod;
  effectiveFrom: string;
  effectiveUntil: string | null;
}

export interface Routine {
  id: string;
  nameAr: string;
  nameEn: string;
  descAr: string | null;
  descEn: string | null;
  icon: string | null;
  preferredTime: string | null;
  reminderTime: string | null;
  /** Comma separated weekday numbers, null means every day. */
  activeDays: string | null;
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface RoutineStep {
  id: string;
  routineId: string;
  activityId: string;
  sortOrder: number;
}

export type RoutineStatus = 'open' | 'completed' | 'partial';
export interface RoutineRecord {
  id: string;
  routineId: string;
  date: string;
  status: RoutineStatus;
  notes: string | null;
  completedAt: string | null;
}

export interface IslamicEvent {
  id: string;
  titleAr: string;
  titleEn: string;
  hijriMonth: number;
  hijriDay: number;
  eventType: string;
  source: string;
  /** `calculated` until a local sighting is confirmed; never claim otherwise. */
  confirmation: 'calculated' | 'confirmed';
  createdAt: string;
}

export interface Settings {
  lang: Lang;
  theme: ThemeMode;
  onboarded: boolean;
  firstName: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  useGps: boolean;
  method: MethodKey;
  madhab: Madhab;
  highLat: HighLat;
  hijriOffset: number;
  notifications: boolean;
  notifAsked: boolean;
  /** Diagnostics: what the OS holds after the last schedule run (Stage 6 §9). */
  notifScheduledCount: number;
  /** ISO time of the last schedule run, so the screen can say when it last synced reminders. */
  notifLastRun: string | null;
  /** Reminders the last run wanted but the OS ceiling did not allow (Stage 6 §9). */
  notifSkipped: number;
  /** Last successful push to the cloud (Stage 6 Phase B), or null if never. */
  syncLastAt: string | null;
  /** Where the last pull stopped, so the next one continues instead of re-reading everything. */
  syncCursor: string | null;
  syncLastError: string | null;
  /** Last day whose activity snapshot was frozen, so startup only does the new days. */
  snapshotThrough: string | null;
  /** UTC offset in minutes when reminders were last planned, so a change of zone is noticed. */
  tzOffsetMinutes: number | null;
  /** Cloud backup: frequency and the last successful upload (Stage 6 Phase C). */
  backupFrequency: 'off' | 'daily' | 'weekly';
  backupLastAt: string | null;
  /** Last automatic backup failure, shown in the backup screen. Null when the last run worked. */
  backupLastError: string | null;
  prayerReminders: boolean;
  /** A salawat reminder shortly after each of the five prayers. */
  salawatReminders: boolean;
  /** One Friday reminder to read Surat Al-Kahf. */
  kahfReminder: boolean;
  adhkarReminders: boolean;
  wirdReminder: boolean;
  beforePrayerReminder: boolean;
  dailySummary: boolean;
  fastingReminder: boolean;
  quietStart: string;
  quietEnd: string;
  quranGoal: number;
  /** Generated personal khatma shown on the Quran screen. */
  khatma: KhatmaPlan | null;
  /** The memorisation plan he follows: study days, portion, and where he is. */
  memoPlan: {
    startDate: string;
    daysPerWeek: number;
    unit: 'quarter' | 'half' | 'page' | 'twoPages' | 'hizb';
    surah: number;
    fromAyah: number;
    /** How the day's portion is chosen: by page portion or by a count of ayat. */
    mode?: 'portion' | 'ayahs';
    /** Ayat a day when `mode` is `ayahs`. */
    ayahsPerDay?: number;
  } | null;
  /** Reading-screen text size in points. */
  quranFontSize: number;
  /** Multiplier applied to the ayah font size in the reader (Stage 3 §1.3). */
  quranLineHeight: number;
  /** Reader palette: paper (app theme), sepia, or night. */
  quranReadingTheme: 'paper' | 'sepia' | 'night';
  lastTasbeehId: string;
  quranUnit: 'pages' | 'verses';
  /** UI typeface chosen in Settings → Fonts. */
  fontFamily: 'plex' | 'cairo' | 'amiri' | 'aref';
  /** Typeface used for Quran text, kept separate so diacritics stay intact. */
  quranFont: 'hafs' | 'amiriQuran';
  /** Tasbeeh feedback: vibration, sound, and counting in rounds. */
  tasbeehHaptics: boolean;
  tasbeehSound: boolean;
  tasbeehRounds: boolean;
  /** Feedback when a round lands exactly on the target. */
  tasbeehCompletion: TasbeehCompletion;
  /** The chosen completion sound and vibration pattern. */
  tasbeehCompletionSound: TasbeehCompletionSound;
  tasbeehCompletionVibe: TasbeehCompletionVibe;
  /** Adhkar reader: text size in points and touch/sound feedback. */
  adhkarFontSize: number;
  adhkarHaptics: boolean;
  adhkarSound: boolean;
  /** What happens when an invocation reaches its count. */
  adhkarCompletion: TasbeehCompletion;
  /** When the dhikr feedback fires: on every tap, or only when the count is done. */
  adhkarFeedbackWhen: 'each' | 'complete';
  /** How the invocation text is aligned inside its card. */
  adhkarAlign: ReaderAlign;
  /** Tafsir reader: commentary size in points and text alignment. */
  tafsirFontSize: number;
  tafsirAlign: ReaderAlign | 'justify';
  tafsirSpacing: 'normal' | 'wide';
  /** Where he stopped in each hadith book, and which hadith he has opened. */
  hadithReading: Record<string, { opened: number[]; section: number; index: number }>;
  /** Whether the one-time swipe tip in the hadith reader has been shown yet. */
  hadithSwipeHint: boolean;
  /** One reading size and alignment for every reader in the app. */
  readerFontSize: number;
  readerAlign: ReaderAlign;
  /** Show the running total and round under the counter. */
  tasbeehShowTotal: boolean;
  /** Hadith module: how many hadith a day, and where the user stopped (Stage 3 §3.2/3.4). */
  hadithDailyTarget: number;
  hadithLastId: string | null;
  tafsirDailyTarget: number;
  /** Tafsir ayah the user read last, so reading can continue where it stopped. */
  tafsirLastId: string | null;
  /** Selected full-Quran tafsir source id (one of the eight bundled sources). */
  tafsirSource: string;
  dailyDhikrTarget: number;
}

export interface Activity {
  id: string;
  key: string | null;
  category: Category;
  titleAr: string;
  titleEn: string;
  descAr: string | null;
  descEn: string | null;
  tracking: TrackingType;
  target: number;
  unitAr: string | null;
  unitEn: string | null;
  frequency: Frequency;
  days: string | null;
  icon: string | null;
  sortOrder: number;
  enabled: boolean;
  archived: boolean;
  createdAt: string;
  /** Stage 4 additions: categories, provenance, richer schedules. Optional so older rows keep working. */
  categoryId?: string | null;
  color?: string | null;
  verification?: Verification;
  scheduleConfig?: string | null;
  /** JSON array of checklist steps for `checklist` tracking. */
  checklist?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  paused?: boolean;
  targetPeriod?: TargetPeriod;
  updatedAt?: string | null;
}

export interface DailyRecord {
  id: string;
  activityId: string;
  date: string;
  value: number;
  target: number;
  completed: boolean;
  completedAt: string | null;
  notes: string | null;
}

export interface PrayerRecord {
  id: string;
  prayer: PrayerKey;
  date: string;
  scheduled: string | null;
  actual: string | null;
  status: PrayerStatus;
  congregation: boolean | null;
  notes: string | null;
}

export interface QuranRecord {
  id: string;
  date: string;
  surah: number;
  ayahStart: number;
  ayahEnd: number;
  pages: number;
  minutes: number;
  kind: 'reading' | 'memorization' | 'revision';
  notes: string | null;
}

/** A personal plan to finish the Quran in a fixed number of days. */
export interface KhatmaPlan {
  id: string;
  /** ISO day the first portion belongs to. */
  startDate: string;
  /** Number of days the 604 pages are split across. */
  days: number;
  createdAt: string;
  /** 1-based day numbers already completed. */
  completed: number[];
  /** Highest page the reader entered as reached. Older plans have none. */
  page?: number;
  /** The entered page before the last entry, so that entry can be undone. */
  previousPage?: number;
  /**
   * The reading records a page entry wrote for a day, so a second entry on the
   * same day replaces them and an undo can take them back without touching the
   * records a marked day wrote.
   */
  pageRecord?: { date: string; from: number; to: number };
}

export interface Memorization {
  id: string;
  surah: number;
  ayahStart: number;
  ayahEnd: number;
  kind: 'new' | 'revision';
  quality: number | null;
  lastReview: string | null;
  nextReview: string | null;
  createdAt: string;
  /** Session detail (Stage 3 §2.2). */
  notes: string | null;
  difficulty: 'easy' | 'medium' | 'hard' | null;
  durationMinutes: number;
  /** New memorization, revision, or a comprehensive review. */
  type: 'new' | 'revision' | 'comprehensive';
}

export interface DhikrSession {
  id: string;
  dhikrId: string;
  date: string;
  count: number;
  target: number;
  completedAt: string | null;
}

export interface CustomDhikr {
  id: string;
  text: string;
  target: number;
  createdAt: string;
}

export type FastingStatus = 'planned' | 'completed' | 'cancelled';
export interface FastingRecord {
  id: string;
  date: string;
  type: string;
  planned: boolean;
  completed: boolean;
  notes: string | null;
  /** Stage 4: an explicit status, so a planned fast that was cancelled is not "missed". */
  status?: FastingStatus;
  startedAt?: string | null;
  endedAt?: string | null;
}

export type ReminderKind = 'activity' | 'routine' | 'fasting';
export interface Reminder {
  id: string;
  activityId: string;
  time: string;
  days: string | null;
  enabled: boolean;
  /** Stage 4: what the reminder is about, and how many days before the event. */
  kind?: ReminderKind;
  routineId?: string | null;
  offsetDays?: number;
}

export interface UndoAction {
  id: string;
  message: string;
  revert: () => Promise<void>;
}

export interface Bookmark {
  id: string;
  contentType: string;
  reference: string;
  notes: string | null;
  createdAt: string;
  /** Optional bookmark collection (Stage 3 §1.4). */
  collectionId: string | null;
}

/* ------------------------------ Stage 3 additions ------------------------------ */

export type ContentType = 'quran' | 'memorization' | 'revision' | 'hadith' | 'tafsir';
export type SessionStatus = 'open' | 'paused' | 'completed';

/** One reading session, shared by every content type (see Stage 3 §5). */
export interface ReadingSession {
  id: string;
  contentType: ContentType;
  /** Surah number, hadith id, tafsir id — whatever the content type points at. */
  contentRef: string;
  startRef: string;
  endRef: string;
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number;
  targetValue: number;
  achievedValue: number;
  status: SessionStatus;
  notes: string | null;
}

export interface MemorizationReview {
  id: string;
  memorizationId: string;
  scheduledAt: string;
  completedAt: string | null;
  quality: number | null;
  notes: string | null;
}

export interface HadithRead {
  id: string;
  hadithId: string;
  readAt: string;
  notes: string | null;
}

export interface TafsirRead {
  id: string;
  tafsirId: string;
  readAt: string;
  durationSeconds: number;
  notes: string | null;
}

export interface BookmarkCollection {
  id: string;
  name: string;
  createdAt: string;
}
