import { useColorScheme } from 'react-native';
import { useSettings } from '../store';
import { dark, light, resolveScheme, type Palette } from './index';

export function useTheme(): { colors: Palette; scheme: 'light' | 'dark' } {
  const mode = useSettings((s) => s.theme);
  const system = useColorScheme();
  const scheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : resolveScheme(mode);
  return { colors: scheme === 'dark' ? dark : light, scheme };
}
