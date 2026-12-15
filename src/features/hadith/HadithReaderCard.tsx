import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { T } from '../../components/Text';
import { Icon } from '../../components/Icon';
import { Card } from '../../components/layout';
import { minTouch, space } from '../../theme';

/**
 * One hadith, drawn the same way everywhere it is read: the text and its
 * reference in a card, with the copy and share buttons. The navigation row lives
 * in `ReaderPager`, which the tafsir screen uses too, so both readers keep the
 * same controls in the same place.
 */
export function HadithReaderCard({
  text,
  reference,
  onCopy,
  onShare,
  copied = false,
  fontSize,
  lineHeight,
  textAlign,
  children,
}: {
  text: string;
  reference: string;
  onCopy: () => void;
  onShare: () => void;
  copied?: boolean;
  fontSize?: number;
  lineHeight?: number;
  textAlign?: 'left' | 'center' | 'right';
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  return (
    <View style={{ gap: space(3) }}>
      <Card>
        <T variant="dhikr" style={{ fontSize, lineHeight, textAlign }}>
          {text}
        </T>
        <View style={[styles.foot, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
            {reference}
          </T>
          <Pressable
            onPress={onCopy}
            hitSlop={10}
            style={[styles.action, { borderColor: colors.border }]}
            accessibilityRole="button"
            accessibilityLabel={copied ? t('tafsir.copied') : t('hadithReader.copy')}
          >
            <Icon name={copied ? 'check' : 'copy'} size={14} color={copied ? colors.primary : colors.textMuted} />
          </Pressable>
          <Pressable
            onPress={onShare}
            hitSlop={10}
            style={[styles.action, { borderColor: colors.border }]}
            accessibilityRole="button"
            accessibilityLabel={t('hadithReader.share')}
          >
            <Icon name="share" size={14} color={colors.textMuted} />
          </Pressable>
        </View>
      </Card>

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  foot: { alignItems: 'center', gap: space(2), marginTop: space(3) },
  action: {
    width: minTouch,
    height: minTouch,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
