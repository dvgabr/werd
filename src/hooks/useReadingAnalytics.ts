import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { dayKey } from '../lib/format';
import { listHadithReads, listReadingSessions, listTafsirReads, quranBetween, reviewsBetween } from '../db/repositories';
import { hadithProvider } from '../content';
import { QURAN_AYAH_COUNT } from '../lib/tafsir';
import {
  hadithAnalytics,
  memorizationAnalytics,
  quranAnalytics,
  tafsirAnalytics,
  type HadithAnalytics,
  type MemorizationAnalytics,
  type QuranAnalytics,
  type TafsirAnalytics,
} from '../lib/reading-analytics';
import type { HadithRead, MemorizationReview, QuranRecord, ReadingSession, TafsirRead } from '../types';

/** The earliest date the analytics ask for: everything the device has recorded. */
const ALL_TIME = '2000-01-01';

export type ReadingAnalytics = {
  quran: QuranAnalytics;
  memorization: MemorizationAnalytics;
  hadith: HadithAnalytics;
  tafsir: TafsirAnalytics;
  loading: boolean;
};

/**
 * Reads the saved records behind the reading analytics. The counts come from
 * the database, not from the in-memory day state, so they stay right for a
 * period the Today dashboard is not currently showing.
 */
export function useReadingAnalytics(): ReadingAnalytics {
  const memorization = useStore((s) => s.memorization);
  const reviewVersion = useStore((s) => s.reviews.length);
  const hadithVersion = useStore((s) => s.hadithReads.length);
  const tafsirVersion = useStore((s) => s.tafsirReads.length);
  const quranVersion = useStore((s) => s.quran.length);
  const todayKey = dayKey();

  const [rows, setRows] = useState<{
    quranRecords: QuranRecord[];
    sessions: ReadingSession[];
    hadith: HadithRead[];
    tafsir: TafsirRead[];
    reviews: MemorizationReview[];
    loading: boolean;
  }>({ quranRecords: [], sessions: [], hadith: [], tafsir: [], reviews: [], loading: true });

  useEffect(() => {
    let alive = true;
    (async () => {
      const [quranRecords, sessions, hadith, tafsir, reviews] = await Promise.all([
        quranBetween(ALL_TIME, todayKey),
        listReadingSessions('quran', ALL_TIME, todayKey),
        listHadithReads(ALL_TIME, todayKey),
        listTafsirReads(ALL_TIME, todayKey),
        reviewsBetween(ALL_TIME, todayKey),
      ]);
      if (!alive) return;
      setRows({ quranRecords, sessions, hadith, tafsir, reviews, loading: false });
    })();
    return () => {
      alive = false;
    };
  }, [todayKey, quranVersion, hadithVersion, tafsirVersion, reviewVersion]);

  const collections = useMemo(() => hadithProvider.collections, []);
  const tafsirAvailable = QURAN_AYAH_COUNT;

  return {
    quran: useMemo(
      () => quranAnalytics({ records: rows.quranRecords, sessions: rows.sessions, todayKey }),
      [rows.quranRecords, rows.sessions, todayKey],
    ),
    memorization: useMemo(
      () => memorizationAnalytics({ memorization, reviews: rows.reviews, todayKey }),
      [memorization, rows.reviews, todayKey],
    ),
    hadith: useMemo(
      () =>
        hadithAnalytics({
          reads: rows.hadith,
          todayKey,
          collections,
          collectionOf: (id) => hadithProvider.collectionId(id),
        }),
      [rows.hadith, todayKey, collections],
    ),
    tafsir: useMemo(
      () => tafsirAnalytics({ reads: rows.tafsir, todayKey, available: tafsirAvailable }),
      [rows.tafsir, todayKey, tafsirAvailable],
    ),
    loading: rows.loading,
  };
}
