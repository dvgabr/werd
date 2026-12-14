import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Button, Segmented } from '../../src/components/controls';
import { Card, PageHeader, Screen } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { num } from '../../src/lib/format';
import { surahLabel } from '../../src/content/quran';
import { RADIO_STATIONS, RECITERS, SURAH_COUNT, surahAudioUrl, type Reciter } from '../../src/data/listening';

type NowPlaying = { kind: 'radio' | 'surah'; title: string; subtitle: string };

/**
 * Listening: live radio, and the Quran by surah with a choice of reciters.
 *
 * One player is reused for everything, so switching a station or a surah
 * replaces the source instead of stacking players. A stream that does not load,
 * or a phone with no connection, ends in a visible message and a stopped
 * player rather than a spinner that never resolves.
 */
export default function ListeningScreen() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const player = useAudioPlayer();
  const status = useAudioPlayerStatus(player);
  // The watchdog reads the live status, not the value captured when play ran.
  const statusRef = useRef(false);
  useEffect(() => {
    statusRef.current = status.playing || status.isBuffering;
  }, [status.playing, status.isBuffering]);
  const [tab, setTab] = useState<'radio' | 'surah'>('radio');
  const [reciter, setReciter] = useState<Reciter>(RECITERS[0]);
  const [now, setNow] = useState<NowPlaying | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);

  const play = useCallback(
    async (url: string, next: NowPlaying) => {
      setFailure(null);
      setLoading(true);
      try {
        if (currentUrl === url) {
          if (status.playing) player.pause();
          else player.play();
          setLoading(false);
          return;
        }
        setCurrentUrl(url);
        setNow(next);
        player.replace({ uri: url });
        player.play();
        // A stream that never starts must say so instead of looking like it is
        // playing. Ten seconds is long enough for a live stream to buffer.
        if (watchdog.current) clearTimeout(watchdog.current);
        watchdog.current = setTimeout(() => {
          if (!statusRef.current) {
            setFailure(t('listening.failedBody'));
            setNow(null);
            setCurrentUrl(null);
            player.pause();
          }
        }, 10000);
      } catch (error) {
        setCurrentUrl(null);
        setNow(null);
        setFailure(error instanceof Error ? error.message : t('listening.failedBody'));
      } finally {
        setLoading(false);
      }
    },
    [player, status.playing, t, currentUrl],
  );

  const stop = () => {
    player.pause();
    setNow(null);
    setCurrentUrl(null);
  };

  const playingThis = (url: string) => Boolean(now && currentUrl === url && status.playing);

  const surahs = useMemo(
    () => Array.from({ length: SURAH_COUNT }, (_, index) => ({ number: index + 1, name: surahLabel(index + 1) })),
    [],
  );

  const playerFailed = Boolean(status.playbackState?.includes('error'));

  return (
    <Screen>
      <PageHeader title={t('listening.title')} subtitle={t('listening.subtitle')} />
      <Card>
        <Segmented
          options={[
            { key: 'radio', label: t('listening.radio') },
            { key: 'surah', label: t('listening.quran') },
          ]}
          value={tab}
          onChange={(next) => setTab(next as 'radio' | 'surah')}
        />
        {now ? (
          <View style={[styles.nowRow, { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={[styles.nowIcon, { backgroundColor: colors.primary }]}>
              <Icon name={status.playing ? 'pause' : 'play'} size={14} color={colors.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.textFaint}>{t('listening.nowPlaying')}</T>
              <T variant="small" weight="semibold" style={{ marginTop: 2 }}>{now.title}</T>
              <T variant="tiny" color={colors.textMuted} style={{ marginTop: 2 }}>{now.subtitle}</T>
            </View>
            <Button
              variant="ghost"
              label={status.playing ? t('listening.pause') : t('listening.play')}
              onPress={() => (status.playing ? player.pause() : player.play())}
              style={{ height: 40 }}
            />
            <Pressable onPress={stop} accessibilityRole="button" accessibilityLabel={t('listening.stop')} hitSlop={8}>
              <Icon name="close" size={16} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}
        {failure || playerFailed ? (
          <T variant="tiny" color={colors.error} style={{ marginTop: space(2) }}>
            {failure ?? t('listening.failedBody')}
          </T>
        ) : null}
        {loading ? (
          <T variant="tiny" color={colors.textMuted} style={{ marginTop: space(2) }}>
            {t('listening.loading')}
          </T>
        ) : null}
      </Card>

      {tab === 'radio' ? (
        <>
          <T variant="tiny" color={colors.textFaint} style={styles.note}>{t('listening.radioNote')}</T>
          {RADIO_STATIONS.map((station) => {
            const active = playingThis(station.url);
            const selected = now?.title === station.name;
            return (
              <Card key={station.id}>
                <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.icon, { backgroundColor: active ? colors.primary : colors.surfaceAlt }]}>
                    <Icon name="globe" size={16} color={active ? colors.onPrimary : colors.textMuted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="body" weight="semibold">{station.name}</T>
                    <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                      {`${t('listening.live')} · ${station.provider}`}
                    </T>
                  </View>
                  <Button
                    label={active ? t('listening.pause') : selected ? t('listening.resume') : t('listening.play')}
                    icon={active ? 'pause' : 'play'}
                    onPress={() =>
                      play(station.url, { kind: 'radio', title: station.name, subtitle: `${t('listening.live')} · ${station.provider}` })
                    }
                    style={{ height: 40 }}
                  />
                </View>
              </Card>
            );
          })}
        </>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.reciters}>
            {RECITERS.map((entry) => {
              const active = entry.id === reciter.id;
              return (
                <Pressable
                  key={entry.id}
                  onPress={() => setReciter(entry)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={entry.name}
                  style={[
                    styles.reciterChip,
                    {
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colors.primarySoft : colors.surface,
                    },
                  ]}
                >
                  <T variant="tiny" weight={active ? 'semibold' : 'regular'} color={active ? colors.primary : colors.textMuted}>
                    {entry.name}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ fontSize: 10, marginTop: 2 }}>{entry.riwayah}</T>
                </Pressable>
              );
            })}
          </ScrollView>
          <FlatList
            data={surahs}
            keyExtractor={(row) => String(row.number)}
            initialNumToRender={12}
            renderItem={({ item }) => {
              const url = surahAudioUrl(reciter, item.number);
              const active = playingThis(url);
              return (
                <Pressable
                  onPress={() =>
                    play(url, {
                      kind: 'surah',
                      title: surahLabel(item.number),
                      subtitle: `${reciter.name} · ${t('listening.surah')} ${num(item.number, lang)}`,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${surahLabel(item.number)} · ${reciter.name}`}
                  style={[styles.surahRow, { borderBottomColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                >
                  <View style={[styles.num, { backgroundColor: active ? colors.primary : colors.surfaceAlt }]}>
                    <T variant="tiny" weight="medium" color={active ? colors.onPrimary : colors.textMuted}>
                      {num(item.number, lang)}
                    </T>
                  </View>
                  <T variant="small" style={{ flex: 1 }}>{item.name}</T>
                  <Icon name={active ? 'pause' : 'play'} size={16} color={active ? colors.primary : colors.textFaint} />
                </Pressable>
              );
            }}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  nowRow: { alignItems: 'center', gap: space(2), marginTop: space(3), padding: space(2), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  nowIcon: { width: 30, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  note: { marginHorizontal: space(4), marginBottom: space(2) },
  row: { alignItems: 'center', gap: space(3) },
  icon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  reciters: { gap: space(2), paddingHorizontal: space(4), paddingVertical: space(2) },
  reciterChip: { paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  surahRow: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3), borderBottomWidth: StyleSheet.hairlineWidth },
  num: { width: 30, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
