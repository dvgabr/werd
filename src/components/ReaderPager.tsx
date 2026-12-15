import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { T } from './Text';
import { Icon } from './Icon';
import { minTouch, radius, space } from '../theme';
import { latinDigits } from '../lib/format';

/**
 * The navigation row shared by the tafsir and hadith readers: the position on its
 * own line, then the two arrows centred, pinned under the content and clear of
 * the device navigation bar. Both readers draw it from here so they cannot drift
 * apart, and each passes its own middle control when it has one.
 */
export function ReaderPager({
  position,
  total,
  canPrev,
  canNext,
  onPrev,
  onNext,
  bottomInset,
  prevLabel,
  nextLabel,
  center,
}: {
  position: number;
  total: number;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** The device's bottom safe area, so the row clears the navigation bar. */
  bottomInset: number;
  prevLabel: string;
  nextLabel: string;
  /** An optional control between the arrows, such as the read pill. */
  center?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <View
      style={[
        styles.bar,
        {
          borderTopColor: colors.border,
          backgroundColor: colors.bg,
          paddingBottom: bottomInset + space(2),
        },
      ]}
    >
      <T variant="tiny" color={colors.textFaint} style={styles.number}>
        {`${latinDigits(String(position))} / ${latinDigits(String(total))}`}
      </T>
      <View
        style={[
          styles.row,
          { flexDirection: rtl ? 'row-reverse' : 'row' },
          center ? null : styles.rowCentred,
        ]}
      >
        <Pressable
          onPress={onPrev}
          disabled={!canPrev}
          accessibilityRole="button"
          accessibilityLabel={prevLabel}
          style={[styles.navIcon, { borderColor: colors.border, backgroundColor: colors.surface, opacity: canPrev ? 1 : 0.4 }]}
        >
          <Icon name="chevron" size={18} color={colors.text} flip={!rtl} />
        </Pressable>
        {center ? <View style={styles.center}>{center}</View> : null}
        <Pressable
          onPress={onNext}
          disabled={!canNext}
          accessibilityRole="button"
          accessibilityLabel={nextLabel}
          style={[styles.navIcon, { borderColor: colors.primary, backgroundColor: colors.primary, opacity: canNext ? 1 : 0.4 }]}
        >
          <Icon name="chevron" size={18} color={colors.onPrimary} flip={rtl} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space(2),
    paddingHorizontal: space(4),
    gap: space(2),
  },
  number: { writingDirection: 'ltr', alignSelf: 'center' },
  row: { alignItems: 'center', gap: space(3) },
  rowCentred: { justifyContent: 'center' },
  center: { flex: 1 },
  navIcon: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
