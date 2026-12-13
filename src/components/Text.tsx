import React from 'react';
import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { useSettings } from '../store';
import { fontFamilyFor, quranFamily } from '../theme/fonts';
import { typeScale } from '../theme';

export type TVariant =
  | 'display'
  | 'h1'
  | 'h2'
  | 'title'
  | 'body'
  | 'small'
  | 'tiny'
  | 'quran'
  | 'dhikr'
  | 'number';

type Props = TextProps & {
  variant?: TVariant;
  weight?: 'regular' | 'medium' | 'semibold';
  color?: string;
  align?: 'start' | 'center' | 'end';
  muted?: boolean;
};

export function T({ variant = 'body', weight, color, align = 'start', muted, style, ...rest }: Props) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  const uiFont = useSettings((s) => s.fontFamily);
  const quranFont = useSettings((s) => s.quranFont);
  const textAlign: TextStyle['textAlign'] =
    align === 'center' ? 'center' : align === 'end' ? (rtl ? 'left' : 'right') : rtl ? 'right' : 'left';

  const scale = variant === 'quran' || variant === 'dhikr' || variant === 'number' ? typeScale.body : typeScale[variant];
  // Arabic headings use a dedicated face; body keeps the user's font choice.
  const arabicHeading = rtl && (variant === 'display' || variant === 'h1' || variant === 'h2');
  const family =
    variant === 'quran'
      ? quranFamily(quranFont)
      : arabicHeading ? 'ArefRuqaaBold'
      : variant === 'display'
        ? fontFamilyFor(uiFont, 'semibold')
        : weight === 'semibold'
          ? fontFamilyFor(uiFont, 'semibold')
          : weight === 'medium'
            ? fontFamilyFor(uiFont, 'medium')
            : fontFamilyFor(uiFont, 'regular');

  return (
    <RNText
      {...rest}
      style={[
        styles.base,
        {
          fontFamily: family,
          fontSize: variant === 'quran' ? 22 : variant === 'dhikr' ? 19 : scale.size,
          lineHeight: variant === 'quran' ? 40 : variant === 'dhikr' ? 34 : scale.line,
          color: color ?? (muted ? colors.textMuted : colors.text),
          textAlign,
          writingDirection: rtl ? 'rtl' : 'ltr',
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  base: { includeFontPadding: false },
});
