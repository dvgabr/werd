import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { addDays, dayKey } from '../lib/format';
import { dhikrBetween, fastingBetween, quranBetween } from '../db/repositories';
import type { QuranRecord } from '../types';

export type DetailStats = {
  quranPages: number;
  quranSessions: number;
  quranDays: number;
  lastQuran: QuranRecord | null;
  dhikrCount: number;
  dhikrCompleted: number;
  dhikrDays: number;
  fastingCompleted: number;
  fastingPlanned: number;
  loading: boolean;
};

const EMPTY: DetailStats = {
  quranPages: 0,
  quranSessions: 0,
  quranDays: 0,
  lastQuran: null,
  dhikrCount: 0,
  dhikrCompleted: 0,
  dhikrDays: 0,
  fastingCompleted: 0,
  fastingPlanned: 0,
  loading: true,
};

/** Per-section detail for the report tab: what actually happened inside each category. */
export function useDetailStats(days: number): DetailStats {
  const recordsVersion = useStore((s) => s.records);
  const dhikrVersion = useStore((s) => s.dhikr);
  const fastingVersion = useStore((s) => s.fasting);
  const quranVersion = useStore((s) => s.quran);
  const [state, setState] = useState<DetailStats>(EMPTY);

  useEffect(() => {
    let alive = true;
    (async () => {
      const today = new Date();
      const to = dayKey(today);
      const from = dayKey(addDays(today, -(days - 1)));
      const [quran, dhikr, fasting] = await Promise.all([
        quranBetween(from, to),
        dhikrBetween(from, to),
        fastingBetween(from, to),
      ]);
      const quranDays = new Set(quran.map((q) => q.date));
      const dhikrDays = new Set(dhikr.map((d) => d.date));
      const next: DetailStats = {
        quranPages: Math.round(quran.reduce((s, q) => s + (q.pages || 0), 0) * 10) / 10,
        quranSessions: quran.length,
        quranDays: quranDays.size,
        lastQuran: quran.length ? quran[quran.length - 1] : null,
        dhikrCount: dhikr.reduce((s, d) => s + d.count, 0),
        dhikrCompleted: dhikr.filter((d) => d.target > 0 && d.count >= d.target).length,
        dhikrDays: dhikrDays.size,
        fastingCompleted: fasting.filter((f) => f.completed).length,
        fastingPlanned: fasting.filter((f) => f.planned).length,
        loading: false,
      };
      if (alive) setState(next);
    })();
    return () => {
      alive = false;
    };
  }, [days, recordsVersion, dhikrVersion, fastingVersion, quranVersion]);

  return state;
}
