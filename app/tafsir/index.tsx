import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Meter } from '../../src/components/Bars';
import { Button } from '../../src/components/controls';
import { Sheet } from '../../src/components/Sheet';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { quranProvider, surahDisplayName } from '../../src/content';
import { latinDigits } from '../../src/lib/format';
import {
  parseTafsirRefId,
  tafsirReadsBySurah,
  tafsirSourceProgress,
} from '../../src/lib/tafsir';
import {
  TAFSIR_SOURCES,
  resolveTafsirSource,
} from '../../src/data/tafsir-sources';
import {
  TAFSIR_SURAH_COUNT,
  cancelTafsirDownload,
  clearTafsirSourceCache,
  downloadTafsirSource,
  getTafsirDownloadState,
  subscribeTafsirDownload,
  tafsirCachedSurahCount,
} from '../../src/lib/tafsir-data';

export default function TafsirScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const tafsirReads = useStore((s) => s.tafsirReads);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const today = useStore((s) => s.date);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [cached, setCached] = useState<Record<string, number>>({});
  const [cacheVersion, setCacheVersion] = useState(0);
  const [clearTarget, setClearTarget] = useState<'selected' | 'all' | null>(null);
  const [clearing, setClearing] = useState(false);
  const download = useSyncExternalStore(
    subscribeTafsirDownload,
    getTafsirDownloadState,
    getTafsirDownloadState,
  );

  // Recount after a download, cancel, or deletion; one directory read per source.
  useEffect(() => {
    let alive = true;
    Promise.all(
      TAFSIR_SOURCES.map(async (item) => [item.id, await tafsirCachedSurahCount(item.id)] as const),
    )
      .then((entries) => {
        if (alive) setCached(Object.fromEntries(entries));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [cacheVersion]);

  // A bulk download can finish while another screen is open; refresh once it stops.
  useEffect(
    () =>
      subscribeTafsirDownload(() => {
        const state = getTafsirDownloadState();
        if (state && !state.running) setCacheVersion((version) => version + 1);
      }),
    [],
  );

  const source = resolveTafsirSource(settings.tafsirSource);
  const target = Math.max(1, settings.tafsirDailyTarget ?? 1);
  const readToday = tafsirReads.filter((read) => read.readAt.slice(0, 10) === today).length;
  const overall = useMemo(() => tafsirSourceProgress(tafsirReads, source.id), [tafsirReads, source.id]);
  const bySurah = useMemo(() => tafsirReadsBySurah(tafsirReads, source.id), [tafsirReads, source.id]);

  const lastRef = parseTafsirRefId(settings.tafsirLastId);
  const lastSurah =
    lastRef && lastRef.sourceId === source.id ? quranProvider.surah(lastRef.surah) : null;

  const surahsDone = useMemo(
    () =>
      quranProvider.surahs.filter((surah) => {
        const read = bySurah.get(surah.n)?.size ?? 0;
        return read >= surah.ayahs.length;
      }).length,
    [bySurah],
  );

  const selectedCached = source.bundled ? TAFSIR_SURAH_COUNT : (cached[source.id] ?? 0);
  const active = download && download.sourceId === source.id ? download : null;
  const downloading = Boolean(active?.running);
  const downloadPercent =
    active && active.total ? Math.round((Math.min(active.done, active.total) / active.total) * 100) : 0;
  const anyDownloaded = TAFSIR_SOURCES.some(
    (item) => !item.bundled && (cached[item.id] ?? 0) > 0,
  );

  const selectSource = (id: string) => {
    updateSettings({ tafsirSource: id }).catch(() => {});
    setPickerOpen(false);
    // Choosing a source starts its download immediately; reading a single surah
    // still works if this is stopped or fails.
    if (id !== 'muyassar' && (cached[id] ?? 0) < TAFSIR_SURAH_COUNT) {
      downloadTafsirSource(id).catch(() => {});
    }
  };

  const confirmClear = async () => {
    if (!clearTarget) return;
    setClearing(true);
    const ids =
      clearTarget === 'all'
        ? TAFSIR_SOURCES.filter((item) => !item.bundled).map((item) => item.id)
        : [source.id];
    for (const id of ids) await clearTafsirSourceCache(id);
    setClearing(false);
    setClearTarget(null);
    setCacheVersion((version) => version + 1);
  };

  return (
    <>
      <Screen>
        <PageHeader title={t('tafsir.title')} subtitle={t('tafsir.subtitle')} />

        <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
          <Pressable onPress={() => setPickerOpen(true)} accessibilityRole="button">
            <Card>
              <View style={[styles.sourceCard, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="book" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="tiny" color={colors.textFaint}>
                    {t('tafsir.source')}
                  </T>
                  <T variant="body" weight="semibold">
                    {lang === 'ar' ? source.nameAr : source.nameEn}
                  </T>
                  <T variant="tiny" color={colors.textMuted} numberOfLines={1}>
                    {lang === 'ar' ? source.authorAr : source.authorEn}
                  </T>
                </View>
                <View style={[styles.stateChip, { backgroundColor: colors.surfaceAlt }]}>
                  <T
                    variant="tiny"
                    color={source.bundled || selectedCached >= TAFSIR_SURAH_COUNT ? colors.primary : colors.textMuted}
                  >
                    {source.bundled
                      ? t('tafsir.bundled')
                      : downloading && active
                        ? `${latinDigits(String(active.done))} / ${latinDigits(String(active.total))}`
                        : selectedCached >= TAFSIR_SURAH_COUNT
                          ? t('tafsir.downloaded')
                          : t('tafsir.downloadOnDemand')}
                  </T>
                </View>
                <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
              </View>
            </Card>
          </Pressable>

          {!source.bundled ? (
            <Card>
              {downloading && active ? (
                <View style={{ gap: space(3) }}>
                  <View style={[styles.progressRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <T variant="small" weight="medium" style={{ flex: 1 }}>
                      {t('tafsir.downloadingAll')}
                    </T>
                    <T
                      variant="tiny"
                      weight="medium"
                      color={colors.textMuted}
                      style={{ writingDirection: 'ltr' }}
                    >
                      {`${latinDigits(String(active.done))} / ${latinDigits(String(active.total))} · ${latinDigits(String(downloadPercent))}%`}
                    </T>
                  </View>
                  <Meter percent={downloadPercent} height={5} />
                  <View style={[styles.downloadFoot, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <T variant="tiny" color={active.failed ? colors.warning : colors.textFaint} style={{ flex: 1 }}>
                      {active.failed
                        ? t('tafsir.downloadFailed').replace('{count}', latinDigits(String(active.failed)))
                        : t('tafsir.downloadHint')}
                    </T>
                    <Pressable
                      onPress={cancelTafsirDownload}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={t('tafsir.downloadCancel')}
                    >
                      <T variant="tiny" weight="medium" color={colors.error}>
                        {t('tafsir.downloadCancel')}
                      </T>
                    </Pressable>
                  </View>
                </View>
              ) : selectedCached >= TAFSIR_SURAH_COUNT ? (
                <View style={[styles.downloadComplete, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
                    <Icon name="check" size={18} color={colors.primary} strokeWidth={2.6} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="body" weight="medium" color={colors.primary}>
                      {t('tafsir.downloaded')}
                    </T>
                    <T variant="tiny" color={colors.textFaint}>
                      {t('tafsir.downloadedBody')}
                    </T>
                  </View>
                  <Pressable
                    onPress={() => setClearTarget('selected')}
                    hitSlop={8}
                    style={[styles.trashBtn, { borderColor: colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel={t('tafsir.removeDownload')}
                  >
                    <Icon name="trash" size={15} color={colors.error} />
                  </Pressable>
                </View>
              ) : (
                <View style={{ gap: space(3) }}>
                  <View style={[styles.downloadComplete, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}>
                      <Icon name="download" size={18} color={colors.textMuted} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T variant="body" weight="medium">
                        {t('tafsir.downloadAll')}
                      </T>
                      <T variant="tiny" color={colors.textFaint}>
                        {t('tafsir.downloadHint')}
                      </T>
                    </View>
                  </View>
                  {selectedCached > 0 ? (
                    <T variant="tiny" color={colors.textMuted}>
                      {t('tafsir.downloadPartial')
                        .replace('{done}', latinDigits(String(selectedCached)))
                        .replace('{total}', latinDigits(String(TAFSIR_SURAH_COUNT)))}
                    </T>
                  ) : null}
                  <Button
                    label={t('tafsir.downloadAll')}
                    icon="download"
                    onPress={() => downloadTafsirSource(source.id).catch(() => {})}
                  />
                </View>
              )}
              {Platform.OS === 'web' ? (
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(3) }}>
                  {t('tafsir.webHint')}
                </T>
              ) : null}
            </Card>
          ) : null}

          {lastSurah && lastRef ? (
            <Pressable onPress={() => router.push(`/tafsir/surah/${lastSurah.n}`)}>
              <Card style={{ borderColor: colors.primary }}>
                <View style={[styles.continueRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
                    <Icon name="book" size={18} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="tiny" color={colors.textFaint}>
                      {t('tafsir.continue')}
                    </T>
                    <T variant="body" weight="medium" style={{ marginTop: 2 }}>
                      {`${surahDisplayName(lastSurah.name)} · ${t('tafsir.ayahNumber').replace('{number}', latinDigits(String(lastRef.ayah)))}`}
                    </T>
                  </View>
                  <Icon name="chevron" size={15} color={colors.primary} flip={rtl} />
                </View>
              </Card>
            </Pressable>
          ) : null}

          <Card>
            <View style={{ gap: space(3) }}>
              <View style={[styles.progressRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <T variant="body" weight="medium" style={{ flex: 1 }}>
                  {t('tafsir.progress')}
                </T>
                <T variant="tiny" weight="medium" color={colors.textMuted} style={{ writingDirection: 'ltr' }}>
                  {`${latinDigits(String(overall.read))} / ${latinDigits(String(overall.total))} · ${latinDigits(String(overall.percent))}%`}
                </T>
              </View>
              <View style={[styles.todayRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <T variant="tiny" color={colors.textMuted} style={{ flex: 1 }}>
                  {`${t('tafsir.todayTarget')}: ${latinDigits(String(readToday))} / ${latinDigits(String(target))}`}
                </T>
                {[1, 2, 3].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => updateSettings({ tafsirDailyTarget: n }).catch(() => {})}
                    style={[
                      styles.targetChip,
                      {
                        borderColor: n === target ? colors.primary : colors.border,
                        backgroundColor: n === target ? colors.primarySoft : colors.surface,
                      },
                    ]}
                  >
                    <T variant="tiny" color={n === target ? colors.primary : colors.textMuted}>
                      {latinDigits(String(n))}
                    </T>
                  </Pressable>
                ))}
              </View>
              <Meter percent={overall.percent} height={6} />
              <T variant="tiny" color={colors.textFaint}>
                {t('tafsir.surahsDone')
                  .replace('{done}', latinDigits(String(surahsDone)))
                  .replace('{total}', latinDigits(String(quranProvider.surahs.length)))}
              </T>
            </View>
          </Card>

          <View>
            <SectionHeader title={t('tafsir.surahs')} />
            <View style={{ gap: space(2) }}>
              {quranProvider.surahs.map((surah) => {
                const read = bySurah.get(surah.n)?.size ?? 0;
                const total = surah.ayahs.length;
                const percent = total ? Math.round((Math.min(read, total) / total) * 100) : 0;
                const complete = total > 0 && read >= total;
                return (
                  <Pressable key={surah.n} onPress={() => router.push(`/tafsir/surah/${surah.n}`)}>
                    <Card>
                      <View style={[styles.surahRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                        <View style={[styles.num, { backgroundColor: complete ? colors.primary : colors.surfaceAlt }]}>
                          <T variant="tiny" weight="semibold" color={complete ? colors.onPrimary : colors.textMuted}>
                            {latinDigits(String(surah.n))}
                          </T>
                        </View>
                        <View style={{ flex: 1, gap: space(1.5) }}>
                          <View style={[styles.titleRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                            <T variant="body" weight="medium" style={{ flex: 1 }} numberOfLines={1}>
                              {surahDisplayName(surah.name)}
                            </T>
                            {complete ? (
                              <Icon name="check" size={14} color={colors.primary} strokeWidth={2.6} />
                            ) : null}
                          </View>
                          <T variant="tiny" color={colors.textFaint}>
                            {`${latinDigits(String(Math.min(read, total)))} ${t('common.of')} ${latinDigits(String(total))} · ${latinDigits(String(percent))}%`}
                          </T>
                          <Meter percent={percent} height={4} />
                        </View>
                        <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Screen>

      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} title={t('tafsir.chooseSource')}>
        <View style={{ gap: space(2) }}>
          {TAFSIR_SOURCES.map((item) => {
            const selected = item.id === source.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => selectSource(item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <View
                  style={[
                    styles.sheetRow,
                    {
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primarySoft : colors.surface,
                      flexDirection: rtl ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="body" weight="medium" color={selected ? colors.primary : colors.text}>
                      {lang === 'ar' ? item.nameAr : item.nameEn}
                    </T>
                    <T variant="tiny" color={colors.textMuted}>
                      {lang === 'ar' ? item.authorAr : item.authorEn}
                    </T>
                  </View>
                  <T variant="tiny" color={item.bundled ? colors.primary : colors.textFaint}>
                    {item.bundled
                      ? t('tafsir.bundled')
                      : download?.sourceId === item.id && download.running
                        ? `${latinDigits(String(download.done))} / ${latinDigits(String(download.total))}`
                        : (cached[item.id] ?? 0) >= TAFSIR_SURAH_COUNT
                          ? t('tafsir.downloaded')
                          : t('tafsir.downloadOnDemand')}
                  </T>
                  {selected ? <Icon name="check" size={15} color={colors.primary} strokeWidth={2.6} /> : null}
                </View>
              </Pressable>
            );
          })}
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
            {t('tafsir.sourceHint')}
          </T>
          {anyDownloaded ? (
            <Pressable
              onPress={() => setClearTarget('all')}
              style={[styles.clearRow, { borderColor: colors.border }]}
              accessibilityRole="button"
              accessibilityLabel={t('tafsir.removeAllDownloads')}
            >
              <Icon name="trash" size={15} color={colors.error} />
              <T variant="small" weight="medium" color={colors.error} style={{ flex: 1 }}>
                {t('tafsir.removeAllDownloads')}
              </T>
            </Pressable>
          ) : null}
        </View>
      </Sheet>

      <Sheet
        open={clearTarget !== null}
        onClose={() => setClearTarget(null)}
        title={clearTarget === 'all' ? t('tafsir.removeAllDownloads') : t('tafsir.removeDownload')}
      >
        <View style={{ gap: space(4) }}>
          <T variant="body" color={colors.textMuted}>
            {t('tafsir.removeConfirm')}
          </T>
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2) }}>
            <Button
              label={t('common.delete')}
              onPress={() => {
                confirmClear().catch(() => {});
              }}
              disabled={clearing}
              style={{ flex: 1 }}
            />
            <Button
              label={t('common.cancel')}
              variant="ghost"
              onPress={() => setClearTarget(null)}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  sourceCard: { alignItems: 'center', gap: space(3) },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stateChip: { paddingHorizontal: space(2), paddingVertical: 3, borderRadius: radius.pill },
  continueRow: { alignItems: 'center', gap: space(3) },
  downloadComplete: { alignItems: 'center', gap: space(3) },
  downloadFoot: { alignItems: 'center', gap: space(2) },
  trashBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  clearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    marginTop: space(2),
    padding: space(3),
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  progressRow: { alignItems: 'center', gap: space(2) },
  todayRow: { alignItems: 'center', gap: space(2) },
  targetChip: {
    width: 30,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  surahRow: { alignItems: 'center', gap: space(3) },
  titleRow: { alignItems: 'center', gap: space(2) },
  num: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  sheetRow: { alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
});
