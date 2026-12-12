import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { addDays, dayKey } from '../lib/format';
import { buildDayItems, dayPercent, optionalPercent } from '../lib/report';
import { scheduleFor } from '../lib/prayer';
import { prayersBetween, recordsBetween, snapshotsBetween, type ActivitySnapshot } from '../db/repositories';
import type { DailyRecord, PrayerKey, PrayerRecord } from '../types';

export type CategoryTotal = { category: string; done: number; target: number };

export type RangeStats = {
  percents: Record<string, number>;
  optionalPercents: Record<string, number>;
  categories: CategoryTotal[];
  records: DailyRecord[];
  prayers: PrayerRecord[];
  snapshots: ActivitySnapshot[];
  loading: boolean;
};

export function useRangeStats(days: number): RangeStats {
  const activities = useStore((s) => s.activities);
  const settings = useStore((s) => s.settings);
  const recordsVersion = useStore((s) => s.records);
  const prayersVersion = useStore((s) => s.prayers);
  const [state, setState] = useState<RangeStats>({ percents: {}, optionalPercents: {}, categories: [], records: [], prayers: [], snapshots: [], loading: true });

  useEffect(() => {
    let alive = true;
    (async () => {
      const today = new Date();
      const todayKey = dayKey(today);
      const from = dayKey(addDays(today, -(days - 1)));
      const [recs, prs, snaps] = await Promise.all([
        recordsBetween(from, todayKey),
        prayersBetween(from, todayKey),
        snapshotsBetween(from, todayKey),
      ]);
      const snapByDay = new Map<string, ActivitySnapshot[]>();
      for (const s of snaps) {
        const list = snapByDay.get(s.date) ?? [];
        list.push(s);
        snapByDay.set(s.date, list);
      }

      const recMap = new Map<string, DailyRecord>();
      for (const r of recs) recMap.set(`${r.activityId}:${r.date}`, r);
      const prayerMap = new Map<string, PrayerRecord>();
      for (const p of prs) prayerMap.set(`${p.prayer}:${p.date}`, p);

      const percents: Record<string, number> = {};
      const optionalPercents: Record<string, number> = {};
      const catTotals = new Map<string, { done: number; target: number }>();
      for (let i = 0; i < days; i += 1) {
        const d = addDays(today, -i);
        const key = dayKey(d);
        const dayRecords: Record<string, DailyRecord> = {};
        for (const a of activities) {
          const rec = recMap.get(`${a.id}:${key}`);
          if (rec) dayRecords[a.id] = rec;
        }
        const dayPrayers: Partial<Record<PrayerKey, PrayerRecord>> = {};
        for (const p of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerKey[]) {
          const rec = prayerMap.get(`${p}:${key}`);
          if (rec) dayPrayers[p] = rec;
        }
        const items = buildDayItems({
          date: d,
          dateKey: key,
          todayKey,
          now: today,
          activities,
          snapshot: snapByDay.get(key),
          records: dayRecords,
          prayers: dayPrayers,
          times: scheduleFor(d, settings),
          settings,
        });
        percents[key] = dayPercent(items);
        optionalPercents[key] = optionalPercent(items);
        for (const it of items) {
          const acc = catTotals.get(it.category) ?? { done: 0, target: 0 };
          acc.done += Math.min(it.done, it.target);
          acc.target += it.target;
          catTotals.set(it.category, acc);
        }
      }
      const categories = [...catTotals.entries()].map(([category, v]) => ({ category, ...v }));
      if (alive) setState({ percents, optionalPercents, categories, records: recs, prayers: prs, snapshots: snaps, loading: false });
    })();
    return () => {
      alive = false;
    };
  }, [days, activities, settings, recordsVersion, prayersVersion]);

  return state;
}
