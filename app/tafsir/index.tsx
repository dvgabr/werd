import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Meter } from '../../src/components/Bars';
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

export default function TafsirScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const tafsirReads = useStore((s) => s.tafsirReads);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const today = useStore((s) => s.date);
  const [pickerOpen, setPickerOpen] = useState(false);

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
                  <T variant="tiny" color={source.bundled ? colors.primary : colors.textMuted}>
                    {source.bundled ? t('tafsir.bundled') : t('tafsir.downloadOnDemand')}
                  </T>
                </View>
                <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
              </View>
            </Card>
          </Pressable>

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
                onPress={() => {
                  updateSettings({ tafsirSource: item.id }).catch(() => {});
                  setPickerOpen(false);
                }}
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
                    {item.bundled ? t('tafsir.bundled') : t('tafsir.downloadOnDemand')}
                  </T>
                  {selected ? <Icon name="check" size={15} color={colors.primary} strokeWidth={2.6} /> : null}
                </View>
              </Pressable>
            );
          })}
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
            {t('tafsir.sourceHint')}
          </T>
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
