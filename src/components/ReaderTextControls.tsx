import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Sheet } from './Sheet';
import { T } from './Text';
import { Icon } from './Icon';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { useStore } from '../store';
import { minTouch, radius, space } from '../theme';
import type { ReaderAlign } from '../types';
import { READER_FONT_MAX, READER_FONT_MIN, clampReaderFontSize, readerLineHeight, resolveReaderAlign } from '../lib/reader-text';


const ALIGNMENTS: { key: ReaderAlign; labelKey: string; icon: 'alignRight' | 'alignCenter' | 'alignLeft' }[] = [
  { key: 'right', labelKey: 'reader.alignRight', icon: 'alignRight' },
  { key: 'center', labelKey: 'reader.alignCenter', icon: 'alignCenter' },
  { key: 'left', labelKey: 'reader.alignLeft', icon: 'alignLeft' },
];

/**
 * One set of reading preferences for the whole app: the size and alignment
 * stored under readerFontSize and readerAlign. Every reader (Quran, tafsir,
 * hadith, adhkar) reads them through useReaderText, and this is the only place
 * they are changed, so there is one look to learn instead of one per screen.
 */
export function useReaderText() {
  const size = useStore((s) => clampReaderFontSize(s.settings.readerFontSize));
  const align = useStore((s) => resolveReaderAlign(s.settings.readerAlign));
  return {
    size,
    align,
    textAlign: align,
    lineHeight: readerLineHeight(size),
  };
}

/** The header button that opens the shared reading controls. */
export function ReaderTextControls({ preview }: { preview?: string }) {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const { size, align } = useReaderText();
  const update = useStore((s) => s.updateSettings);

  const setSize = (delta: number) => {
    void update({ readerFontSize: clampReaderFontSize(size + delta) });
  };
  const setAlign = (next: ReaderAlign) => {
    void update({ readerAlign: next });
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={6}
        style={[styles.trigger, { borderColor: colors.border }]}
        accessibilityRole="button"
        accessibilityLabel={t('reader.controls')}
      >
        <Icon name="sliders" size={15} color={colors.text} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('reader.controls')}>
        {preview ? (
          <View style={[styles.preview, { backgroundColor: colors.surfaceAlt }]}>
            <T variant="body" color={colors.text} style={{ fontSize: size, lineHeight: readerLineHeight(size), textAlign: align, writingDirection: 'rtl' }}>
              {preview}
            </T>
          </View>
        ) : null}

        <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>{t('reader.size')}</T>
          <Pressable
            onPress={() => setSize(-1)}
            disabled={size <= READER_FONT_MIN}
            accessibilityRole="button"
            accessibilityLabel={t('reader.smaller')}
            style={[styles.step, { borderColor: colors.border, opacity: size <= READER_FONT_MIN ? 0.4 : 1 }]}
          >
            <Icon name="minus" size={16} color={colors.text} />
          </Pressable>
          <View style={[styles.chip, { backgroundColor: colors.surfaceAlt }]}>
            <T variant="tiny" weight="semibold" color={colors.textMuted} style={{ writingDirection: 'ltr' }}>{String(size)}</T>
          </View>
          <Pressable
            onPress={() => setSize(1)}
            disabled={size >= READER_FONT_MAX}
            accessibilityRole="button"
            accessibilityLabel={t('reader.larger')}
            style={[styles.step, { borderColor: colors.border, opacity: size >= READER_FONT_MAX ? 0.4 : 1 }]}
          >
            <Icon name="plus" size={16} color={colors.text} />
          </Pressable>
        </View>

        <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>{t('reader.align')}</T>
          {ALIGNMENTS.map((option) => {
            const on = align === option.key;
            return (
              <Pressable
                key={option.key}
                onPress={() => setAlign(option.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t(option.labelKey)}
                style={[
                  styles.alignBtn,
                  { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : 'transparent' },
                ]}
              >
                <Icon name={option.icon} size={16} color={on ? colors.primary : colors.textMuted} />
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { width: minTouch, height: minTouch, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  preview: { padding: space(3), borderRadius: radius.md, marginBottom: space(4) },
  row: { alignItems: 'center', gap: space(2), marginBottom: space(4) },
  step: { width: 40, height: 40, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  chip: { minWidth: 44, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  alignBtn: { width: 40, height: 40, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
