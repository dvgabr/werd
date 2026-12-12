import { addDays, dayKey } from './format';
import { dhikrBetween, fastingBetween, prayersBetween, quranBetween, recordsBetween } from '../db/repositories';
import type { Lang, PrayerKey, PrayerRecord } from '../types';

const PRAYERS: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const NAMES: Record<Lang, Record<string, string>> = {
  ar: { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' },
  en: { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' },
};

const TEXT = {
  ar: {
    title: 'تقرير ورد',
    period: (days: number, from: string, to: string) => `الفترة: آخر ${days} يوم (${from} إلى ${to})`,
    prayers: 'الصلوات',
    total: '  إجمالي المسجل',
    split: (o: number, l: number, m: number) => `  في وقتها ${o} · متأخرة ${l} · فائتة ${m}`,
    perPrayer: (name: string, o: number, l: number, m: number) => `  ${name}: في وقتها ${o} · متأخرة ${l} · فائتة ${m}`,
    activities: 'الأنشطة والعادات',
    records: '  سجلات مسجلة',
    completed: '  أنشطة مكتملة',
    quran: 'القرآن',
    pages: '  صفحات مقروءة',
    sessions: '  جلسات',
    dhikr: 'الأذكار والذكر',
    dhikrTotal: '  إجمالي عدد الذكر',
    dhikrDone: '  أذكار مكتملة',
    fasting: 'الصيام',
    fasted: '  أيام صيام',
    planned: '  أيام مخططة',
  },
  en: {
    title: 'Ward report',
    period: (days: number, from: string, to: string) => `Period: last ${days} days (${from} to ${to})`,
    prayers: 'Prayers',
    total: '  Logged',
    split: (o: number, l: number, m: number) => `  On time ${o} · Late ${l} · Missed ${m}`,
    perPrayer: (name: string, o: number, l: number, m: number) => `  ${name}: on time ${o} · late ${l} · missed ${m}`,
    activities: 'Activities and habits',
    records: '  Records saved',
    completed: '  Activities completed',
    quran: 'Quran',
    pages: '  Pages read',
    sessions: '  Sessions',
    dhikr: 'Adhkar and dhikr',
    dhikrTotal: '  Total dhikr count',
    dhikrDone: '  Adhkar completed',
    fasting: 'Fasting',
    fasted: '  Days fasted',
    planned: '  Days planned',
  },
} as const;

function line(label: string, value: string | number): string {
  return `${label}: ${value}`;
}

/** Plain-text summary of the user's own records, ready to save or share. */
export async function buildStatsReport(days = 30, lang: Lang = 'ar'): Promise<string> {
  const tx = TEXT[lang];
  const today = new Date();
  const to = dayKey(today);
  const from = dayKey(addDays(today, -(days - 1)));
  const [records, prayers, quran, dhikr, fasting] = await Promise.all([
    recordsBetween(from, to),
    prayersBetween(from, to),
    quranBetween(from, to),
    dhikrBetween(from, to),
    fastingBetween(from, to),
  ]);

  const counted = (p: PrayerRecord[]) => {
    const ontime = p.filter((x) => x.status === 'ontime').length;
    const late = p.filter((x) => x.status === 'late').length;
    const missed = p.filter((x) => x.status === 'missed').length;
    return { ontime, late, missed };
  };
  const overall = counted(prayers);
  const perPrayer = PRAYERS.map((k) => {
    const c = counted(prayers.filter((p) => p.prayer === k));
    return tx.perPrayer(NAMES[lang][k], c.ontime, c.late, c.missed);
  });

  const pages = Math.round(quran.reduce((s, q) => s + (q.pages || 0), 0) * 10) / 10;
  const dhikrCount = dhikr.reduce((s, d) => s + d.count, 0);
  const fasted = fasting.filter((f) => f.completed).length;

  return [
    tx.title,
    tx.period(days, from, to),
    '',
    tx.prayers,
    line(tx.total, prayers.length),
    tx.split(overall.ontime, overall.late, overall.missed),
    ...perPrayer,
    '',
    tx.activities,
    line(tx.records, records.length),
    line(tx.completed, records.filter((r) => r.completed).length),
    '',
    tx.quran,
    line(tx.pages, pages),
    line(tx.sessions, quran.length),
    '',
    tx.dhikr,
    line(tx.dhikrTotal, dhikrCount),
    line(tx.dhikrDone, dhikr.filter((d) => d.target > 0 && d.count >= d.target).length),
    '',
    tx.fasting,
    line(tx.fasted, fasted),
    line(tx.planned, fasting.filter((f) => f.planned).length),
  ].join('\n');
}
