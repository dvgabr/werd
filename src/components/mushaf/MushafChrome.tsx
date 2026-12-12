import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { T } from '../Text';

/**
 * The ornament layer of the mushaf page: frame, surah band and cartouches.
 * It is decoration only; the text grid and the page sizing live in mushaf.tsx.
 */
export const MUSHAF = {
  paper: '#FBF4E4',
  paperEdge: '#F6EDD8',
  ink: '#17150F',
  rule: '#8A7748',
  ruleSoft: '#BCAA7C',
  gold: '#C6A96B',
  bandFill: '#F5EAD2',
};

/** A small flourish for the page frame corners. */
export function CornerOrnament({ size = 16, color = MUSHAF.rule, rotate = 0 }: { size?: number; color?: string; rotate?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={{ transform: [{ rotate: `${rotate}deg` }] }}>
      <G fill="none" stroke={color} strokeWidth={1.4} strokeLinecap="round">
        <Path d="M2 22 C2 10 10 2 22 2" />
        <Path d="M6 22 C6 13 13 6 22 6" strokeWidth={0.9} />
        <Path d="M9 15 C11 11 15 9 19 9 C15 13 13 15 9 15 Z" fill={color} fillOpacity={0.35} strokeWidth={0.8} />
      </G>
      <Circle cx={4.5} cy={4.5} r={1.6} fill={color} />
    </Svg>
  );
}

/** Double rule frame with corner flourishes, drawn around the page text. */
export function PageFrame({
  children,
  padding = 4,
  style,
}: {
  children: React.ReactNode;
  padding?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.frameOuter, { borderColor: MUSHAF.rule, padding }, style]}>
      <View style={[styles.frameInner, { borderColor: MUSHAF.ruleSoft }]}>
        {children}
        <View pointerEvents="none" style={[styles.corner, { top: 1, left: 1 }]}>
          <CornerOrnament size={12} rotate={0} color={MUSHAF.rule} />
        </View>
        <View pointerEvents="none" style={[styles.corner, { top: 1, right: 1 }]}>
          <CornerOrnament size={12} rotate={90} color={MUSHAF.rule} />
        </View>
        <View pointerEvents="none" style={[styles.corner, { bottom: 1, right: 1 }]}>
          <CornerOrnament size={12} rotate={180} color={MUSHAF.rule} />
        </View>
        <View pointerEvents="none" style={[styles.corner, { bottom: 1, left: 1 }]}>
          <CornerOrnament size={12} rotate={270} color={MUSHAF.rule} />
        </View>
      </View>
    </View>
  );
}

/** One end of the surah band: a floral rosette closed off with a rule. */
function BandCap({ flip = false, width = 62, height = 34 }: { flip?: boolean; width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 62 34" style={flip ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Rect x={0.5} y={0.5} width={61} height={33} rx={2} fill={MUSHAF.bandFill} stroke={MUSHAF.rule} strokeWidth={1} />
      <G fill="none" stroke={MUSHAF.rule} strokeWidth={0.9} strokeLinejoin="round">
        <Path d="M24 17 C24 11 29 7 33 5 C37 7 42 11 42 17 C42 23 37 27 33 29 C29 27 24 23 24 17 Z" />
        <Path d="M33 5 C33 12 33 22 33 29" strokeWidth={0.6} />
        <Path d="M24 17 C29 15 37 15 42 17" strokeWidth={0.6} />
        <Path d="M8 17 C12 13 15 13 18 17 C15 21 12 21 8 17 Z" />
        <Path d="M54 17 C50 13 47 13 44 17 C47 21 50 21 54 17 Z" />
      </G>
      <Circle cx={33} cy={17} r={2.6} fill={MUSHAF.gold} />
      <Circle cx={13} cy={17} r={1.5} fill={MUSHAF.gold} />
      <Circle cx={49} cy={17} r={1.5} fill={MUSHAF.gold} />
    </Svg>
  );
}

/** A small repeating motif that tiles across the middle of the band. */
function BandTile({ height = 34, width = 20 }: { height?: number; width?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 20 34">
      <G fill="none" stroke={MUSHAF.ruleSoft} strokeWidth={0.8}>
        <Path d="M10 6 L15 17 L10 28 L5 17 Z" />
        <Path d="M2 17 C5 13 7 13 10 17 M18 17 C15 21 13 21 10 17" />
      </G>
      <Circle cx={10} cy={17} r={1.2} fill={MUSHAF.gold} />
    </Svg>
  );
}

/** The ornamental band that opens a surah, with its name in a central cartouche. */
export function SurahBand({ name, width, height = 34 }: { name: string; width: number; height?: number }) {
  const capWidth = Math.min(64, Math.round(width * 0.18));
  const middle = Math.max(0, width - capWidth * 2 - 2);
  const tileWidth = Math.max(12, Math.round(height * 0.59));
  const tiles = Math.max(0, Math.floor(middle / tileWidth));
  return (
    <View style={[styles.band, { width, height }]}>
      <BandCap width={capWidth} height={height} />
      <View style={[styles.bandMiddle, { width: middle, height }]}>
        <View style={styles.tileRow} pointerEvents="none">
          {Array.from({ length: tiles }, (_, i) => (
            <BandTile key={i} height={height} width={tileWidth} />
          ))}
        </View>
        <View style={[styles.cartouche, { borderColor: MUSHAF.rule, backgroundColor: MUSHAF.paperEdge, paddingHorizontal: Math.round(height * 0.35) }]}>
          <View style={[styles.cartoucheTail, { backgroundColor: MUSHAF.gold, left: -3 }]} />
          <View style={[styles.cartoucheTail, { backgroundColor: MUSHAF.gold, right: -3 }]} />
          <SurahName name={name} height={height} />
        </View>
      </View>
      <BandCap width={capWidth} height={height} flip />
    </View>
  );
}

function SurahName({ name, height = 34 }: { name: string; height?: number }) {
  return (
    <T
      variant="title"
      weight="semibold"
      color={MUSHAF.ink}
      align="center"
      numberOfLines={1}
      style={{ fontSize: Math.max(10, Math.round(height * 0.44)), lineHeight: Math.max(12, height - 8) }}
    >
      {name}
    </T>
  );
}

/** A small ornamental plaque, used for the page number in the footer. */
export function PageCartouche({ label }: { label: string }) {
  return (
    <View style={[styles.plaque, { borderColor: MUSHAF.rule, backgroundColor: MUSHAF.paperEdge }]}>
      <Svg width={10} height={16} viewBox="0 0 10 16" style={styles.plaqueTail}>
        <Path d="M10 1 L2 8 L10 15" fill="none" stroke={MUSHAF.rule} strokeWidth={1} />
      </Svg>
      <T variant="tiny" color={MUSHAF.ink} style={{ writingDirection: 'rtl', paddingHorizontal: 4 }}>
        {label}
      </T>
      <Svg width={10} height={16} viewBox="0 0 10 16" style={styles.plaqueTail}>
        <Path d="M0 1 L8 8 L0 15" fill="none" stroke={MUSHAF.rule} strokeWidth={1} />
      </Svg>
    </View>
  );
}

/** Thin rule with a diamond in the middle, used above the footer. */
export function Divider({ width }: { width: number }) {
  return (
    <Svg width={Math.max(0, width)} height={8} viewBox={`0 0 ${Math.max(1, width)} 8`} preserveAspectRatio="none">
      <Line x1={0} y1={4} x2={Math.max(1, width)} y2={4} stroke={MUSHAF.ruleSoft} strokeWidth={0.8} />
      <G transform={`translate(${Math.max(1, width) / 2}, 4)`}>
        <Path d="M0 -3 L3 0 L0 3 L-3 0 Z" fill={MUSHAF.gold} />
      </G>
    </Svg>
  );
}

const styles = StyleSheet.create({
  frameOuter: { borderWidth: 1.2, borderRadius: 4, flex: 1 },
  frameInner: { borderWidth: 0.7, borderRadius: 2, position: 'relative', flex: 1 },
  corner: { position: 'absolute' },
  band: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  bandMiddle: { height: 34, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderBottomWidth: 1, borderColor: MUSHAF.rule, backgroundColor: MUSHAF.bandFill, overflow: 'hidden' },
  tileRow: { position: 'absolute', flexDirection: 'row', alignItems: 'center', opacity: 0.9 },
  cartouche: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 1, minWidth: 120, alignItems: 'center' },
  cartoucheTail: { position: 'absolute', width: 6, height: 6, borderRadius: 1, transform: [{ rotate: '45deg' }] },
  plaque: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 10, paddingHorizontal: 2, height: 22 },
  plaqueTail: { marginHorizontal: -1 },
});
