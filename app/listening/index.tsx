import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Field, Segmented } from '../../src/components/controls';
import { Screen } from '../../src/components/layout';
import { PlayerDock } from '../../src/components/PlayerDock';
import { space } from '../../src/theme';
import { surahLabel } from '../../src/content/quran';
import {
  STATION_GROUPS,
  SURAH_COUNT,
  normalizeArabic,
  searchReciters,
  searchStations,
  surahAudioUrl,
  type Reciter,
  type StationGroup,
} from '../../src/data/listening';
import { useListening } from '../../src/features/listening/player';

/**
 * Listening: live radio, and the Quran by surah.
 *
 * The shape is his: the two tabs sit at the very top, the list fills the middle,
 * and the player is docked at the bottom. Picking a reciter swaps the list for
 * that reciter's surahs, so a long list of reciters never stands between him and
 * a surah. The dock is the same player the rest of the app shows.
 */
export default function ListeningScreen() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const [tab, setTab] = useState<'radio' | 'surah'>('radio');
  const [stationQuery, setStationQuery] = useState('');
  const [reciterQuery, setReciterQuery] = useState('');
  const [surahQuery, setSurahQuery] = useState('');
  const [reciter, setReciter] = useState<Reciter | null>(null);

  const track = useListening((s) => s.track);
  const playing = useListening((s) => s.playing);
  const play = useListening((s) => s.play);
  const toggle = useListening((s) => s.toggle);

  const stations = useMemo(() => searchStations(stationQuery), [stationQuery]);
  const grouped = useMemo(
    () =>
      STATION_GROUPS.map((group: StationGroup) => ({
        group,
        rows: stations.filter((station) => station.group === group),
      })).filter((section) => section.rows.length > 0),
    [stations],
  );

  const reciters = useMemo(() => searchReciters(reciterQuery), [reciterQuery]);

  const surahs = useMemo(() => {
    const needle = normalizeArabic(surahQuery);
    return Array.from({ length: SURAH_COUNT }, (_, index) => index + 1).filter(
      (number) => !needle || normalizeArabic(surahLabel(number)).includes(needle),
    );
  }, [surahQuery]);

  const playStation = (stationId: string) => {
    const station = stations.find((entry) => entry.id === stationId);
    if (!station) return;
    if (track?.id === station.id) {
      toggle();
      return;
    }
    play({ id: station.id, kind: 'radio', title: station.name, subtitle: t('listening.live'), url: station.url });
  };

  const playSurah = (number: number, who: Reciter) => {
    const id = `${who.id}:${number}`;
    if (track?.id === id) {
      toggle();
      return;
    }
    play({
      id,
      kind: 'surah',
      title: surahLabel(number),
      subtitle: `${who.name} · ${number} / ${SURAH_COUNT}`,
      url: surahAudioUrl(who, number),
      reciterId: who.id,
      surah: number,
    });
  };

  return (
    <Screen scroll={false}>
      <View style={[styles.tabsBar, { borderBottomColor: colors.border }]}>
        <Segmented
          options={[
            { key: 'radio', label: t('listening.radio') },
            { key: 'surah', label: t('listening.quran') },
          ]}
          value={tab}
          onChange={(next) => setTab(next as 'radio' | 'surah')}
        />
      </View>

      <View style={[styles.searchRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <Icon name="search" size={16} color={colors.textFaint} />
        <Field
          value={tab === 'radio' ? stationQuery : reciter ? surahQuery : reciterQuery}
          onChangeText={tab === 'radio' ? setStationQuery : reciter ? setSurahQuery : setReciterQuery}
          placeholder={
            tab === 'radio'
              ? t('listening.searchStation')
              : reciter
                ? t('listening.searchSurah')
                : t('listening.searchReciter')
          }
          style={styles.search}
          returnKeyType="search"
        />
      </View>

      {tab === 'surah' && reciter ? (
        <Pressable
          onPress={() => {
            setReciter(null);
            setSurahQuery('');
          }}
          accessibilityRole="button"
          accessibilityLabel={t('listening.changeReciter')}
          style={[styles.reciterRow, { borderBottomColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
        >
          <T variant="small" weight="semibold" color={colors.primary} style={{ flex: 1 }}>{reciter.name}</T>
          <T variant="tiny" color={colors.textMuted}>{t('listening.changeReciter')}</T>
          <Icon name="chevron" size={16} color={colors.textMuted} flip={rtl} />
        </Pressable>
      ) : null}

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: space(4) }} showsVerticalScrollIndicator={false}>
        {tab === 'radio' ? (
          grouped.length === 0 ? (
            <T variant="small" color={colors.textMuted} align="center" style={{ marginTop: space(8) }}>{t('listening.noResults')}</T>
          ) : (
            grouped.map((section) => (
              <View key={section.group}>
                <T variant="tiny" weight="medium" color={colors.textFaint} style={styles.groupTitle}>
                  {t(`listening.group.${section.group}`)}
                </T>
                <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
                  {section.rows.map((station, index) => {
                    const active = track?.id === station.id;
                    return (
                      <Pressable
                        key={station.id}
                        onPress={() => playStation(station.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={station.name}
                        style={[
                          styles.row,
                          { flexDirection: rtl ? 'row-reverse' : 'row' },
                          index < section.rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <T variant="body" weight={active ? 'semibold' : 'regular'} color={active ? colors.primary : colors.text}>
                            {station.name}
                          </T>
                          {station.group === 'reciters' ? null : (
                            <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>{station.provider}</T>
                          )}
                        </View>
                        {active ? <Icon name={playing ? 'pause' : 'play'} size={14} color={colors.primary} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))
          )
        ) : reciter ? (
          surahs.length === 0 ? (
            <T variant="small" color={colors.textMuted} align="center" style={{ marginTop: space(8) }}>{t('listening.noResults')}</T>
          ) : (
            <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
              {surahs.map((number, index) => {
                const active = track?.id === `${reciter.id}:${number}`;
                return (
                  <Pressable
                    key={number}
                    onPress={() => playSurah(number, reciter)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${surahLabel(number)} · ${reciter.name}`}
                    style={[
                      styles.row,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      index < surahs.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                    ]}
                  >
                    <T variant="tiny" color={active ? colors.primary : colors.textFaint} style={styles.number}>{String(number)}</T>
                    <T variant="body" weight={active ? 'semibold' : 'regular'} color={active ? colors.primary : colors.text} style={{ flex: 1 }}>
                      {surahLabel(number)}
                    </T>
                    {active ? <Icon name={playing ? 'pause' : 'play'} size={14} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
          )
        ) : reciters.length === 0 ? (
          <T variant="small" color={colors.textMuted} align="center" style={{ marginTop: space(8) }}>{t('listening.noResults')}</T>
        ) : (
          <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
            {reciters.map((entry, index) => (
              <Pressable
                key={entry.id}
                onPress={() => {
                  setReciter(entry);
                  setSurahQuery('');
                }}
                accessibilityRole="button"
                accessibilityLabel={`${entry.name} · ${entry.riwayah}`}
                style={[
                  styles.row,
                  { flexDirection: rtl ? 'row-reverse' : 'row' },
                  index < reciters.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <T variant="body">{entry.name}</T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>{entry.riwayah}</T>
                </View>
                <Icon name="chevron" size={16} color={colors.textFaint} flip={rtl} />
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <PlayerDock variant="full" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabsBar: { paddingHorizontal: space(4), paddingTop: space(2), paddingBottom: space(3), borderBottomWidth: StyleSheet.hairlineWidth },
  searchRow: { alignItems: 'center', gap: space(2), paddingHorizontal: space(4), paddingVertical: space(3) },
  search: { flex: 1, height: 42 },
  reciterRow: { alignItems: 'center', gap: space(2), paddingHorizontal: space(4), paddingVertical: space(3), borderBottomWidth: StyleSheet.hairlineWidth },
  groupTitle: { paddingHorizontal: space(4), paddingTop: space(4), paddingBottom: space(2) },
  row: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  number: { width: 26 },
});
