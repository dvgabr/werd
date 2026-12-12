import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { T } from '../Text';
import { space } from '../../theme';

export type HeatCell = { date: string; percent: number };

const WEEKDAYS = 7;
const CELL = 12;
const GAP = 4;

/** Calendar heatmap: one column per week, one row per weekday, darker = more complete. */
export function Heatmap({ cells }: { cells: HeatCell[] }) {
  const { colors } = useTheme();
  const { rtl } = useI18n();

  const padded: (HeatCell | null)[] = [];
  if (cells.length) {
    const first = new Date(`${cells[0].date}T12:00:00`);
    for (let i = 0; i < first.getDay(); i += 1) padded.push(null);
  }
  padded.push(...cells);
  while (padded.length % WEEKDAYS !== 0) padded.push(null);

  const weeks: (HeatCell | null)[][] = [];
  for (let i = 0; i < padded.length; i += WEEKDAYS) weeks.push(padded.slice(i, i + WEEKDAYS));

  const tone = (p: number) => {
    if (p <= 0) return { backgroundColor: colors.surfaceAlt, opacity: 1 };
    if (p < 34) return { backgroundColor: colors.primary, opacity: 0.25 };
    if (p < 67) return { backgroundColor: colors.primary, opacity: 0.5 };
    if (p < 100) return { backgroundColor: colors.primary, opacity: 0.75 };
    return { backgroundColor: colors.primary, opacity: 1 };
  };

  return (
    <View style={[styles.wrap, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      {weeks.map((week, wi) => (
        <View key={wi} style={{ gap: GAP }}>
          {week.map((cell, di) => (
            <View
              key={`${wi}-${di}`}
              style={[
                styles.cell,
                cell ? tone(cell.percent) : { backgroundColor: 'transparent', borderWidth: 0 },
              ]}
              accessibilityLabel={cell ? `${cell.date} ${cell.percent}%` : undefined}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export function HeatmapLegend() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const steps = [0, 20, 50, 80, 100];
  return (
    <View style={[styles.legend, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <T variant="tiny" color={colors.textFaint}>
        {t('heatmap.less')}
      </T>
      {steps.map((s) => (
        <View
          key={s}
          style={[
            styles.cell,
            s === 0
              ? { backgroundColor: colors.surfaceAlt }
              : { backgroundColor: colors.primary, opacity: s === 20 ? 0.25 : s === 50 ? 0.5 : s === 80 ? 0.75 : 1 },
          ]}
        />
      ))}
      <T variant="tiny" color={colors.textFaint}>
        {t('heatmap.more')}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: GAP, justifyContent: 'flex-start' },
  cell: { width: CELL, height: CELL, borderRadius: 3 },
  legend: { alignItems: 'center', gap: 6, marginTop: space(3) },
});
