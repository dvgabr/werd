import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useStore } from '../src/store';
import { useTheme } from '../src/theme/useTheme';
import { useI18n } from '../src/i18n';
import { T } from '../src/components/Text';
import { Card, PageHeader, Screen } from '../src/components/layout';
import { radius, space } from '../src/theme';
import { num } from '../src/lib/format';
import { gregorianLabel, weekdayName } from '../src/lib/hijri';
import { calculatedHijriLabel, occasionLabel, upcomingOccasions } from '../src/lib/islamic-calendar';

/**
 * The Islamic occasions ahead and how long is left to each. Every date is read
 * from the bundled Umm al-Qura table, so it is the calendar's own date; the note
 * at the top says what that still means for the actual beginning of a month.
 */
export default function OccasionsScreen() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const offset = useStore((s) => s.settings.hijriOffset);
  const rows = useMemo(() => upcomingOccasions(new Date(), 12, offset), [offset]);

  const remaining = (daysAway: number) => {
    if (daysAway === 0) return t('occasions.today');
    if (daysAway === 1) return t('occasions.tomorrow');
    return t('occasions.inDays', { days: num(daysAway, lang) });
  };

  return (
    <Screen>
      <PageHeader title={t('occasions.title')} subtitle={t('occasions.subtitle')} />
      <View style={{ paddingHorizontal: space(4), gap: space(3) }}>
        <Card tone="primarySoft">
          <T variant="tiny" color={colors.textMuted}>
            {t('occasions.note')}
          </T>
        </Card>
        {rows.length ? (
          <Card padded={false}>
            {rows.map((row, at) => (
              <View
                key={`${row.occasion.id}-${row.hijri.year}`}
                style={[
                  styles.row,
                  { flexDirection: rtl ? 'row-reverse' : 'row' },
                  at < rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <T variant="small" weight="semibold">
                    {occasionLabel(row.occasion, lang)}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {`${calculatedHijriLabel(row.date, lang)} · ${weekdayName(row.date, lang)} ${gregorianLabel(row.date, lang)}`}
                  </T>
                </View>
                <View style={[styles.badge, { backgroundColor: row.daysAway === 0 ? colors.primary : colors.primarySoft }]}>
                  <T variant="tiny" weight="semibold" color={row.daysAway === 0 ? colors.onPrimary : colors.primary}>
                    {remaining(row.daysAway)}
                  </T>
                </View>
              </View>
            ))}
          </Card>
        ) : (
          <Card>
            <T variant="small" color={colors.textMuted}>
              {t('occasions.empty')}
            </T>
          </Card>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  badge: { borderRadius: radius.pill, paddingHorizontal: space(3), paddingVertical: space(1) },
});
