import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader } from '../../src/components/layout';
import { Meter } from '../../src/components/Bars';
import { radius, space } from '../../src/theme';
import { dhikrBetween } from '../../src/db/repositories';
import { addDays, dayKey, latinDigits, num } from '../../src/lib/format';
import { adhkar } from '../../src/data/content';
import { hisnByDhikrId } from '../../src/data/hisn';
import type { DhikrSession } from '../../src/types';

/**
 * Reading log for adhkar: every saved dhikr session, newest day first. The rows
 * are the same records the adhkar screens write, so nothing is estimated.
 */
export default function AdhkarLogScreen() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const [rows, setRows] = useState<DhikrSession[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const to = dayKey(new Date());
      const from = dayKey(addDays(new Date(), -90));
      const list = await dhikrBetween(from, to);
      if (alive) setRows(list);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const days = useMemo(() => {
    const map = new Map<string, DhikrSession[]>();
    for (const row of rows ?? []) {
      const list = map.get(row.date) ?? [];
      list.push(row);
      map.set(row.date, list);
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [rows]);

  const titleOf = (id: string) => {
    const hisn = hisnByDhikrId(id);
    if (hisn) return `${hisn.chapter.title} · ${hisn.index + 1}`;
    const found = adhkar.find((a) => a.id === id);
    if (!found) return id;
    return found.title;
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <PageHeader title={t('adhkar.logTitle')} subtitle={t('adhkar.logSubtitle')} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(3) }}>
        {rows === null ? (
          <T variant="small" color={colors.textFaint}>
            {t('common.loading')}
          </T>
        ) : days.length === 0 ? (
          <Card>
            <T variant="small" color={colors.textFaint}>
              {t('adhkar.logEmpty')}
            </T>
          </Card>
        ) : (
          days.map(([date, list]) => {
            const total = list.reduce((sum, d) => sum + d.count, 0);
            const done = list.filter((d) => d.target > 0 && d.count >= d.target).length;
            return (
              <Card key={date} style={{ gap: space(3) }}>
                <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <T variant="small" weight="medium" style={{ flex: 1 }}>
                    {date}
                  </T>
                  <T variant="tiny" color={colors.textFaint}>
                    {`${t('adhkar.logTotal')}: ${latinDigits(String(total))} · ${t('adhkar.logDone')}: ${num(done, lang)} / ${num(list.length, lang)}`}
                  </T>
                </View>
                <View style={{ gap: space(2.5) }}>
                  {list.map((d) => {
                    const percent = d.target > 0 ? Math.min(100, Math.round((d.count / d.target) * 100)) : 0;
                    return (
                      <View key={d.id} style={{ gap: space(1.5) }}>
                        <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                          <T variant="tiny" color={colors.text} style={{ flex: 1 }} numberOfLines={1}>
                            {titleOf(d.dhikrId)}
                          </T>
                          <T variant="tiny" color={colors.textFaint} style={{ writingDirection: 'ltr' }}>
                            {`${latinDigits(String(d.count))} / ${latinDigits(String(d.target))}`}
                          </T>
                        </View>
                        <Meter percent={percent} height={4} />
                      </View>
                    );
                  })}
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: space(2) },
  card: { borderRadius: radius.lg },
});
