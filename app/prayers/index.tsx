import { PrayerRow } from '../../src/features/prayers/PrayerRow';
import { PrayerSheet } from '../../src/features/prayers/PrayerSheet';
import { prayersDue } from '../../src/lib/report';
import type { PrayerKey } from '../../src/types';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { minTouch, radius, space } from '../../src/theme';
import { clock, dayKey, hhmm } from '../../src/lib/format';
import { scheduleFor , PRAYER_KEYS } from '../../src/lib/prayer';
import { monthYearLabel, toHijri } from '../../src/lib/hijri';

export default function PrayerTimesMonth() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const prayers = useStore((s) => s.prayers);
  const [selected, setSelected] = useState<PrayerKey | null>(null);
  const now = new Date();
  const today = dayKey(now);
  const times = scheduleFor(now, settings);
  const due = prayersDue(today, times, now, today);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const todayKey = dayKey();
  const days = useMemo(() => {
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return Array.from({ length: count }, (_, i) => {
      const d = new Date(month.getFullYear(), month.getMonth(), i + 1);
      return { date: d, key: dayKey(d), times: scheduleFor(d, settings), hijri: toHijri(d, settings.hijriOffset) };
    });
  }, [month, settings]);

  const monthLabel = monthYearLabel(month, lang);
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <Screen>
      <PageHeader title={t('today.prayerTimes')} subtitle={`${settings.city} · ${t(`settings.method.${settings.method}`)}`} />
      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        <View>
          <SectionHeader title={t('ux.todayPrayers')} />
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
            {PRAYER_KEYS.map((key, index) => <View key={key} style={index ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border } : undefined}>
              <PrayerRow name={t(`prayer.${key}`)} time={clock(times[key], lang)} status={prayers[key]?.status ?? 'none'}
                due={due.includes(key)} onPress={due.includes(key) ? () => setSelected(key) : undefined} />
            </View>)}
          </View>
        </View>
        <PrayerSheet prayer={selected} visible={selected !== null} onClose={() => setSelected(null)}
          scheduled={selected ? clock(times[selected], lang) : ''} />
        <SectionHeader title={t('ux.monthTimes')} />
        <Pressable
          onPress={() => router.push('/prayers/sunnah')}
          style={[styles.sunnahRow, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: colors.surface, borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel={t('sunnah.title')}
        >
          <Icon name="star" size={16} color={colors.primary} />
          <T variant="small" weight="medium" style={{ flex: 1 }}>
            {t('sunnah.title')}
          </T>
          <Icon name="chevron" size={14} color={colors.textFaint} flip={rtl} />
        </Pressable>

        <View style={[styles.monthBar, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable onPress={() => shift(-1)} style={styles.arrow} accessibilityRole="button" accessibilityLabel={t('ux.previousMonth')}>
            <Icon name="back" size={16} color={colors.text} flip={rtl} />
          </Pressable>
          <T variant="body" weight="semibold" style={{ flex: 1, textAlign: 'center' }}>
            {monthLabel}
          </T>
          <Pressable onPress={() => shift(1)} style={styles.arrow} accessibilityRole="button" accessibilityLabel={t('ux.nextMonth')}>
            <Icon name="chevron" size={16} color={colors.text} flip={rtl} />
          </Pressable>
        </View>

        <Card padded={false} style={{ overflow: 'hidden' }}>
          <View style={[styles.headRow, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: colors.surfaceAlt }]}>
            <T variant="tiny" color={colors.textMuted} style={styles.dayCol}>
              {t('ux.day')}
            </T>
            {PRAYER_KEYS.map((k) => (
              <T key={k} variant="tiny" color={colors.textMuted} style={styles.col}>
                {t(`prayer.${k}`)}
              </T>
            ))}
          </View>
          {days.map((d) => {
            const isToday = d.key === todayKey;
            return (
              <Pressable
                key={d.key}
                onPress={() => router.push(`/records/${d.key}`)}
                accessibilityRole="button" accessibilityLabel={`${t('ux.day')} ${d.date.getDate()} ${monthLabel}`}
                style={[
                  styles.row,
                  { flexDirection: rtl ? 'row-reverse' : 'row', borderTopColor: colors.border },
                  isToday && { backgroundColor: colors.primarySoft },
                ]}
              >
                <View style={styles.dayCol}>
                  <T variant="small" weight={isToday ? 'semibold' : 'regular'} color={isToday ? colors.primary : colors.text}>
                    {`${d.date.getDate()}`}
                  </T>
                  <T variant="tiny" color={colors.textFaint}>
                    {`${d.hijri.day}`}
                  </T>
                </View>
                {PRAYER_KEYS.map((k) => (
                  <T key={k} variant="tiny" color={isToday ? colors.primary : colors.textMuted} style={styles.col}>
                    {hhmm(d.times[k])}
                  </T>
                ))}
              </Pressable>
            );
          })}
        </Card>
        <T variant="tiny" color={colors.textFaint}>
          {`${t('prayer.sunrise')}: ${clock(scheduleFor(new Date(), settings).sunrise, lang)}`}
        </T>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sunnahRow: { alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  monthBar: { alignItems: 'center', borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingVertical: space(2) },
  arrow: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  headRow: { paddingVertical: space(2), paddingHorizontal: space(2) },
  row: { minHeight: minTouch, paddingVertical: space(2), paddingHorizontal: space(2), borderTopWidth: StyleSheet.hairlineWidth },
  dayCol: { width: 46, alignItems: 'center', textAlign: 'center' },
  col: { flex: 1, textAlign: 'center' },
});
