import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, Screen, PageHeader, SectionHeader } from '../../src/components/layout';
import { Meter } from '../../src/components/Bars';
import { Stat } from '../../src/components/Stat';
import { space } from '../../src/theme';
import { recordsBetween } from '../../src/db/repositories';
import { toHijri } from '../../src/lib/hijri';
import { addDays, dayKey, latinDigits, num, percentLabel } from '../../src/lib/format';
import { RAWATIB, sunnahForMonth, sunnahGroupOf, sunnahSummary } from '../../src/lib/sunnah';
import { completionPercent } from '../../src/lib/habits';
import type { DailyRecord } from '../../src/types';

/**
 * Voluntary prayers (Stage 4 §4). Their records and statistics are kept apart
 * from the five obligatory prayers on purpose: this screen never reads a prayer
 * record, and a missed rawatib is not a missed prayer.
 */
export default function SunnahScreen() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const activities = useStore((s) => s.activities);
  const records = useStore((s) => s.records);
  const toggleActivity = useStore((s) => s.toggleActivity);
  const setActivityValue = useStore((s) => s.setActivityValue);
  const [history, setHistory] = useState<DailyRecord[]>([]);

  const todayKey = dayKey(new Date());

  useEffect(() => {
    let alive = true;
    (async () => {
      const from = dayKey(addDays(new Date(), -59));
      const list = await recordsBetween(from, todayKey);
      if (alive) setHistory(list);
    })();
    return () => {
      alive = false;
    };
  }, [todayKey]);

  const hijriOffset = useStore((s) => s.settings.hijriOffset);
  const hijriMonth = useMemo(() => toHijri(new Date(), hijriOffset).month, [hijriOffset]);
  const sunnah = useMemo(
    () => sunnahForMonth(activities.filter((a) => a.category === 'sunnah' && !a.archived && a.enabled), hijriMonth),
    [activities, hijriMonth],
  );

  const weekKeys = useMemo(() => Array.from({ length: 7 }, (_, i) => dayKey(addDays(new Date(), -(6 - i)))), []);
  const monthKeys = useMemo(() => Array.from({ length: 30 }, (_, i) => dayKey(addDays(new Date(), -(29 - i)))), []);

  // Today's own records come from the store; earlier days come from the query.
  const merged = useMemo(() => {
    const list = history.filter((r) => r.date !== todayKey);
    const todayRows = Object.values(records).filter(Boolean) as DailyRecord[];
    return [...list, ...todayRows];
  }, [history, records, todayKey]);

  const week = useMemo(() => sunnahSummary({ activities: sunnah, records: merged, keys: weekKeys }), [sunnah, merged, weekKeys]);
  const month = useMemo(() => sunnahSummary({ activities: sunnah, records: merged, keys: monthKeys }), [sunnah, merged, monthKeys]);

  return (
    <Screen scroll={false}>
      <PageHeader title={t('sunnah.title')} subtitle={t('sunnah.subtitle')} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(4) }}>
        <Card style={{ gap: space(3) }}>
          <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Stat label={t('sunnah.week')} value={num(week.total, lang)} />
            <Stat label={t('sunnah.month')} value={num(month.total, lang)} />
            <Stat label={t('sunnah.days')} value={num(month.days, lang)} />
          </View>
          <View style={{ gap: space(2) }}>
            <T variant="tiny" color={colors.textFaint}>
              {`${t('sunnah.consistency')}: ${percentLabel(month.consistency, lang)}`}
            </T>
            <Meter percent={month.consistency} height={5} />
          </View>
          <T variant="tiny" color={colors.textFaint}>
            {t('sunnah.separateNote')}
          </T>
        </Card>

        <View>
          <SectionHeader title={t('sunnah.today')} />
          <Card padded={false}>
            {sunnah.length === 0 ? (
              <View style={{ padding: space(4) }}>
                <T variant="small" color={colors.textFaint}>
                  {t('sunnah.empty')}
                </T>
              </View>
            ) : (
              sunnah.map((activity, i) => {
                const percent = completionPercent(activity, records[activity.id]);
                const done = percent >= 100;
                return (
                  <View
                    key={activity.id}
                    style={[
                      styles.row,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    ]}
                  >
                    <Pressable
                      onPress={() => {
                        if (activity.tracking === 'boolean') toggleActivity(activity.id);
                        else setActivityValue(activity.id, done ? 0 : activity.target);
                      }}
                      style={{ flex: 1, flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}
                      accessibilityRole="button"
                      accessibilityLabel={lang === 'ar' ? activity.titleAr : activity.titleEn}
                    >
                      <View style={[styles.check, { borderColor: done ? colors.primary : colors.border, backgroundColor: done ? colors.primary : 'transparent' }]}>
                        {done ? <Icon name="check" size={12} color={colors.onPrimary} /> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <T variant="body" weight="medium" color={done ? colors.textMuted : colors.text}>
                          {lang === 'ar' ? activity.titleAr : activity.titleEn}
                        </T>
                        <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                          {`${t('sunnah.group')}: ${t(`sunnah.g.${sunnahGroupOf(activity)}`)}${activity.tracking === 'boolean' ? '' : ` · ${latinDigits(String(activity.target))}`}`}
                        </T>
                      </View>
                    </Pressable>
                    <T variant="tiny" color={colors.textFaint} style={{ writingDirection: 'ltr' }}>
                      {`${latinDigits(String(Math.round(percent)))}%`}
                    </T>
                  </View>
                );
              })
            )}
          </Card>
        </View>

        <View>
          <SectionHeader title={t('sunnah.rawatib')} />
          <Card style={{ gap: space(3) }}>
            {RAWATIB.map((r) => (
              <View key={r.id} style={{ gap: 2 }}>
                <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <T variant="small" weight="medium" style={{ flex: 1 }}>
                    {lang === 'ar' ? r.labelAr : r.labelEn}
                  </T>
                  <T variant="tiny" color={colors.primary} style={{ writingDirection: 'ltr' }}>
                    {`${latinDigits(String(r.rakat))}`}
                  </T>
                </View>
                <T variant="tiny" color={colors.textFaint}>
                  {lang === 'ar' ? r.noteAr : r.noteEn}
                </T>
              </View>
            ))}
            <T variant="tiny" color={colors.textFaint}>
              {t('sunnah.rawatibNote')}
            </T>
          </Card>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  check: { width: 20, height: 20, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
