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
  const family =
    variant === 'quran'
      ? quranFamily(quranFont)
      // The dhikr text wears the same face as the Quran: the Uthmanic Hafs
      // file the app already ships. The wording is untouched; only the face
      // changes, so a dhikr reads like the mushaf it was written for.
      : variant === 'dhikr'
        ? 'Hafs'
      : variant === 'display'
        ? fontFamilyFor(uiFont, 'semibold')
        : weight === 'semibold'
          ? fontFamilyFor(uiFont, 'semibold')
          : weight === 'medium'
            ? fontFamilyFor(uiFont, 'medium')
            : fontFamilyFor(uiFont, 'regular');

  // The Uthmanic Hafs file carries no glyph for the Arabic comma, so it comes
  // out as the font's placeholder ornament. Swapping it for the Latin comma on
  // the way to the screen keeps the wording and the punctuation exactly as
  // stored, and the sentence still reads with a comma in the same place.
  const body = variant === 'dhikr' && typeof rest.children === 'string' ? rest.children.replace(/\u060C/g, ',') : rest.children;

  return (
    <RNText
      {...rest}
      style={[
        styles.base,
        {
          fontFamily: family,
          // Hafs sets smaller and tighter than the reading face, so the dhikr
          // size and leading go up rather than staying at the old 19/34.
          fontSize: variant === 'quran' ? 22 : variant === 'dhikr' ? 23 : scale.size,
          lineHeight: variant === 'quran' ? 40 : variant === 'dhikr' ? 46 : scale.line,
          color: color ?? (muted ? colors.textMuted : colors.text),
          textAlign,
          writingDirection: rtl ? 'rtl' : 'ltr',
        },
        style,
      ]}
    >
      {body}
    </RNText>
  );
}

const styles = StyleSheet.create({
  base: { includeFontPadding: false },
});
