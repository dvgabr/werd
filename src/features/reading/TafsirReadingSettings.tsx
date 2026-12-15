import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Segmented } from '../../components/controls';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { T } from '../../components/Text';
import { useI18n } from '../../i18n';
import {
  resolveTafsirSpacing,
  TAFSIR_FONT_MAX,
  TAFSIR_FONT_MIN,
  type TafsirSpacing,
} from '../../lib/tafsir';
import { useStore } from '../../store';
import { useReaderText } from '../../components/ReaderTextControls';
import { clampReaderFontSize } from '../../lib/reader-text';
import { minTouch, radius, space } from '../../theme';
import { useTheme } from '../../theme/useTheme';

/**
 * The reading style the tafsir screens apply to the ayah and its commentary.
 * One hook so the reader, the settings sheet preview and any future reader
 * screen all use the same stored preferences.
 */
export function useTafsirReadingStyle() {
  const shared = useReaderText();
  const spacing = useStore((s) => s.settings.tafsirSpacing);
  return {
    textAlign: shared.align === 'right' ? ('right' as const) : shared.align === 'left' ? ('left' as const) : ('center' as const),
    writingDirection: 'rtl' as const,
    fontSize: shared.size,
    lineHeight: shared.lineHeight + (spacing === 'wide' ? 8 : 0),
  };
}

/** Header control that opens the reading settings for the tafsir screens. */
export function TafsirReadingSettings({ preview }: { preview?: string }) {
  const [open, setOpen] = useState(false);
  const { t, rtl } = useI18n();
  const { colors } = useTheme();
  const readingStyle = useTafsirReadingStyle();
  const { fontSize } = readingStyle;
  const spacing = useStore((s) => resolveTafsirSpacing(s.settings.tafsirSpacing));
  const update = useStore((s) => s.updateSettings);

  // The tafsir reads at the app's one reading size, so its buttons move that
  // size and every other reader follows.
  const adjust = (delta: number) => {
    const previous = useStore.getState().settings.readerFontSize;
    void update({ readerFontSize: clampReaderFontSize(previous + delta) });
  };

  const stepButton = (direction: -1 | 1) => {
    const disabled = direction < 0 ? fontSize <= TAFSIR_FONT_MIN : fontSize >= TAFSIR_FONT_MAX;
    return (
      <Pressable
        onPress={() => adjust(direction)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t(direction < 0 ? 'tafsir.smallerText' : 'tafsir.largerText')}
        accessibilityState={{ disabled }}
        style={[styles.tool, { borderColor: colors.border }]}
      >
        <Icon name={direction < 0 ? 'minus' : 'plus'} size={18} color={disabled ? colors.textFaint : colors.primary} />
      </Pressable>
    );
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('tafsir.readingSettings')}
        style={[styles.tool, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
      >
        <Icon name="sliders" size={18} color={colors.primary} />
      </Pressable>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('tafsir.readingSettings')}
        footer={<Button label={t('common.done')} onPress={() => setOpen(false)} />}
      >
        <View style={{ gap: space(4) }}>
          <View style={{ gap: space(2) }}>
            <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="semibold">{t('tafsir.textSize')}</T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>{t('tafsir.textSizeSub')}</T>
              </View>
              {stepButton(-1)}
              <T variant="body" weight="semibold" align="center" accessibilityLiveRegion="polite" style={{ minWidth: space(8) }}>
                {fontSize}
              </T>
              {stepButton(1)}
            </View>
          </View>

          <View style={{ gap: space(2) }}>
            <T variant="body" weight="semibold">{t('tafsir.lineSpacing')}</T>
            <Segmented<TafsirSpacing>
              options={[
                { key: 'normal', label: t('tafsir.spacingNormal') },
                { key: 'wide', label: t('tafsir.spacingWide') },
              ]}
              value={spacing}
              onChange={(value) => { void update({ tafsirSpacing: value }); }}
            />
          </View>

          <View style={{ gap: space(2) }}>
            <T variant="body" weight="semibold">{t('tafsir.align')}</T>
            <Segmented
              options={[
                { key: 'right', label: t('tafsir.alignRight') },
                { key: 'center', label: t('tafsir.alignCenter') },
                { key: 'left', label: t('tafsir.alignLeft') },
              ]}
              value={readingStyle.textAlign}
              onChange={(value) => { void update({ readerAlign: value }); }}
            />
            <T variant="tiny" color={colors.textFaint}>{t('tafsir.alignSub')}</T>
          </View>

          {preview ? (
            <View style={{ gap: space(2) }}>
              <T variant="tiny" color={colors.textFaint}>{t('tafsir.preview')}</T>
              <T
                variant="body"
                style={[readingStyle, { backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: space(3) }]}
              >
                {preview.length > 80 ? `${preview.slice(0, 80).trimEnd()}…` : preview}
              </T>
            </View>
          ) : null}

        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  tool: {
    minWidth: minTouch,
    minHeight: minTouch,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { alignItems: 'center', gap: space(2) },
});
