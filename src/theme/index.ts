import { Appearance } from 'react-native';
import type { ThemeMode } from '../types';

export type Palette = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  textFaint: string;
  border: string;
  borderStrong: string;
  primary: string;
  primarySoft: string;
  onPrimary: string;
  sage: string;
  success: string;
  warning: string;
  error: string;
  track: string;
  overlay: string;
};

export const light: Palette = {
  bg: '#F7F6F1',
  surface: '#FFFFFF',
  surfaceAlt: '#F0EEE5',
  text: '#242824',
  textMuted: '#5F645D',
  textFaint: '#92958E',
  border: '#E5E2D6',
  borderStrong: '#D3CFBF',
  primary: '#205D4B',
  primarySoft: '#E6EFEA',
  onPrimary: '#FFFFFF',
  sage: '#A6B9A6',
  success: '#1F7A5C',
  warning: '#B8842B',
  error: '#C0554F',
  track: '#E5E2D6',
  overlay: 'rgba(20,24,21,0.38)',
};

export const dark: Palette = {
  bg: '#0C0E14',
  surface: '#141821',
  surfaceAlt: '#1B2029',
  text: '#EEF0F5',
  textMuted: '#A9B0C0',
  textFaint: '#78808F',
  border: '#222836',
  borderStrong: '#333B4D',
  primary: '#12c3ab',
  primarySoft: '#12c3ab33',
  onPrimary: '#14100A',
  sage: '#B7A98F',
  success: '#5FBF8F',
  warning: '#E0A94F',
  error: '#E5817A',
  track: '#222836',
  overlay: 'rgba(0,0,0,0.60)',
};

export const palettes = { light, dark } as const;

export const space = (n: number) => n * 4;


/** Elevation tokens. Every raised surface takes its shadow from here. */
export const shadows = {
  card: {
    shadowColor: '#2A2A22',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  floating: {
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  dragging: {
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
} as const;

export const radius = { sm: 10, md: 16, lg: 20, xl: 26, pill: 999 };

export const typeScale = {
  display: { size: 32, line: 44 },
  h1: { size: 25, line: 34 },
  h2: { size: 20, line: 29 },
  title: { size: 17, line: 25 },
  body: { size: 15, line: 24 },
  small: { size: 13, line: 20 },
  tiny: { size: 11.5, line: 17 },
} as const;

export function resolveScheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'system') return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
  return mode;
}
