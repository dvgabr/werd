import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { dayKey } from '../lib/format';
import { monthYearLabel } from '../lib/hijri';
import { radius, space } from '../theme';
import { Icon } from './Icon';
import { T } from './Text';
import { Button } from './controls';
import { Sheet } from './Sheet';

function monthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/**
 * A month grid that can pick any past or future day, used by the khatma
 * generator. It is mounted fresh each time the sheet opens, so the visible
 * month starts on the selected date without a state-syncing effect.
 */
function MonthGrid({
  value,
  onPick,
}: {
  value: string;
  onPick: (date: string) => void;
}) {
  const { colors } = useTheme();
  const { rtl, lang } = useI18n();
  const [cursor, setCursor] = useState(() => monthStart(new Date(`${value}T12:00:00`)));

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = first.getDay();
  const monthLabel = monthYearLabel(first, lang);

  const cells = useMemo(() => {
    const out: { key: string | null; day: number }[] = [];
    for (let i = 0; i < leading; i += 1) out.push({ key: null, day: 0 });
    for (let d = 1; d <= daysInMonth; d += 1) out.push({ key: dayKey(new Date(year, month, d)), day: d });
    return out;
  }, [leading, daysInMonth, year, month]);

  const weekDays = lang === 'ar'
    ? ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت']
    : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  const shift = (delta: number) => setCursor(new Date(year, month + delta, 1));

  return (
    <>
      <View style={[styles.monthBar, { backgroundColor: colors.surfaceAlt, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Pressable onPress={() => shift(-1)} hitSlop={8} style={styles.arrow} accessibilityRole="button">
          <Icon name="back" size={16} color={colors.text} flip={rtl} />
        </Pressable>
        <T variant="body" weight="semibold" style={{ flex: 1, textAlign: 'center' }}>
          {monthLabel}
        </T>
        <Pressable onPress={() => shift(1)} hitSlop={8} style={styles.arrow} accessibilityRole="button">
          <Icon name="chevron" size={16} color={colors.text} flip={rtl} />
        </Pressable>
      </View>

      <View style={[styles.weekRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {weekDays.map((d, i) => (
          <View key={`${d}-${i}`} style={styles.cell}>
            <T variant="tiny" color={colors.textFaint}>
              {d}
            </T>
          </View>
        ))}
      </View>

      <View style={[styles.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {cells.map((c, i) => {
          if (!c.key) return <View key={`blank-${i}`} style={styles.cell} />;
          const selected = c.key === value;
          return (
            <Pressable key={c.key} onPress={() => onPick(c.key!)} style={styles.cell} accessibilityRole="button">
              <View
                style={[
                  styles.day,
                  selected && { backgroundColor: colors.primary },
                ]}
              >
                <T variant="small" weight={selected ? 'semibold' : 'regular'} color={selected ? colors.onPrimary : colors.text}>
                  {c.day}
                </T>
              </View>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

export function DatePickerSheet({
  open,
  value,
  title,
  onClose,
  onChange,
}: {
  open: boolean;
  value: string;
  title: string;
  onClose: () => void;
  onChange: (date: string) => void;
}) {
  const { t, rtl } = useI18n();
  const today = dayKey(new Date());

  const pick = (date: string) => {
    onChange(date);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <MonthGrid key={open ? `open-${value}` : 'closed'} value={value} onPick={pick} />
      <View style={[styles.footer, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Button label={t('khatma.today')} variant="secondary" onPress={() => pick(today)} style={{ flex: 1 }} />
        <Button label={t('common.cancel')} variant="ghost" onPress={onClose} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  monthBar: { alignItems: 'center', borderRadius: radius.md, paddingVertical: space(2), paddingHorizontal: space(2), marginBottom: space(3) },
  arrow: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  weekRow: { marginBottom: space(1) },
  grid: { flexWrap: 'wrap' },
  cell: { width: '14.2857%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  day: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  footer: { gap: space(3), marginTop: space(4) },
});
