import { toHijri } from './hijri';

export type FastingKind = 'monday' | 'thursday' | 'white' | 'shawwal' | 'arafah' | 'ashura' | 'other' | 'none';

export function fastingKind(date: Date, hijriOffset = 0): FastingKind {
  const h = toHijri(date, hijriOffset);
  const wd = date.getDay();
  if (h.month === 9) return 'none'; // Ramadan is obligatory, not voluntary
  if (h.month === 10 && h.day >= 2 && h.day <= 7) return 'shawwal';
  if (h.month === 12 && h.day === 9) return 'arafah';
  if (h.month === 1 && h.day === 10) return 'ashura';
  if (h.day === 13 || h.day === 14 || h.day === 15) return 'white';
  if (wd === 1) return 'monday';
  if (wd === 4) return 'thursday';
  return 'none';
}

export function isVoluntaryFastingDay(date: Date, hijriOffset = 0): boolean {
  return fastingKind(date, hijriOffset) !== 'none';
}

export const FASTING_LABELS: Record<FastingKind, { ar: string; en: string }> = {
  monday: { ar: 'الاثنين', en: 'Monday' },
  thursday: { ar: 'الخميس', en: 'Thursday' },
  white: { ar: 'الأيام البيض', en: 'White days' },
  shawwal: { ar: 'ست من شوال', en: 'Six of Shawwal' },
  arafah: { ar: 'يوم عرفة', en: 'Day of Arafah' },
  ashura: { ar: 'يوم عاشوراء', en: 'Day of Ashura' },
  other: { ar: 'صوم نافلة', en: 'Voluntary fast' },
  none: { ar: '', en: '' },
};

/* ------------------------- Stage 4: fasting records ------------------------- */

export type FastingStats = {
  completed: number;
  planned: number;
  cancelled: number;
  /** Planned days that passed without a completion or a cancellation. */
  missed: number;
  consistency: number;
  byType: { kind: FastingKind; completed: number; planned: number; cancelled: number }[];
};

const ORDER: FastingKind[] = ['monday', 'thursday', 'white', 'shawwal', 'arafah', 'ashura', 'other'];

/** The status a stored record means, whether or not it was written by a newer build. */
export function fastingStatusOf(record: { status?: string | null; completed?: boolean; planned?: boolean }): 'completed' | 'cancelled' | 'planned' | 'none' {
  if (record.status === 'completed' || record.completed) return 'completed';
  if (record.status === 'cancelled') return 'cancelled';
  if (record.status === 'planned' || record.planned) return 'planned';
  return 'none';
}

/**
 * Statistics for a range. A cancelled plan is counted as cancelled, never as a
 * missed fast: cancelling is a decision, not a failure. A planned day that is
 * simply in the past with no record is the only thing called missed.
 */
export function fastingStats(rows: { date: string; type: string; planned?: boolean; completed?: boolean; status?: string | null }[], todayKey: string): FastingStats {
  const byType = new Map<FastingKind, { completed: number; planned: number; cancelled: number }>();
  for (const kind of ORDER) byType.set(kind, { completed: 0, planned: 0, cancelled: 0 });

  let completed = 0;
  let planned = 0;
  let cancelled = 0;
  let missed = 0;

  for (const row of rows) {
    const kind = (ORDER.includes(row.type as FastingKind) ? row.type : 'other') as FastingKind;
    const bucket = byType.get(kind)!;
    const status = fastingStatusOf(row);
    if (status === 'completed') {
      completed += 1;
      bucket.completed += 1;
    } else if (status === 'cancelled') {
      cancelled += 1;
      bucket.cancelled += 1;
    } else if (status === 'planned') {
      if (row.date < todayKey) missed += 1;
      else {
        planned += 1;
        bucket.planned += 1;
      }
    }
  }

  const settled = completed + cancelled + missed;
  return {
    completed,
    planned,
    cancelled,
    missed,
    consistency: settled ? Math.round((completed / settled) * 100) : 0,
    byType: ORDER.map((kind) => ({ kind, ...byType.get(kind)! })),
  };
}
