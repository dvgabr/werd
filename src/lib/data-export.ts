/**
 * A readable summary of what the app holds (Stage 6 §3, §6: export personal data).
 *
 * The JSON backup is the complete, restorable copy. This is the human answer to
 * "what do you have about me", built only from the user's own rows: no bundled
 * religious content is included, and nothing is sent anywhere to produce it.
 */
import { USER_TABLES, type UserTable } from '../db/tables';

export type ExportTables = Record<string, Record<string, unknown>[]>;

const TABLE_LABELS: Partial<Record<UserTable, { ar: string; en: string }>> = {
  daily_records: { ar: 'سجلات الأنشطة اليومية', en: 'Daily activity records' },
  prayer_records: { ar: 'سجلات الصلوات', en: 'Prayer records' },
  quran_records: { ar: 'سجلات قراءة القرآن', en: 'Quran reading records' },
  dhikr_sessions: { ar: 'جلسات الذكر', en: 'Dhikr sessions' },
  fasting_records: { ar: 'سجلات الصيام', en: 'Fasting records' },
  reading_sessions: { ar: 'جلسات القراءة', en: 'Reading sessions' },
  memorization: { ar: 'خطة الحفظ', en: 'Memorization plan' },
  memorization_reviews: { ar: 'مراجعات الحفظ', en: 'Memorization reviews' },
  hadith_reads: { ar: 'قراءات الحديث', en: 'Hadith reads' },
  tafsir_reads: { ar: 'قراءات التفسير', en: 'Tafsir reads' },
  bookmarks: { ar: 'المفضلة', en: 'Bookmarks' },
  activities: { ar: 'الأنشطة والعادات', en: 'Activities and habits' },
  routines: { ar: 'الروتين', en: 'Routines' },
  reminders: { ar: 'التذكيرات', en: 'Reminders' },
  custom_dhikr: { ar: 'أذكار أضفتها', en: 'Custom adhkar' },
  islamic_events: { ar: 'المناسبات', en: 'Occasions' },
  settings: { ar: 'الإعدادات', en: 'Settings' },
};

export function tableLabel(table: string, lang: 'ar' | 'en'): string {
  const label = TABLE_LABELS[table as UserTable];
  if (label) return label[lang];
  return table;
}

export type DataSummary = {
  total: number;
  lines: { table: string; label: string; count: number }[];
  firstDate: string | null;
  lastDate: string | null;
};

/** Only counts and the date span: the summary itself carries no personal content. */
export function summarizeData(tables: ExportTables, lang: 'ar' | 'en'): DataSummary {
  const lines: { table: string; label: string; count: number }[] = [];
  let total = 0;
  let firstDate: string | null = null;
  let lastDate: string | null = null;
  for (const table of USER_TABLES) {
    const rows = tables[table] ?? [];
    if (!rows.length) continue;
    lines.push({ table, label: tableLabel(table, lang), count: rows.length });
    total += rows.length;
    if (table === 'settings') continue;
    for (const row of rows) {
      const date = typeof row.date === 'string' ? row.date : typeof row.started_at === 'string' ? row.started_at.slice(0, 10) : null;
      if (!date) continue;
      if (!firstDate || date < firstDate) firstDate = date;
      if (!lastDate || date > lastDate) lastDate = date;
    }
  }
  return { total, lines, firstDate, lastDate };
}

export function renderDataReport(summary: DataSummary, lang: 'ar' | 'en'): string {
  const head = lang === 'ar' ? 'بيانات ورد عندك' : 'Your Ward data';
  const span =
    summary.firstDate && summary.lastDate
      ? lang === 'ar'
        ? `من ${summary.firstDate} إلى ${summary.lastDate}`
        : `${summary.firstDate} to ${summary.lastDate}`
      : lang === 'ar'
        ? 'مفيش تواريخ مسجلة'
        : 'no recorded dates';
  const body = summary.lines.map((l) => `${l.label}: ${l.count}`).join('\n');
  const tail = lang === 'ar' ? `الإجمالي: ${summary.total}` : `Total: ${summary.total}`;
  return `${head}\n${span}\n\n${body}\n\n${tail}\n`;
}
