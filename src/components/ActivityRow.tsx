import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { T } from './Text';
import { Icon } from './Icon';
import { CheckCircle, Stepper } from './controls';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { space } from '../theme';

/**
 * One activity as a row: category badge, title, an optional secondary line, and
 * the check (or the stepper) at the trailing edge. The worship tab's nawafil
 * list and the home page's Al-Kahf row are the same component, so they cannot
 * drift apart.
 */
export type ActivityRowProps = {
  /** The category badge on the leading edge. */
  icon: React.ComponentProps<typeof Icon>['name'];
  title: string;
  /** The line under the title: a note, a description, or a count. */
  subtitle?: string | null;
  done: boolean;
  /** Tapping the row, and the check circle, toggles a boolean activity. */
  onToggle?: () => void;
  onLongPress?: () => void;
  /** Shows the small note button at the end of the secondary line. */
  onNote?: () => void;
  noteActive?: boolean;
  /** A counter activity renders a stepper instead of the check circle. */
  stepper?: { value: number; max: number; onChange: (value: number) => void };
  /** A hairline above the row, for rows that follow another one. */
  divider?: boolean;
};

export function ActivityRow({
  icon,
  title,
  subtitle,
  done,
  onToggle,
  onLongPress,
  onNote,
  noteActive = false,
  stepper,
  divider = false,
}: ActivityRowProps) {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  return (
    <View
      style={[
        styles.row,
        { flexDirection: rtl ? 'row-reverse' : 'row' },
        divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
      ]}
    >
      <Pressable
        onLongPress={onLongPress}
        onPress={onToggle}
        accessibilityRole={onToggle ? 'button' : undefined}
        accessibilityLabel={title}
        style={{ flex: 1, flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}
      >
        <View style={[styles.icon, { backgroundColor: done ? colors.primary : colors.primarySoft }]}>
          <Icon name={icon} size={16} color={done ? colors.onPrimary : colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="body" weight="medium" color={done ? colors.textMuted : colors.text} numberOfLines={1}>
            {title}
          </T>
          {subtitle || onNote ? (
            <View style={[styles.subRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <T variant="tiny" color={colors.textFaint} numberOfLines={1} style={{ flex: 1 }}>
                {subtitle ?? ''}
              </T>
              {onNote ? (
                <Pressable
                  onPress={onNote}
                  hitSlop={8}
                  style={styles.noteBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.notes')}
                >
                  <Icon name="edit" size={13} color={noteActive ? colors.primary : colors.textFaint} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </Pressable>
      {stepper ? (
        <Stepper value={stepper.value} max={stepper.max} onChange={stepper.onChange} />
      ) : (
        <CheckCircle checked={done} onPress={onToggle} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3.5), gap: space(3) },
  icon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  subRow: { alignItems: 'center', gap: space(2), marginTop: 2 },
  noteBtn: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
