import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Sheet } from '../../components/Sheet';
import { T } from '../../components/Text';
import { Icon } from '../../components/Icon';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { useStore } from '../../store';
import { radius, space } from '../../theme';
import type { PrayerKey, PrayerStatus } from '../../types';

type PrayerSheetProps = {
  prayer: PrayerKey | null;
  visible: boolean;
  onClose: () => void;
  scheduled: string;
};

export function PrayerSheet({ prayer, visible, onClose, scheduled }: PrayerSheetProps) {
  // Reading the saved notes here lets a changed record remount the editor with
  // the new text, instead of syncing state in an effect (which renders twice).
  const notes = useStore((s) => (prayer ? s.prayers[prayer]?.notes : undefined));
  if (!prayer) return null;
  return (
    <PrayerSheetBody
      key={`${prayer}:${notes ?? ''}`}
      prayer={prayer}
      visible={visible}
      onClose={onClose}
      scheduled={scheduled}
    />
  );
}

function PrayerSheetBody({
  prayer,
  visible,
  onClose,
  scheduled,
}: PrayerSheetProps & { prayer: PrayerKey }) {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const record = useStore((s) => s.prayers[prayer]);
  const setPrayer = useStore((s) => s.setPrayer);
  const [notes, setNotes] = useState(record?.notes ?? '');

  const options: { key: PrayerStatus; label: string; color: string }[] = [
    { key: 'ontime', label: t('prayer.markOntime'), color: colors.success },
    { key: 'late', label: t('prayer.markLate'), color: colors.warning },
    { key: 'missed', label: t('prayer.markMissed'), color: colors.error },
  ];

  const status = record?.status ?? 'none';

  return (
    <Sheet open={visible} onClose={onClose} title={`${t(`prayer.${prayer}`)} · ${scheduled}`}>
      <View style={{ gap: space(2) }}>
        {options.map((o) => {
          const on = status === o.key;
          return (
            <Pressable
              key={o.key}
              onPress={() => setPrayer(prayer, o.key, { notes })}
              style={[
                styles.option,
                {
                  flexDirection: rtl ? 'row-reverse' : 'row',
                  borderColor: on ? o.color : colors.border,
                  backgroundColor: on ? `${o.color}14` : colors.surface,
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <View style={[styles.optionDot, { borderColor: o.color, backgroundColor: on ? o.color : 'transparent' }]}>
                {on ? <Icon name="check" size={12} color="#fff" strokeWidth={3} /> : null}
              </View>
              <T variant="body" weight={on ? 'semibold' : 'regular'} color={on ? o.color : colors.text} style={{ flex: 1 }}>
                {o.label}
              </T>
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => setPrayer(prayer, 'ontime', { congregation: !(record?.congregation ?? false), notes })}
          style={[styles.toggleRow, { flexDirection: rtl ? 'row-reverse' : 'row', borderColor: colors.border }]}
        >
          <View style={{ flex: 1 }}>
            <T variant="body">{t('prayer.congregation')}</T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
              {record?.congregation ? t('common.done') : t('common.optional')}
            </T>
          </View>
          <View style={[styles.switchDot, { backgroundColor: record?.congregation ? colors.primary : colors.borderStrong }]}>
            <View style={styles.switchKnob} />
          </View>
        </Pressable>

        <TextInput
          value={notes}
          onChangeText={setNotes}
          onBlur={() => setPrayer(prayer, status, { notes })}
          placeholder={t('prayer.notesPlaceholder')}
          placeholderTextColor={colors.textFaint}
          multiline
          style={[
            styles.input,
            { borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left', backgroundColor: colors.surface },
          ]}
        />

        {status !== 'none' ? (
          <Pressable
            onPress={() => setPrayer(prayer, 'none', { notes: '', actual: undefined })}
            style={styles.clear}
          >
            <T variant="small" color={colors.error}>
              {t('prayer.clear')}
            </T>
          </Pressable>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  option: { alignItems: 'center', gap: space(3), padding: space(4), borderRadius: radius.md, borderWidth: 1 },
  optionDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.4, alignItems: 'center', justifyContent: 'center' },
  toggleRow: { alignItems: 'center', padding: space(4), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, gap: space(3) },
  switchDot: { width: 46, height: 28, borderRadius: 14, justifyContent: 'center', paddingHorizontal: 3 },
  switchKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  input: { minHeight: 64, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space(3), fontFamily: 'PlexRegular', fontSize: 15, textAlignVertical: 'top' },
  clear: { alignItems: 'center', paddingVertical: space(3) },
});
