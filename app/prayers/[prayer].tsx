import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { addDays, dayKey , clock } from '../../src/lib/format';
import { scheduleFor, PRAYER_KEYS } from '../../src/lib/prayer';
import { prayersBetween } from '../../src/db/repositories';
import { statusColor } from '../../src/features/prayers/PrayerRow';
import type { PrayerKey, PrayerRecord, PrayerStatus } from '../../src/types';

export default function PrayerDetail() {
  const { prayer: prayerParam, date: dateParam } = useLocalSearchParams<{ prayer: string; date?: string }>();
  // A stale or hand-written link must land on a real prayer, not crash on an
  // unknown key when the schedule is read.
  const prayer = PRAYER_KEYS.includes(prayerParam as PrayerKey) ? (prayerParam as PrayerKey) : 'fajr';
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const todayPrayers = useStore((s) => s.prayers);
  const storeDate = useStore((s) => s.date);
  const setPrayerFor = useStore((s) => s.setPrayerFor);

  const todayKey = dayKey();
  const [selected, setSelected] = useState<string>(dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayKey);
  const [history, setHistory] = useState<PrayerRecord[]>([]);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const from = dayKey(addDays(new Date(), -29));
    prayersBetween(from, todayKey).then((rows) => {
      if (alive) setHistory(rows.filter((r) => r.prayer === prayer));
    });
    return () => {
      alive = false;
    };
  }, [prayer, todayKey, tick, storeDate, todayPrayers]);

  const days = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => {
        const d = addDays(new Date(), -i);
        const key = dayKey(d);
        return { key, date: d, record: history.find((r) => r.date === key) };
      }),
    [history],
  );

  const selectedRecord =
    selected === todayKey ? todayPrayers[prayer] ?? history.find((r) => r.date === selected) : history.find((r) => r.date === selected);
  const selectedTimes = scheduleFor(new Date(`${selected}T12:00:00`), settings);

  const set = async (status: PrayerStatus) => {
    await setPrayerFor(selected, prayer, status);
    setTick((x) => x + 1);
  };

  const options: { key: PrayerStatus; label: string }[] = [
    { key: 'ontime', label: t('prayer.ontime') },
    { key: 'late', label: t('prayer.late') },
    { key: 'missed', label: t('prayer.missed') },
  ];

  return (
    <Screen>
      <PageHeader title={t(`prayer.${prayer}`)} subtitle={`${selected.split('-')[2]}/${selected.split('-')[1]} · ${clock(selectedTimes[prayer], lang)}`} />
      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        <Card>
          <T variant="tiny" color={colors.textFaint} weight="medium">
            {selected === todayKey ? t('common.today') : selected}
          </T>
          <View style={[styles.options, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {options.map((o) => {
              const on = selectedRecord?.status === o.key;
              const c = statusColor(o.key, colors);
              return (
                <Pressable
                  key={o.key}
                  onPress={() => set(o.key)}
                  style={[
                    styles.option,
                    { borderColor: on ? c : colors.border, backgroundColor: on ? `${c}1A` : colors.surface },
                  ]}
                >
                  <View style={[styles.dot, { borderColor: c, backgroundColor: on ? c : 'transparent' }]}>
                    {on ? <Icon name="check" size={11} color="#fff" strokeWidth={3} /> : null}
                  </View>
                  <T variant="small" weight={on ? 'semibold' : 'regular'} color={on ? c : colors.text}>
                    {o.label}
                  </T>
                </Pressable>
              );
            })}
          </View>
          {selectedRecord?.status && selectedRecord.status !== 'none' ? (
            <Pressable onPress={() => set('none')} style={{ marginTop: space(3), alignItems: 'center' }}>
              <T variant="tiny" color={colors.error}>
                {t('prayer.clear')}
              </T>
            </Pressable>
          ) : null}
        </Card>

        <View>
          <SectionHeader title={t('prayer.history')} />
          <Card padded={false}>
            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {days.map((d, i) => {
                const status = d.record?.status ?? 'none';
                const c = statusColor(status, colors);
                const on = d.key === selected;
                return (
                  <Pressable
                    key={d.key}
                    onPress={() => setSelected(d.key)}
                    style={[
                      styles.histRow,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      on && { backgroundColor: colors.primarySoft },
                      i < days.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                    ]}
                  >
                    <View style={[styles.statusDot, { backgroundColor: status === 'none' ? colors.border : c }]} />
                    <T variant="small" style={{ flex: 1 }}>
                      {`${d.date.getDate()}/${d.date.getMonth() + 1}`}
                    </T>
                    <T variant="tiny" color={colors.textMuted}>
                      {t(`prayer.${status}`)}
                    </T>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Card>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  options: { gap: space(2), marginTop: space(3) },
  option: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: space(3), borderRadius: radius.md, borderWidth: 1 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.4, alignItems: 'center', justifyContent: 'center' },
  histRow: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
});
