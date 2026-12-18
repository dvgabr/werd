import type { Activity, Settings } from '../types';
import { adhkarByGroup } from '../data/content';

function base(
  key: string,
  category: Activity['category'],
  titleAr: string,
  titleEn: string,
  tracking: Activity['tracking'],
  target: number,
  sortOrder: number,
  extra: Partial<Activity> = {},
): Activity {
  return {
    id: `act_${key}`,
    key,
    category,
    titleAr,
    titleEn,
    descAr: null,
    descEn: null,
    tracking,
    target,
    unitAr: null,
    unitEn: null,
    frequency: 'daily',
    days: null,
    icon: null,
    sortOrder,
    enabled: true,
    archived: false,
    createdAt: new Date().toISOString(),
    ...extra,
  };
}

export function defaultActivities(settings: Settings): Activity[] {
  const morningCount = adhkarByGroup('morning').length;
  const eveningCount = adhkarByGroup('evening').length;
  const afterCount = adhkarByGroup('after').length;
  return [
    // One activity per rawatib position, so each can be tracked on its own
    // (Stage 5). The counts follow the commonly described form and the screen
    // notes that they differ between schools.
    base('rawatib_fajr', 'sunnah', 'راتبة الفجر', 'Rawatib of Fajr', 'boolean', 1, 10, {
      descAr: 'ركعتان قبل فريضة الفجر',
      descEn: 'Two rakʿahs before Fajr',
      verification: 'sunnah_muakkadah',
    }),
    base('rawatib_dhuhr_before', 'sunnah', 'راتبة الظهر القبلية', 'Rawatib before Dhuhr', 'boolean', 1, 10.1, {
      descAr: 'أربع ركعات قبل فريضة الظهر (أو ركعتان)',
      descEn: 'Four rakʿahs before Dhuhr (or two)',
      verification: 'sunnah',
    }),
    base('rawatib_dhuhr_after', 'sunnah', 'راتبة الظهر البعدية', 'Rawatib after Dhuhr', 'boolean', 1, 10.2, {
      descAr: 'ركعتان بعد فريضة الظهر',
      descEn: 'Two rakʿahs after Dhuhr',
      verification: 'sunnah_muakkadah',
    }),
    base('rawatib_maghrib_after', 'sunnah', 'راتبة المغرب', 'Rawatib of Maghrib', 'boolean', 1, 10.3, {
      descAr: 'ركعتان بعد فريضة المغرب',
      descEn: 'Two rakʿahs after Maghrib',
      verification: 'sunnah_muakkadah',
    }),
    base('rawatib_isha_after', 'sunnah', 'راتبة العشاء', 'Rawatib of Isha', 'boolean', 1, 10.4, {
      descAr: 'ركعتان بعد فريضة العشاء',
      descEn: 'Two rakʿahs after Isha',
      verification: 'sunnah_muakkadah',
    }),
    base('witr', 'sunnah', 'الوتر', 'Witr', 'boolean', 1, 11, {
      descAr: 'ختام صلاة الليل',
      descEn: 'The odd prayer that closes the night',
    }),
    base('duha', 'sunnah', 'الضحى', 'Duha', 'boolean', 1, 12, {
      descAr: 'ركعتان أو أكثر بعد ارتفاع الشمس',
      descEn: 'Two or more rakʿahs after sunrise',
    }),
    base('qiyam', 'sunnah', 'قيام الليل', 'Night prayer', 'boolean', 1, 13, {
      descAr: 'ما تيسر من الليل',
      descEn: 'Whatever is easy of the night prayer',
    }),
    // Tarawih is the night prayer of Ramadan, so it exists all year in the data
    // and is shown only while the Hijri month is Ramadan.
    base('tarawih', 'sunnah', 'التراويح', 'Tarawih', 'boolean', 1, 13.5, {
      descAr: 'قيام رمضان بعد العشاء',
      descEn: 'The night prayer of Ramadan, after Isha',
    }),
    // Morning and evening are two counters now, so each keeps its own progress.
    // The morning one keeps its old key so what he already counted stays his.
    base('adhkar_morning', 'adhkar', 'أذكار الصباح', 'Morning adhkar', 'counter', morningCount, 20, {
      unitAr: 'ذكر',
      unitEn: 'adhkar',
    }),
    base('adhkar_evening', 'adhkar', 'أذكار المساء', 'Evening adhkar', 'counter', eveningCount, 20.5, {
      unitAr: 'ذكر',
      unitEn: 'adhkar',
    }),
    base('adhkar_after', 'adhkar', 'أذكار بعد الصلاة', 'After-prayer adhkar', 'counter', afterCount, 21, {
      unitAr: 'ذكر',
      unitEn: 'adhkar',
    }),
    base('quran_wird', 'quran', 'ورد القرآن', 'Quran portion', 'counter', settings.quranGoal, 30, {
      unitAr: 'صفحة',
      unitEn: 'pages',
    }),
    base('kahf', 'quran', 'سورة الكهف', 'Surat Al-Kahf', 'boolean', 1, 30.5, {
      frequency: 'weekly',
      descAr: 'تُقرأ يوم الجمعة',
      descEn: 'Read on Friday',
    }),
    base('hadith', 'hadith', 'ورد الحديث', 'Hadith portion', 'boolean', 1, 31),
    base('tafsir', 'tafsir', 'التفسير', 'Tafsir', 'boolean', 1, 32),
    base('dhikr', 'dhikr', 'الذكر اليومي', 'Daily dhikr', 'counter', settings.dailyDhikrTarget, 33, {
      unitAr: 'مرة',
      unitEn: 'times',
    }),
    base('fasting', 'fasting', 'صوم النافلة', 'Voluntary fast', 'boolean', 1, 40),
  ];
}

/**
 * The default activities that are not in the database yet.
 *
 * `seedIfEmpty` used to seed only when the table was completely empty, but an
 * earlier migration already inserted the five rawatib positions. That made a
 * fresh install (and an upgrade from an older release) keep only those rows and
 * silently lose witr, duha, the night prayer, the Quran portion, the daily dhikr
 * and the rest. Identity is checked by both id and key so a renamed/legacy row
 * with the same key is respected, and an archived row still counts as present:
 * the user hid it on purpose and it must not come back.
 */
export function missingDefaults(settings: Settings, existing: Pick<Activity, 'id' | 'key'>[]): Activity[] {
  const ids = new Set(existing.map((a) => a.id));
  const keys = new Set(existing.map((a) => a.key).filter((k): k is string => Boolean(k)));
  return defaultActivities(settings).filter((a) => !ids.has(a.id) && !(a.key && keys.has(a.key)));
}
