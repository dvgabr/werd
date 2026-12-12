import { dayLabel, rangeLabel } from '../format';
import type { ReportModel } from './report';

const AR_HEADERS = [
  'التاريخ',
  'اليوم',
  'حالة اليوم',
  'الفرائض المكتملة',
  'الفرائض المجدولة',
  'الفرائض المكتوبة فائتة',
  'الفرائض بدون سجل',
  'النوافل المكتملة',
  'النوافل المجدولة',
  'صفحات القرآن',
  'آيات القرآن',
  'دقائق القراءة',
  'مراجعات مستحقة',
  'مراجعات متأخرة',
];

const EN_HEADERS = [
  'Date',
  'Weekday',
  'Day state',
  'Prayers completed',
  'Prayers scheduled',
  'Prayers recorded as missed',
  'Prayers with no record',
  'Voluntary completed',
  'Voluntary scheduled',
  'Quran pages',
  'Quran Ayahs',
  'Reading minutes',
  'Revisions due',
  'Revisions overdue',
];

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * One row per day, with the five states kept apart in their own columns. The
 * leading byte-order mark is what makes Excel read the Arabic correctly.
 */
export function reportCsv(report: ReportModel, lang: 'ar' | 'en'): string {
  const headers = lang === 'ar' ? AR_HEADERS : EN_HEADERS;
  const stateLabel: Record<string, string> = {
    completed: lang === 'ar' ? 'مكتمل' : 'Complete',
    partial: lang === 'ar' ? 'جزئي' : 'Partial',
    missed: lang === 'ar' ? 'فائت' : 'Missed',
    unrecorded: lang === 'ar' ? 'بدون سجل' : 'No record',
    notScheduled: lang === 'ar' ? 'مش مجدول' : 'Not scheduled',
  };
  const weekday = (key: string) => {
    const date = new Date(`${key}T12:00:00`);
    return lang === 'ar'
      ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][date.getDay()]
      : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][date.getDay()];
  };
  const lines = [headers.map(csvCell).join(',')];
  for (const day of report.days) {
    const quran = report.quranByDay.get(day.key) ?? { pages: 0, ayat: 0, minutes: 0 };
    lines.push(
      [
        day.key,
        weekday(day.key),
        stateLabel[day.state] ?? day.state,
        day.required.completed,
        day.required.scheduled,
        day.required.missed,
        day.required.unrecorded,
        day.optional.completed,
        day.optional.scheduled,
        quran.pages,
        quran.ayat,
        quran.minutes,
        report.revisions.due,
        report.revisions.overdue,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** A self-contained RTL HTML report that prints to PDF from any browser. */
export function reportHtml(report: ReportModel, lang: 'ar' | 'en'): string {
  const rtl = lang === 'ar';
  const title = rtl ? 'تقرير التقدم' : 'Progress report';
  const range = rangeLabel(report.period.range.fromKey, report.period.range.toKey, lang);
  const labels = rtl
    ? { required: 'الفرائض', voluntary: 'النوافل', quran: 'القرآن', habits: 'العادات', completed: 'مكتمل', scheduled: 'مجدول', missed: 'مكتوب فائت', unrecorded: 'بدون سجل', day: 'اليوم', state: 'الحالة', generated: 'تاريخ الإنشاء' }
    : { required: 'Obligatory', voluntary: 'Voluntary', quran: 'Quran', habits: 'Habits', completed: 'Completed', scheduled: 'Scheduled', missed: 'Recorded as missed', unrecorded: 'No record', day: 'Day', state: 'State', generated: 'Generated' };
  const stateLabel: Record<string, string> = rtl
    ? { completed: 'مكتمل', partial: 'جزئي', missed: 'فائت', unrecorded: 'بدون سجل', notScheduled: 'مش مجدول' }
    : { completed: 'Complete', partial: 'Partial', missed: 'Missed', unrecorded: 'No record', notScheduled: 'Not scheduled' };
  const groupRow = (label: string, m: { completed: number; scheduled: number; percent: number }) =>
    `<tr><td>${label}</td><td>${m.completed}</td><td>${m.scheduled}</td><td>${m.percent}%</td></tr>`;
  const group = (key: string) => report.analytics.groups.find((g) => g.key === key)?.current ?? { completed: 0, scheduled: 0, percent: 0 };
  const dayRows = report.days
    .map(
      (day) =>
        `<tr><td>${day.key}</td><td>${stateLabel[day.state] ?? day.state}</td><td>${day.required.completed}</td><td>${day.required.scheduled}</td></tr>`,
    )
    .join('');
  return `<!doctype html>
<html lang="${rtl ? 'ar' : 'en'}" dir="${rtl ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  body { font-family: 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif; color: #242824; margin: 32px; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  .sub { color: #5F645D; margin: 0 0 24px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
  th, td { border-bottom: 1px solid #E5E2D6; padding: 6px 8px; text-align: start; font-size: 13px; }
  th { color: #5F645D; font-weight: 600; }
  h2 { font-size: 16px; margin: 24px 0 8px; }
</style>
</head>
<body>
  <h1>${title}</h1>
  <p class="sub">${range}</p>
  <table>
    <thead><tr><th></th><th>${labels.completed}</th><th>${labels.scheduled}</th><th>%</th></tr></thead>
    <tbody>
      ${groupRow(labels.required, group('required'))}
      ${groupRow(labels.voluntary, group('voluntary'))}
      ${groupRow(labels.quran, group('quran'))}
      ${groupRow(labels.habits, group('habits'))}
    </tbody>
  </table>
  <h2>${labels.day}</h2>
  <table>
    <thead><tr><th>${labels.day}</th><th>${labels.state}</th><th>${labels.completed}</th><th>${labels.scheduled}</th></tr></thead>
    <tbody>${dayRows}</tbody>
  </table>
  <p class="sub">${labels.generated}: ${dayLabel(new Date().toISOString().slice(0, 10), lang)} ${new Date().toISOString().slice(0, 4)}</p>
</body>
</html>`;
}
