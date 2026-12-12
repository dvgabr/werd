import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useStore } from '../../../src/store';
import { useTheme } from '../../../src/theme/useTheme';
import { useI18n } from '../../../src/i18n';
import { T } from '../../../src/components/Text';
import { Icon } from '../../../src/components/Icon';
import { Meter } from '../../../src/components/Bars';
import { Card, PageHeader, SectionHeader } from '../../../src/components/layout';
import { Button, Segmented } from '../../../src/components/controls';
import { Sheet } from '../../../src/components/Sheet';
import { radius, space } from '../../../src/theme';
import { quranProvider, surahDisplayName } from '../../../src/content';
import { latinDigits } from '../../../src/lib/format';
import { loadTafsirSurah, type TafsirSurahData } from '../../../src/lib/tafsir-data';
import {
  TAFSIR_FONT_MAX,
  TAFSIR_FONT_MIN,
  stepTafsirFontSize,
  tafsirAyahLineHeight,
  tafsirAyahSize,
  tafsirLineHeight,
  tafsirRefId,
  tafsirResumeAyah,
  tafsirSurahProgress,
} from '../../../src/lib/tafsir';
import { resolveReaderAlign } from '../../../src/lib/reader';
import { resolveTafsirSource } from '../../../src/data/tafsir-sources';
import type { ReaderAlign } from '../../../src/types';

type LoadState = 'loading' | 'ready' | 'error';

/**
 * Reads one surah with the selected tafsir. The tafsir file is loaded once per
 * (source, surah) and cached by `loadTafsirSurah`; marking an ayah read stores
 * the composite `tf:<source>:<surah>:<ayah>` id, which is what the surah list
 * and the overall progress use.
 */
export default function TafsirSurahScreen() {
  const params = useLocalSearchParams<{ number: string }>();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const tafsirReads = useStore((s) => s.tafsirReads);
  const settings = useStore((s) => s.settings);
  const markTafsirRead = useStore((s) => s.markTafsirRead);
  const updateSettings = useStore((s) => s.updateSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  const number = Number(params.number);
  const surah = quranProvider.surah(number);
  const source = resolveTafsirSource(settings.tafsirSource);

  const [result, setResult] = useState<{ key: string; data?: TafsirSurahData; error?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const loadKey = `${source.id}:${number}:${attempt}`;

  useEffect(() => {
    if (!surah) return;
    let alive = true;
    loadTafsirSurah(source.id, number)
      .then((loaded) => {
        if (!alive) return;
        setResult({ key: loadKey, data: loaded });
      })
      .catch(() => {
        if (!alive) return;
        setResult({ key: loadKey, error: true });
      });
    return () => {
      alive = false;
    };
  }, [loadKey, source.id, number, surah]);

  const current = result?.key === loadKey ? result : null;
  const data = current?.data ?? null;
  const state: LoadState = current ? (current.data ? 'ready' : 'error') : 'loading';

  if (!surah) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <PageHeader title={t('tafsir.title')} subtitle={t('tafsir.subtitle')} />
        <View style={{ paddingHorizontal: space(5), paddingTop: space(8) }}>
          <T variant="body" color={colors.textMuted} align="center">
            {lang === 'ar' ? 'هذه السورة غير متاحة.' : 'This surah is not available.'}
          </T>
        </View>
      </View>
    );
  }

  const total = surah.ayahs.length;
  const progress = tafsirSurahProgress(tafsirReads, source.id, number, total);
  const resume = tafsirResumeAyah(tafsirReads, source.id, number, total);
  const complete = progress.total > 0 && progress.read >= progress.total;

  const fontSize = settings.tafsirFontSize;
  const align = resolveReaderAlign(settings.tafsirAlign);
  const canShrink = fontSize > TAFSIR_FONT_MIN;
  const canGrow = fontSize < TAFSIR_FONT_MAX;
  const adjustFont = (delta: number) => {
    updateSettings({ tafsirFontSize: stepTafsirFontSize(fontSize, delta) }).catch(() => {});
  };

  const mark = (ayah: number) => {
    if (progress.readAyahs.has(ayah)) return;
    markTafsirRead(tafsirRefId(source.id, number, ayah)).catch((e) =>
      console.warn('[tafsir] mark failed', e),
    );
  };

  const sourceName = lang === 'ar' ? source.nameAr : source.nameEn;

  // The same text is copied and shared: the ayah, its commentary when loaded,
  // and a reference back to the surah/source. Sharing adds the app name so a
  // forwarded message says where it came from.
  const ayahMessage = (ayah: number, arabic: string, commentary: string | null, withApp: boolean) => {
    const parts = [`${arabic} ﴿${latinDigits(String(ayah))}﴾`];
    if (commentary) parts.push(commentary);
    parts.push(`— ${surahDisplayName(surah.name)} · ${number}:${ayah} · ${sourceName}`);
    if (withApp) parts.push(t('app.name'));
    return parts.join('\n\n');
  };

  const copyAyah = async (ayah: number, arabic: string, commentary: string | null) => {
    try {
      await Clipboard.setStringAsync(ayahMessage(ayah, arabic, commentary, false));
      setCopied(ayah);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied((current) => (current === ayah ? null : current)), 1600);
    } catch {
      // Clipboard access can be blocked by the browser; leave the card as is.
    }
  };

  const shareAyah = async (ayah: number, arabic: string, commentary: string | null) => {
    try {
      await Share.share({
        title: `${surahDisplayName(surah.name)} · ${t('tafsir.ayahNumber').replace('{number}', latinDigits(String(ayah)))}`,
        message: ayahMessage(ayah, arabic, commentary, true),
      });
    } catch {
      // A dismissed share sheet is not an error.
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <PageHeader
        title={surahDisplayName(surah.name)}
        subtitle={`${t('tafsir.ayahTotal').replace('{count}', latinDigits(String(total)))} · ${lang === 'ar' ? source.nameAr : source.nameEn}`}
        actions={
          <>
            <Pressable
              onPress={() => adjustFont(-1)}
              disabled={!canShrink}
              hitSlop={6}
              style={[styles.headerBtn, { borderColor: colors.border }]}
              accessibilityRole="button"
              accessibilityLabel={t('tafsir.smallerText')}
              accessibilityState={{ disabled: !canShrink }}
            >
              <Icon name="minus" size={15} color={canShrink ? colors.text : colors.textFaint} />
            </Pressable>
            <Pressable
              onPress={() => adjustFont(1)}
              disabled={!canGrow}
              hitSlop={6}
              style={[styles.headerBtn, { borderColor: colors.border }]}
              accessibilityRole="button"
              accessibilityLabel={t('tafsir.largerText')}
              accessibilityState={{ disabled: !canGrow }}
            >
              <Icon name="plus" size={15} color={canGrow ? colors.text : colors.textFaint} />
            </Pressable>
            <Pressable
              onPress={() => setSettingsOpen(true)}
              hitSlop={6}
              style={[styles.headerBtn, { borderColor: colors.border }]}
              accessibilityRole="button"
              accessibilityLabel={t('tafsir.readingSettings')}
            >
              <Icon name="sliders" size={15} color={colors.text} />
            </Pressable>
          </>
        }
      />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(4) }}
        showsVerticalScrollIndicator={false}
      >
        <Card>
          <View style={{ gap: space(3) }}>
            <View style={[styles.progressRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <T variant="small" weight="medium" color={complete ? colors.primary : colors.text}>
                {complete ? t('tafsir.allDone') : t('tafsir.surahProgress')}
              </T>
              <T variant="tiny" weight="medium" color={colors.textMuted} style={{ writingDirection: 'ltr' }}>
                {`${latinDigits(String(progress.read))} / ${latinDigits(String(progress.total))} · ${latinDigits(String(progress.percent))}%`}
              </T>
            </View>
            <Meter percent={progress.percent} height={5} />
            {resume && !complete ? (
              <View style={[styles.resumeRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Icon name="book" size={13} color={colors.primary} />
                <T variant="tiny" color={colors.textMuted} style={{ flex: 1 }}>
                  {`${t('tafsir.continue')} · ${t('tafsir.ayahNumber').replace('{number}', latinDigits(String(resume)))}`}
                </T>
              </View>
            ) : null}
          </View>
        </Card>

        {state === 'loading' ? (
          <Card>
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
              <T variant="small" color={colors.textMuted} style={{ marginTop: space(3) }}>
                {t('tafsir.loading')}
              </T>
            </View>
          </Card>
        ) : state === 'error' ? (
          <Card>
            <View style={{ gap: space(3) }}>
              <T variant="small" color={colors.textMuted}>
                {t('tafsir.loadError')}
              </T>
              <Pressable
                onPress={() => setAttempt((n) => n + 1)}
                style={[styles.retry, { borderColor: colors.primary }]}
              >
                <Icon name="refresh" size={14} color={colors.primary} />
                <T variant="small" weight="medium" color={colors.primary}>
                  {t('tafsir.retry')}
                </T>
              </Pressable>
            </View>
          </Card>
        ) : (
          surah.ayahs.map((row, index) => {
            const ayah = index + 1;
            const text = data?.ayahs[String(ayah)] ?? null;
            const read = progress.readAyahs.has(ayah);
            const current = resume === ayah && !complete;
            return (
              <View
                key={`${source.id}-${ayah}`}
                style={[
                  styles.card,
                  {
                    backgroundColor: read ? colors.primarySoft : colors.surface,
                    borderColor: current ? colors.primary : read ? 'transparent' : colors.border,
                    borderWidth: current ? 1.5 : StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.num, { backgroundColor: read ? colors.primary : colors.surfaceAlt }]}>
                    <T variant="tiny" weight="semibold" color={read ? colors.onPrimary : colors.textMuted}>
                      {latinDigits(String(ayah))}
                    </T>
                  </View>
                  <View style={[styles.refChip, { backgroundColor: read ? colors.primary : colors.surfaceAlt }]}>
                    <T variant="tiny" weight="medium" color={read ? colors.onPrimary : colors.textMuted} style={{ writingDirection: 'ltr' }}>
                      {`${number}:${ayah}`}
                    </T>
                  </View>
                  {current ? (
                    <View style={[styles.currentChip, { backgroundColor: colors.primarySoft }]}>
                      <T variant="tiny" color={colors.primary}>{t('tafsir.current')}</T>
                    </View>
                  ) : null}
                  <View style={{ flex: 1 }} />
                  <Pressable
                    onPress={() => mark(ayah)}
                    hitSlop={8}
                    style={[
                      styles.readBtn,
                      {
                        borderColor: read ? colors.primary : colors.border,
                        backgroundColor: read ? colors.primary : colors.surface,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('tafsir.markRead')}
                  >
                    <Icon name="check" size={13} color={read ? colors.onPrimary : colors.primary} strokeWidth={2.6} />
                    <T variant="tiny" weight="medium" color={read ? colors.onPrimary : colors.primary}>
                      {read ? t('tafsir.markedRead') : t('tafsir.markRead')}
                    </T>
                  </Pressable>
                </View>

                <T
                  variant="quran"
                  style={{
                    textAlign: align,
                    marginTop: space(3),
                    fontSize: tafsirAyahSize(fontSize),
                    lineHeight: tafsirAyahLineHeight(fontSize),
                  }}
                >
                  {`${row[0]} ﴿${latinDigits(String(ayah))}﴾`}
                </T>
                {text ? (
                  <T
                    variant="body"
                    color={colors.textMuted}
                    style={{ textAlign: align, marginTop: space(3), fontSize, lineHeight: tafsirLineHeight(fontSize) }}
                  >
                    {text}
                  </T>
                ) : (
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(3) }}>
                    {t('tafsir.noText')}
                  </T>
                )}

                <View style={[styles.foot, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
                    {sourceName}
                  </T>
                  <Pressable
                    onPress={() => copyAyah(ayah, row[0], text)}
                    hitSlop={10}
                    style={[styles.action, { borderColor: colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel={copied === ayah ? t('tafsir.copied') : t('tafsir.copy')}
                  >
                    <Icon
                      name={copied === ayah ? 'check' : 'copy'}
                      size={14}
                      color={copied === ayah ? colors.primary : colors.textMuted}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => shareAyah(ayah, row[0], text)}
                    hitSlop={10}
                    style={[styles.action, { borderColor: colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel={t('tafsir.share')}
                  >
                    <Icon name="share" size={14} color={colors.textMuted} />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <Sheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title={t('tafsir.readingSettings')}
      >
        <View style={{ gap: space(3) }}>
          <SectionHeader title={t('tafsir.readingSection')} />
          <Card>
            <View style={[styles.sizeRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('tafsir.textSize')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {t('tafsir.textSizeSub')}
                </T>
              </View>
              <Pressable
                onPress={() => adjustFont(-1)}
                disabled={!canShrink}
                hitSlop={6}
                style={[styles.headerBtn, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('tafsir.smallerText')}
              >
                <Icon name="minus" size={15} color={canShrink ? colors.text : colors.textFaint} />
              </Pressable>
              <View style={[styles.sizeChip, { backgroundColor: colors.surfaceAlt }]}>
                <T variant="tiny" weight="semibold" color={colors.textMuted} style={{ writingDirection: 'ltr' }}>
                  {String(fontSize)}
                </T>
              </View>
              <Pressable
                onPress={() => adjustFont(1)}
                disabled={!canGrow}
                hitSlop={6}
                style={[styles.headerBtn, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('tafsir.largerText')}
              >
                <Icon name="plus" size={15} color={canGrow ? colors.text : colors.textFaint} />
              </Pressable>
            </View>
          </Card>

          <Card>
            <View style={{ gap: space(2) }}>
              <T variant="body" weight="medium">
                {t('tafsir.align')}
              </T>
              <T variant="tiny" color={colors.textFaint}>
                {t('tafsir.alignSub')}
              </T>
              <Segmented<ReaderAlign>
                options={[
                  { key: 'right', label: t('tafsir.alignRight') },
                  { key: 'center', label: t('tafsir.alignCenter') },
                  { key: 'left', label: t('tafsir.alignLeft') },
                ]}
                value={align}
                onChange={(v) => updateSettings({ tafsirAlign: v }).catch(() => {})}
              />
            </View>
          </Card>

          <Button
            label={t('common.done')}
            variant="secondary"
            onPress={() => setSettingsOpen(false)}
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  headerBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sizeRow: { alignItems: 'center', gap: space(2) },
  sizeChip: {
    minWidth: 34,
    height: 26,
    paddingHorizontal: space(2),
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressRow: { alignItems: 'center', justifyContent: 'space-between', gap: space(2) },
  resumeRow: { alignItems: 'center', gap: space(1.5) },
  center: { alignItems: 'center', paddingVertical: space(6) },
  card: { borderRadius: radius.lg, padding: space(4) },
  head: { alignItems: 'center', gap: space(2) },
  num: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  refChip: { paddingHorizontal: space(2.5), height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  currentChip: { paddingHorizontal: space(2), height: 22, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  readBtn: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: space(2.5),
    height: 28,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  retry: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  action: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  foot: { alignItems: 'center', gap: space(2), marginTop: space(3) },
});
