import { dayMonthLabel } from '../../src/lib/hijri';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useStore } from '../../src/store';
import { surahLabel } from '../../src/content';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { space } from '../../src/theme';
import rawQuran from '../../src/data/quran.json';

type Surah = { n: number; name: string };
const SURAHS = (rawQuran as { surahs: Surah[] }).surahs;

export default function QuranLog() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const quran = useStore((s) => s.quran);

  const days = useMemo(() => {
    const map = new Map<string, typeof quran>();
    for (const r of quran) {
      const arr = map.get(r.date) ?? [];
      arr.push(r);
      map.set(r.date, arr);
    }
    return [...map.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([date, records]) => ({
        date,
        records: [...records].sort((a, b) => (a.surah === b.surah ? a.ayahStart - b.ayahStart : a.surah - b.surah)),
        pages: Math.round(records.reduce((sum, r) => sum + r.pages, 0) * 10) / 10,
        minutes: records.reduce((sum, r) => sum + r.minutes, 0),
      }));
  }, [quran]);

  const formatDate = (date: string) => dayMonthLabel(new Date(`${date}T12:00:00`), lang);

  return (
    <Screen>
      <PageHeader title={t('quran.log')} subtitle={t('quran.logSubtitle')} />
      <View style={{ paddingHorizontal: space(4), gap: space(3), paddingBottom: space(8) }}>
        {days.length === 0 ? (
          <Card>
            <View style={{ alignItems: 'center', gap: space(2), paddingVertical: space(6) }}>
              <Icon name="book" size={22} color={colors.textFaint} />
              <T variant="small" color={colors.textMuted}>
                {t('quran.logEmpty')}
              </T>
            </View>
          </Card>
        ) : (
          days.map((day) => (
            <View key={day.date}>
              <SectionHeader title={formatDate(day.date)} />
              <Card padded={false}>
                {day.records.map((r, i) => (
                  <View
                    key={r.id}
                    style={[
                      styles.row,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <T variant="body" weight="medium">
                        {surahLabel(r.surah)}
                      </T>
                      <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                        {`${t('quran.ayah')} ${r.ayahStart}–${r.ayahEnd}`}
                      </T>
                    </View>
                    <View style={{ alignItems: rtl ? 'flex-start' : 'flex-end' }}>
                      <T variant="small" weight="medium" color={colors.primary}>
                        {`${r.pages} ${t('quran.pagesShort')}`}
                      </T>
                      {r.minutes > 0 ? (
                        <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                          {`${r.minutes} ${t('quran.minutesShort')}`}
                        </T>
                      ) : null}
                    </View>
                  </View>
                ))}
                <View style={[styles.total, { borderTopColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
                    {t('quran.dayTotal')}
                  </T>
                  <T variant="tiny" weight="medium" color={colors.textMuted}>
                    {`${day.pages} ${t('quran.pagesShort')} · ${day.minutes} ${t('quran.minutesShort')}`}
                  </T>
                </View>
              </Card>
            </View>
          ))
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  total: { alignItems: 'center', gap: space(2), paddingHorizontal: space(4), paddingVertical: space(2), borderTopWidth: StyleSheet.hairlineWidth },
});
