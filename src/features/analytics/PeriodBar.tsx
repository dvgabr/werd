import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pill, Segmented } from '../../components/controls';
import { space } from '../../theme';
import { useI18n } from '../../i18n';
import type { PeriodPreset } from '../../lib/analytics';

const MAIN: PeriodPreset[] = ['today', 'thisWeek', 'thisMonth', 'thisYear'];
const EXTRA: PeriodPreset[] = ['yesterday', 'lastWeek', 'lastMonth', 'last3Months', 'last6Months'];

/**
 * Period selector shared by every analytics screen. The extra periods wrap onto
 * a second line instead of scrolling out of view, so nothing is ever cut off.
 */
export function PeriodBar({ value, onChange }: { value: PeriodPreset; onChange: (p: PeriodPreset) => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.wrap}>
      <Segmented options={MAIN.map((p) => ({ key: p, label: t(`analytics.period.${p}`) }))} value={value} onChange={onChange} />
      <View style={styles.chips}>
        {EXTRA.map((p) => (
          <Pill key={p} label={t(`analytics.period.${p}`)} active={value === p} onPress={() => onChange(p)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space(1.5) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5), paddingVertical: space(1.5) },
});
