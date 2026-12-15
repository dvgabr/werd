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
  hero: string;
  heroInk: string;
  heroMuted: string;
  heroRule: string;
  ringTrack: string;
};

export const light: Palette = {
  bg: '#F4F3F0',
  surface: '#FAF9F7',
  surfaceAlt: '#ECEAE6',
  text: '#22201C',
  textMuted: '#54514B',
  textFaint: '#635F58',
  border: '#E2DFD9',
  borderStrong: '#837D74',
  primary: '#14676A',
  primarySoft: '#E2EDEC',
  onPrimary: '#FFFFFF',
  sage: '#8C9A93',
  success: '#1E5E45',
  warning: '#74501A',
  error: '#9C3B3E',
  track: '#E2DFD9',
  overlay: 'rgba(34,32,28,0.42)',
  hero: '#10474A',
  heroInk: '#F6F8F7',
  heroMuted: '#C3D6D5',
  heroRule: '#3B7376',
  ringTrack: '#E2DFD9',
};

export const dark: Palette = {
  bg: '#0C0E14',
  surface: '#141821',
  surfaceAlt: '#1B2029',
  text: '#EEF0F5',
  textMuted: '#A9B0C0',
  textFaint: '#A2ABBB',
  border: '#222836',
  borderStrong: '#333B4D',
  primary: '#069683',
  primarySoft: '#0dcdb311',
  onPrimary: '#14100A',
  sage: '#B7A98F',
  success: '#5FBF8F',
  warning: '#E0A94F',
  error: '#E5817A',
  track: '#222836',
  overlay: 'rgba(0,0,0,0.60)',
  hero: '#0E3A3A',
  heroInk: '#EEF8F6',
  heroMuted: '#B4D2CE',
  heroRule: '#2F6E69',
  ringTrack: '#262D3B',
};

export const palettes = { light, dark } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const minTouch = 44;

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

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };

const levels = {
  display: { size: 30, line: 42 },
  heading: { size: 24, line: 34 },
  title: { size: 20, line: 29 },
  body: { size: 16, line: 24 },
  label: { size: 13, line: 20 },
} as const;
// Legacy variant names map to five UI type sizes. Readers retain their own size settings.
export const typeScale = {
  display: levels.display, h1: levels.heading, h2: levels.title, title: levels.title,
  body: levels.body, small: levels.label, tiny: levels.label,
} as const;

export function resolveScheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'system') return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
  return mode;
}
