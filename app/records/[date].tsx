import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen } from '../../src/components/layout';
import { CheckCircle, Stepper } from '../../src/components/controls';
import { space } from '../../src/theme';
import { addDays, dayKey, fromKey } from '../../src/lib/format';
import { Icon } from '../../src/components/Icon';
import { gregorianLabel, hijriLabel, weekdayName } from '../../src/lib/hijri';
import { activityDue } from '../../src/lib/report';
import { recordsForDate, snapshotForDate } from '../../src/db/repositories';
import type { Activity, DailyRecord } from '../../src/types';

type Row = { id: string; titleAr: string; titleEn: string; target: number; value: number };

export default function DayRecordsScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const activities = useStore((s) => s.activities);
  const settings = useStore((s) => s.settings);
  const setActivityValueOn = useStore((s) => s.setActivityValueOn);

  const rawDate = typeof params.date === 'string' ? params.date : '';
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? new Date(`${rawDate}T12:00:00`) : null;
  const date = parsedDate && !Number.isNaN(parsedDate.getTime()) ? rawDate : dayKey(new Date());
  // The loaded rows carry their own date: switching days shows the skeleton
  // immediately instead of yesterday's numbers while the new query runs.
  const [loaded, setLoaded] = useState<{ date: string; rows: Row[] } | null>(null);
  const rows = loaded?.date === date ? loaded.rows : [];
  const loading = loaded?.date !== date;

  useEffect(() => {
    let alive = true;
    (async () => {
      const [snapshot, records] = await Promise.all([snapshotForDate(date), recordsForDate(date)]);
      const recMap: Record<string, DailyRecord> = {};
      for (const r of records) recMap[r.activityId] = r;

      let base: { id: string; titleAr: string; titleEn: string; target: number }[] = [];
      if (snapshot.length) {
        base = snapshot.map((s) => ({ id: s.activityId, titleAr: s.titleAr, titleEn: s.titleEn, target: s.target }));
      } else {
        const day = new Date(`${date}T12:00:00`);
        base = (activities as Activity[])
          .filter((a) => activityDue(a, day, settings.hijriOffset, settings))
          .map((a) => ({ id: a.id, titleAr: a.titleAr, titleEn: a.titleEn, target: a.target }));
      }
      if (alive) setLoaded({ date, rows: base.map((b) => ({ ...b, value: recMap[b.id]?.value ?? 0 })) });
    })();
    return () => {
      alive = false;
    };
  }, [date, activities, settings.hijriOffset]);

  const change = async (row: Row, value: number) => {
    const clamped = Math.max(0, value);
    setLoaded((prev) =>
      prev && prev.date === date
        ? { date, rows: prev.rows.map((r) => (r.id === row.id ? { ...r, value: clamped } : r)) }
        : prev,
    );
    await setActivityValueOn(row.id, date, clamped);
  };

  const day = new Date(`${date}T12:00:00`);
  const subtitle = `${weekdayName(day, lang)} · ${gregorianLabel(day, lang)} · ${hijriLabel(day, lang, settings.hijriOffset)}`;

  const todayKey = dayKey(new Date());
  const canGoForward = date < todayKey;
  const go = (delta: number) => {
    const next = dayKey(addDays(fromKey(date), delta));
    if (next > todayKey) return;
    router.replace(`/records/${next}`);
  };

  // Swipe between days. The horizontal threshold plus a vertical fail zone keeps
  // vertical scrolling and the steppers usable.
  const swipe = Gesture.Pan()
    .activeOffsetX([-24, 24])
    .failOffsetY([-14, 14])
    .onEnd((e) => {
      if (Math.abs(e.translationX) < 60 || Math.abs(e.translationY) > 40) return;
      if (e.translationX > 0) runOnJS(go)(rtl ? -1 : 1);
      else runOnJS(go)(rtl ? 1 : -1);
    });

  return (
    <GestureDetector gesture={swipe}>
    <Screen>
      <PageHeader title={t('records.title')} subtitle={subtitle} />
      <View style={{ paddingHorizontal: space(4), gap: space(3) }}>
        <View style={[styles.dayBar, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Pressable
            onPress={() => go(-1)}
            hitSlop={8}
            style={[styles.dayBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityRole="button"
            accessibilityLabel={t('records.prevDay')}
          >
            <Icon name="chevron" size={15} color={colors.text} flip={!rtl} />
          </Pressable>
          <T variant="tiny" color={colors.textFaint} style={{ flex: 1, textAlign: 'center' }}>
            {t('records.swipeHint')}
          </T>
          <Pressable
            onPress={() => go(1)}
            disabled={!canGoForward}
            hitSlop={8}
            style={[
              styles.dayBtn,
              { borderColor: colors.border, backgroundColor: colors.surface, opacity: canGoForward ? 1 : 0.35 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('records.nextDay')}
          >
            <Icon name="chevron" size={15} color={colors.text} flip={rtl} />
          </Pressable>
        </View>
        <T variant="small" color={colors.textMuted}>
          {t('records.hint')}
        </T>
        <Card style={{ padding: space(3), gap: space(2) }}>
          {loading ? (
            <T variant="small" color={colors.textMuted}>
              …
            </T>
          ) : rows.length === 0 ? (
            <T variant="small" color={colors.textMuted}>
              {t('records.empty')}
            </T>
          ) : (
            rows.map((row) => {
              const done = row.value >= row.target;
              return (
                <View key={row.id} style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row', borderColor: colors.border }]}>
                  <View style={styles.rowMain}>
                    <T variant="small" weight="medium" numberOfLines={1}>
                      {lang === 'ar' ? row.titleAr : row.titleEn}
                    </T>
                    <T variant="tiny" color={colors.textFaint} style={{ writingDirection: 'ltr' }}>
                      {`${Math.round(row.value)} / ${Math.round(row.target)}`}
                    </T>
                  </View>
                  {row.target > 1 ? (
                    <Stepper value={row.value} onChange={(v) => change(row, v)} min={0} max={Math.max(row.target * 2, 999)} />
                  ) : (
                    <CheckCircle checked={done} onPress={() => change(row, done ? 0 : row.target)} />
                  )}
                </View>
              );
            })
          )}
        </Card>
      </View>
    </Screen>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  dayBar: { alignItems: 'center', gap: space(2) },
  dayBtn: { width: 34, height: 34, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  row: { alignItems: 'center', justifyContent: 'space-between', gap: space(3), paddingVertical: space(2), borderBottomWidth: StyleSheet.hairlineWidth },
  rowMain: { flex: 1, gap: 2 },
});
