import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { T } from './Text';
import { Icon } from './Icon';
import { radius, space } from '../theme';
import { clockTime } from '../data/listening';
import { useListening } from '../features/listening/player';

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

/**
 * The player, docked at the bottom.
 *
 * `full` is the player on the listening screen: seek, play/pause, next and
 * previous, speed and close. `compact` is the same player everywhere else in
 * the app, so the sound stays reachable after leaving the screen. Both read the
 * one player in features/listening/player, so they always agree.
 */
export function PlayerDock({ variant }: { variant: 'full' | 'compact' }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const track = useListening((s) => s.track);
  const playing = useListening((s) => s.playing);
  const buffering = useListening((s) => s.buffering);
  const position = useListening((s) => s.position);
  const duration = useListening((s) => s.duration);
  const failure = useListening((s) => s.failure);
  const rate = useListening((s) => s.rate);
  const toggle = useListening((s) => s.toggle);
  const seek = useListening((s) => s.seek);
  const step = useListening((s) => s.step);
  const setRate = useListening((s) => s.setRate);
  const stop = useListening((s) => s.stop);

  if (!track) return null;
  const surah = track.kind === 'surah';
  const seekable = surah && duration > 0;
  const progress = seekable ? Math.min(1, Math.max(0, position / duration)) : 0;

  const title = (
    <Pressable
      onPress={() => router.push('/listening')}
      accessibilityRole="button"
      accessibilityLabel={`${t('listening.nowPlaying')}: ${track.title}`}
      style={{ flex: 1 }}
    >
      <T variant="small" weight="semibold" numberOfLines={1}>{track.title}</T>
      <T variant="tiny" color={colors.textFaint} numberOfLines={1} style={{ marginTop: 1 }}>
        {failure ? t('listening.failedShort') : buffering && !playing ? t('listening.loading') : track.subtitle}
      </T>
    </Pressable>
  );

  if (variant === 'compact') {
    return (
      <View style={[styles.shell, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        {progress > 0 ? (
          <View style={[styles.progressTrack, { backgroundColor: colors.track, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={[styles.progressFill, { backgroundColor: colors.primary, width: `${progress * 100}%` }]} />
          </View>
        ) : null}
        <View style={[styles.compactRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          {title}
          <Pressable
            onPress={toggle}
            accessibilityRole="button"
            accessibilityLabel={playing ? t('listening.pause') : t('listening.play')}
            style={[styles.small, { backgroundColor: colors.primary }]}
            hitSlop={6}
          >
            <Icon name={playing ? 'pause' : 'play'} size={16} color={colors.onPrimary} />
          </Pressable>
          <Pressable onPress={stop} accessibilityRole="button" accessibilityLabel={t('listening.close')} style={styles.close} hitSlop={8}>
            <Icon name="close" size={16} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.shell,
        styles.fullShell,
        { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: insets.bottom + space(3) },
      ]}
    >
      <View style={[styles.headRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {title}
        {surah ? (
          <Pressable
            onPress={() => setRate(SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length] ?? 1)}
            accessibilityRole="button"
            accessibilityLabel={t('listening.speed')}
            accessibilityValue={{ text: `${rate}x` }}
            style={[styles.pill, { borderColor: colors.border }]}
          >
            <T variant="tiny" weight="medium" color={colors.textMuted} style={styles.ltr}>{`${rate}x`}</T>
          </Pressable>
        ) : null}
        <Pressable onPress={stop} accessibilityRole="button" accessibilityLabel={t('listening.close')} style={styles.close} hitSlop={8}>
          <Icon name="close" size={18} color={colors.textMuted} />
        </Pressable>
      </View>

      {seekable ? <SeekBar position={position} duration={duration} onSeek={seek} /> : null}

      <View style={[styles.controls, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {surah ? (
          <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel={t('listening.prevSurah')} style={styles.side} hitSlop={8}>
            <Icon name="next" size={20} color={colors.textMuted} flip />
          </Pressable>
        ) : (
          <View style={styles.side} />
        )}
        <Pressable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={playing ? t('listening.pause') : t('listening.play')}
          style={[styles.big, { backgroundColor: colors.primary }]}
        >
          <Icon name={playing ? 'pause' : 'play'} size={26} color={colors.onPrimary} />
        </Pressable>
        {surah ? (
          <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel={t('listening.nextSurah')} style={styles.side} hitSlop={8}>
            <Icon name="next" size={20} color={colors.textMuted} />
          </Pressable>
        ) : (
          <View style={styles.side} />
        )}
      </View>

      {seekable ? (
        <View style={[styles.times, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <T variant="tiny" color={colors.textFaint} style={styles.ltr}>{clockTime(position)}</T>
          <T variant="tiny" color={colors.textFaint} style={styles.ltr}>{`-${clockTime(Math.max(0, duration - position))}`}</T>
        </View>
      ) : null}

      {failure ? (
        <T variant="tiny" color={colors.error} align="center">{t('listening.failedBody')}</T>
      ) : null}
    </View>
  );
}

function SeekBar({ position, duration, onSeek }: { position: number; duration: number; onSeek: (seconds: number) => void }) {
  const { colors } = useTheme();
  const { rtl, t } = useI18n();
  const [width, setWidth] = useState(0);
  const ratio = duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;

  // Where inside the bar the press landed: native reports locationX, the web
  // build reports it on the responder event with offsetX as a fallback.
  const seekTo = (event: { nativeEvent: Record<string, unknown> }) => {
    const native = event.nativeEvent as { locationX?: number; offsetX?: number };
    const x = typeof native.locationX === 'number' ? native.locationX : native.offsetX;
    if (!width || !duration || typeof x !== 'number' || !Number.isFinite(x)) return;
    const share = rtl ? 1 - x / width : x / width;
    onSeek(Math.max(0, Math.min(duration, share * duration)));
  };

  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onResponderRelease={seekTo}
      accessibilityRole="adjustable"
      accessibilityLabel={t('listening.seek')}
      accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(position) }}
      style={styles.seek}
    >
      <View style={[styles.seekTrack, { backgroundColor: colors.track, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <View style={[styles.seekFill, { backgroundColor: colors.primary, width: `${ratio * 100}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { borderTopWidth: StyleSheet.hairlineWidth },
  fullShell: { paddingTop: space(3), paddingHorizontal: space(4), gap: space(2) },
  progressTrack: { height: 2 },
  progressFill: { height: 2 },
  compactRow: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(2) },
  headRow: { alignItems: 'center', gap: space(3) },
  pill: { paddingHorizontal: space(2), paddingVertical: 4, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, minWidth: 44, alignItems: 'center' },
  ltr: { fontVariant: ['tabular-nums'], writingDirection: 'ltr' },
  close: { padding: space(1) },
  small: { width: 34, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  controls: { alignItems: 'center', justifyContent: 'center', gap: space(8), marginTop: space(1) },
  side: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  big: { width: 60, height: 60, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  seek: { paddingVertical: space(1) },
  seekTrack: { height: 3, borderRadius: 2, overflow: 'hidden' },
  seekFill: { height: 3, borderRadius: 2 },
  times: { justifyContent: 'space-between' },
});
