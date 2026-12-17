import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { useStore } from '../store';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { T } from './Text';
import { Icon } from './Icon';
import { radius, space } from '../theme';
import { getWorksDownloadState, retryWorksDownload, subscribeWorksDownload } from '../lib/works-download';
import type { WorksDownloadState } from '../lib/works-download-state';

const TAB_ROUTES = new Set(['/', '/worship', '/adhkar', '/progress', '/profile']);

/**
 * The state of the first-launch prefetch, said plainly: what is downloading,
 * what needs a connection, and what stopped part-way. It disappears once the
 * text is on the device, and it never blocks the app: a surah he opens still
 * downloads on its own.
 */
export function WorksDownloadBar() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const writeError = useStore((s) => s.writeError);
  const [state, setState] = useState<WorksDownloadState>(getWorksDownloadState);

  useEffect(() => subscribeWorksDownload(() => setState(getWorksDownloadState())), []);

  if (writeError) return null;
  if (state.phase === 'idle' || state.phase === 'done') return null;

  const downloading = state.phase === 'downloading';
  const message = downloading
    ? t('works.downloading', { done: state.done, total: state.total })
    : state.phase === 'needs-connection'
      ? t('works.needsConnection')
      : t('works.interrupted', { done: state.done, total: state.total });

  const tint = downloading ? colors.textMuted : colors.bg;

  return (
    <View
      style={[
        styles.wrap,
        // On a reader the bar sits above the pinned controls at the bottom of
        // the screen instead of over them; on a tab it clears the tab bar.
        { bottom: insets.bottom + (TAB_ROUTES.has(pathname) ? 78 : 104) },
      ]}
      pointerEvents="box-none"
    >
      <View style={[styles.bar, { backgroundColor: downloading ? colors.surface : (colors.warning ?? '#8A5A00') }]}>
        <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Icon name={downloading ? 'download' : 'bell'} size={14} color={tint} />
          <T variant="small" color={tint} style={{ flex: 1 }}>
            {message}
          </T>
        </View>
        {downloading ? null : (
          <Pressable
            onPress={() => void retryWorksDownload()}
            hitSlop={8}
            accessibilityRole="button"
            style={{ alignSelf: rtl ? 'flex-start' : 'flex-end' }}
          >
            <T variant="small" color={colors.bg} weight="semibold">
              {t('works.retry')}
            </T>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space(4), right: space(4), zIndex: 39 },
  bar: {
    gap: space(2),
    borderRadius: radius.md,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  row: { alignItems: 'center', gap: space(2) },
});
