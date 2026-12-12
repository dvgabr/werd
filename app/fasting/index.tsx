import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { dayKey, fromKey, latinDigits, num, uid } from '../../src/lib/format';
import { FASTING_LABELS, fastingKind, type FastingKind, fastingStats } from '../../src/lib/fasting';
import { hijriYearStart, monthYearLabel, toHijri, weekdayName } from '../../src/lib/hijri';
import { fastingBetween, upsertFasting } from '../../src/db/repositories';
import type { FastingRecord } from '../../src/types';

export default function FastingScreen() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const loadDay = useStore((s) => s.loadDay);

  const [rows, setRows] = useState<FastingRecord[]>([]);
  const [yearRows, setYearRows] = useState<FastingRecord[]>([]);
  const [tick, setTick] = useState(0);

  const today = useStore((s) => s.date);
  const todayDate = fromKey(today);
  // Keep the month as plain numbers from the saved day key: Date objects are
  // mutable, which makes the compiler drop the memo dependencies below.
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthStart = useMemo(() => new Date(year, month, 1), [year, month]);
  const monthEnd = useMemo(() => new Date(year, month + 1, 0), [year, month]);
  const monthFrom = dayKey(monthStart);
  const monthTo = dayKey(monthEnd);

  const hijriYear = toHijri(todayDate, settings.hijriOffset).year;
  const yearStart = useMemo(() => hijriYearStart(hijriYear, settings.hijriOffset), [hijriYear, settings.hijriOffset]);
  const yearEnd = useMemo(() => {
    const next = hijriYearStart(hijriYear + 1, settings.hijriOffset);
    return new Date(next.getTime() - 86400000);
  }, [hijriYear, settings.hijriOffset]);
  const yearFrom = dayKey(yearStart);
  const yearTo = dayKey(yearEnd);

  useEffect(() => {
    let alive = true;
    fastingBetween(monthFrom, monthTo).then((r) => {
      if (alive) setRows(r);
    });
    return () => {
      alive = false;
    };
  }, [tick, monthFrom, monthTo]);

  useEffect(() => {
    let alive = true;
    fastingBetween(yearFrom, yearTo).then((r) => {
      if (alive) setYearRows(r);
    });
    return () => {
      alive = false;
    };
  }, [tick, yearFrom, yearTo]);

  const days = useMemo(() => {
    const out: { date: Date; key: string; kind: FastingKind; hijri: number }[] = [];
    for (let d = 1; d <= daysInMonth; d += 1) {
      const date = new Date(year, month, d);
      const kind = fastingKind(date, settings.hijriOffset);
      if (kind === 'none') continue;
      out.push({ date, key: dayKey(date), kind, hijri: toHijri(date, settings.hijriOffset).day });
    }
    return out;
  }, [year, month, daysInMonth, settings.hijriOffset]);

  const recordFor = (key: string) => rows.find((r) => r.date === key) ?? null;

  const setState = async (
    date: Date,
    key: string,
    kind: FastingKind,
    patch: { planned?: boolean; completed?: boolean; cancelled?: boolean },
  ) => {
    const existing = recordFor(key);
    const planned = patch.planned ?? existing?.planned ?? false;
    const completed = patch.cancelled ? false : patch.completed ?? existing?.completed ?? false;
    const status = patch.cancelled ? 'cancelled' : completed ? 'completed' : planned ? 'planned' : 'planned';
    const rec: FastingRecord = {
      id: existing?.id ?? uid('fast'),
      date: key,
      type: kind,
      planned: patch.cancelled ? false : planned,
      completed,
      notes: existing?.notes ?? null,
      status,
      startedAt: existing?.startedAt ?? null,
      endedAt: existing?.endedAt ?? null,
    };
    await upsertFasting(rec);
    setTick((x) => x + 1);
    if (key === today) await loadDay(today);
  };

  const completedCount = rows.filter((r) => r.completed).length;

  const yearStats = useMemo(() => {
    const order: FastingKind[] = ['monday', 'thursday', 'white', 'shawwal', 'arafah', 'ashura', 'other'];
    const counts = new Map<FastingKind, number>(order.map((k) => [k, 0]));
    let total = 0;
    yearRows.forEach((r) => {
      if (!r.completed) return;
      total += 1;
      const k = (r.type as FastingKind) ?? 'other';
      if (counts.has(k)) counts.set(k, (counts.get(k) ?? 0) + 1);
      else counts.set('other', (counts.get('other') ?? 0) + 1);
    });
    return { total, rows: order.map((k) => ({ key: k, label: FASTING_LABELS[k][lang], count: counts.get(k) ?? 0 })) };
  }, [yearRows, lang]);
  const plannedCount = rows.filter((r) => r.planned && !r.completed).length;
  const stats = useMemo(() => fastingStats(yearRows, today), [yearRows, today]);

  return (
    <Screen>
      <PageHeader title={t('fasting.title')} subtitle={t('fasting.subtitle')} />
      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        <Card style={{ gap: space(3) }}>
          <View style={[styles.summaryRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.textFaint}>
                {t('fasting.consistency')}
              </T>
              <T variant="h2" weight="semibold" color={colors.primary} style={{ writingDirection: 'ltr' }}>
                {`${latinDigits(String(stats.consistency))}%`}
              </T>
            </View>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.textFaint}>
                {t('fasting.cancelled')}
              </T>
              <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>
                {latinDigits(String(stats.cancelled))}
              </T>
            </View>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.textFaint}>
                {t('fasting.missed')}
              </T>
              <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>
                {latinDigits(String(stats.missed))}
              </T>
            </View>
          </View>
          <T variant="tiny" color={colors.textFaint}>
            {t('fasting.statsHint')}
          </T>
        </Card>

        <Card tone="primarySoft" style={{ borderColor: 'transparent' }}>
          <View style={[styles.summaryRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.primary}>
                {`${weekdayName(monthStart, lang)} · ${monthYearLabel(todayDate, lang)}`}
              </T>
              <View style={[styles.heroLine, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: space(1) }]}>
                <T variant="h2" weight="semibold" color={colors.primary} style={{ writingDirection: 'ltr' }}>
                  {String(completedCount)}
                </T>
                <T variant="small" color={colors.primary}>
                  {t('fasting.daysFasted')}
                </T>
              </View>
              <View style={[styles.heroLine, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: 2 }]}>
                <T variant="tiny" color={colors.primary} style={{ writingDirection: 'ltr' }}>
                  {String(plannedCount)}
                </T>
                <T variant="tiny" color={colors.primary}>
                  {t('fasting.plannedAhead')}
                </T>
              </View>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.surface }]}>
              <Icon name="moon" size={20} color={colors.primary} />
            </View>
          </View>
        </Card>

        <View>
          <SectionHeader title={t('fasting.thisMonth')} />
          <Card padded={false}>
            {days.map((d, i) => {
              const rec = recordFor(d.key);
              const isToday = d.key === today;
              const done = Boolean(rec?.completed);
              const planned = Boolean(rec?.planned) && !done;
              return (
                <View
                  key={d.key}
                  style={[
                    styles.row,
                    { flexDirection: rtl ? 'row-reverse' : 'row' },
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    isToday && { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <View style={{ width: 54 }}>
                    <T variant="small" weight={isToday ? 'semibold' : 'regular'} color={isToday ? colors.primary : colors.text}>
                      {`${num(d.date.getDate(), lang)}`}
                    </T>
                    <T variant="tiny" color={isToday ? colors.primary : colors.textFaint}>
                      {`${num(d.hijri, lang)}`}
                    </T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="small" weight="medium" color={isToday ? colors.primary : colors.text}>
                      {weekdayName(d.date, lang)}
                    </T>
                    <T variant="tiny" color={isToday ? colors.primary : colors.textFaint} style={{ marginTop: 2 }}>
                      {FASTING_LABELS[d.kind][lang] === weekdayName(d.date, lang) ? t('fasting.voluntary') : FASTING_LABELS[d.kind][lang]}
                    </T>
                  </View>
                  <Pressable
                    onPress={() => setState(d.date, d.key, d.kind, { planned: !planned })}
                    style={[
                      styles.chip,
                      {
                        borderColor: planned ? colors.primary : colors.border,
                        backgroundColor: planned ? colors.primarySoft : 'transparent',
                      },
                    ]}
                  >
                    <T variant="tiny" weight="medium" color={planned ? colors.primary : colors.textMuted}>
                      {t('fasting.planned')}
                    </T>
                  </Pressable>
                  <Pressable
                    onPress={() => setState(d.date, d.key, d.kind, { completed: !done, cancelled: false })}
                    style={[
                      styles.chip,
                      {
                        borderColor: done ? colors.primary : colors.border,
                        backgroundColor: done ? colors.primary : 'transparent',
                      },
                    ]}
                  >
                    <T variant="tiny" weight="medium" color={done ? colors.onPrimary : colors.textMuted}>
                      {t('fasting.fasted')}
                    </T>
                  </Pressable>
                  {planned || done ? (
                    <Pressable
                      onPress={() => setState(d.date, d.key, d.kind, { cancelled: true })}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={t('fasting.cancelPlan')}
                      style={[styles.chip, { borderColor: colors.border, backgroundColor: 'transparent' }]}
                    >
                      <T variant="tiny" weight="medium" color={colors.textMuted}>
                        {t('fasting.cancelPlan')}
                      </T>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </Card>
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(3) }}>
            {t('fasting.note')}
          </T>
        </View>

        <View>
          <SectionHeader title={t('fasting.yearTitle')} />
          <Card style={{ gap: space(2) }}>
            <View style={[styles.heroLine, { flexDirection: rtl ? 'row-reverse' : 'row', justifyContent: 'space-between' }]}>
              <View style={[styles.heroLine, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <T variant="h2" weight="semibold" color={colors.primary} style={{ writingDirection: 'ltr' }}>
                  {String(yearStats.total)}
                </T>
                <T variant="small" color={colors.textMuted}>
                  {t('fasting.yearTotal')}
                </T>
              </View>
              <T variant="tiny" color={colors.textFaint} style={{ writingDirection: 'ltr' }}>
                {`${hijriYear} هـ`}
              </T>
            </View>
            <T variant="tiny" color={colors.textFaint}>
              {t('fasting.yearSub')}
            </T>
            <View style={{ marginTop: space(2), gap: space(2) }}>
              {yearStats.rows.map((r) => (
                <View key={r.key} style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(2) }}>
                  <T variant="small" color={colors.text} style={{ flex: 1 }}>
                    {r.label}
                  </T>
                  <View style={[styles.countChip, { borderColor: colors.border }]}>
                    <T variant="tiny" weight="medium" color={r.count ? colors.primary : colors.textFaint} style={{ writingDirection: 'ltr' }}>
                      {String(r.count)}
                    </T>
                  </View>
                </View>
              ))}
            </View>
            {yearStats.total === 0 ? (
              <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(1) }}>
                {t('fasting.yearEmpty')}
              </T>
            ) : null}
          </Card>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  summaryRow: { alignItems: 'center', gap: space(4) },
  heroLine: { alignItems: 'baseline', gap: 6 },
  badge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  row: { alignItems: 'center', gap: space(2), paddingHorizontal: space(4), paddingVertical: space(3) },
  chip: { paddingHorizontal: space(2.5), paddingVertical: 5, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  countChip: { minWidth: 34, paddingHorizontal: space(2), paddingVertical: 4, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
});
