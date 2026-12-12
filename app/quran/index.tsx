import { weekdayShort } from '../../src/lib/hijri';
import React, { useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, TextInput, View, type TextStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { ProgressRing } from '../../src/components/ProgressRing';
import { Segmented } from '../../src/components/controls';
import { radius, space } from '../../src/theme';
import { dayKey, num } from '../../src/lib/format';
import { WeekBars } from '../../src/components/Bars';
import { quranPeriod, quranProgress } from '../../src/lib/quran-progress';
import { unitLabel, wirdGoal, wirdValue } from '../../src/lib/quran-wird';
import { quranProvider, surahDisplayName, surahLabel } from '../../src/content';

export default function QuranScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const quran = useStore((s) => s.quran);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState<'week' | 'month'>('week');

  const today = dayKey(new Date());
  const wirdToday = useMemo(() => wirdValue(quran, today, settings.quranUnit), [quran, today, settings.quranUnit]);
  const goal = wirdGoal(settings);
  const percent = goal > 0 ? Math.min(100, Math.round((wirdToday / goal) * 100)) : 0;

  const last = useMemo(() => [...quran].sort((a, b) => (a.date < b.date ? 1 : -1))[0] ?? null, [quran]);
  const progress = useMemo(() => quranProgress(quran, 7), [quran]);
  const periodStats = useMemo(() => quranPeriod(quran, period === 'week' ? 7 : 30), [quran, period]);
  const weekPeak = Math.max(1, ...progress.week.map((d) => d.pages));
  const weekBars = progress.week.map((d, i) => ({
    label: weekdayShort(new Date(`${d.date}T12:00:00`), lang),
    percent: (d.pages / weekPeak) * 100,
    active: i === progress.week.length - 1,
  }));

  const list = useMemo(() => {
    const q = query.trim();
    return quranProvider.search(q);
  }, [query]);
  // Ayah text search: real matches from the bundled text, normalised so a word
  // typed without diacritics still lands.
  const ayahHits = useMemo(() => {
    const q = query.trim();
    if (q.length < 2) return [];
    return quranProvider.searchAyahs(q, 30);
  }, [query]);

  return (
    <Screen scroll={false}>
      <FlatList
        data={list}
        keyExtractor={(s) => String(s.n)}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews
        contentContainerStyle={{ paddingTop: space(2), paddingBottom: space(24) }}
        ListHeaderComponent={
      <>
      <PageHeader title={t('quran.title')} subtitle={t('quran.subtitle')} />
      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>

        <Pressable
          onPress={() => router.push(`/quran/mushaf?page=${settings.quranPage ?? 1}`)}
          style={[styles.mushafCard, { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' }]}
        >
          <View style={[styles.mushafIcon, { backgroundColor: colors.primarySoft }]}>
            <Icon name="book" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T variant="body" weight="medium">
              {t('mushaf.open')}
            </T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
              {`${t('mushaf.lastPage')} · ${t('mushaf.pageLabel').replace('{n}', String(settings.quranPage ?? 1))}`}
            </T>
          </View>
          <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
        </Pressable>
        <Pressable
          onPress={() => router.push('/quran/bookmarks')}
          style={[styles.linkRow, { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' }]}
        >
          <View style={[styles.linkIcon, { backgroundColor: colors.primarySoft }]}>
            <Icon name="star" size={16} color={colors.primary} />
          </View>
          <T variant="body" weight="medium" style={{ flex: 1 }}>
            {t('quran.bookmarks')}
          </T>
          <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
        </Pressable>
        <Card tone="primarySoft" style={{ borderColor: 'transparent' }}>
          <View style={[styles.wirdRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.primary}>
                {t('quran.todayWird')}
              </T>
              <T variant="h2" weight="semibold" color={colors.primary} style={{ marginTop: space(1), writingDirection: 'ltr' }}>
                {`${wirdToday} / ${goal}`}
              </T>
              <T variant="tiny" color={colors.primary} style={{ marginTop: 2 }}>
                {unitLabel(settings.quranUnit, lang)}
              </T>
              {last ? (
                <Pressable onPress={() => router.push(`/quran/${last.surah}`)} style={{ marginTop: space(3) }}>
                  <T variant="small" color={colors.primary}>
                    {`${t('quran.continueFrom')} ${surahLabel(last.surah)} · ${t('quran.ayah')} ${last.ayahEnd}`}
                  </T>
                </Pressable>
              ) : null}
            </View>
            <ProgressRing percent={percent} size={92}>
              <T variant="title" weight="semibold" color={colors.primary}>
                {`${percent}%`}
              </T>
            </ProgressRing>
          </View>
          <View style={{ marginTop: space(3) }}>
            <Segmented
              options={[
                { key: 'pages', label: t('unit.pages') },
                { key: 'verses', label: t('unit.verses') },
                { key: 'minutes', label: t('unit.minutes') },
              ]}
              value={settings.quranUnit}
              onChange={(v) => updateSettings({ quranUnit: v })}
            />
          </View>
        </Card>


        <View>
          <SectionHeader title={t('quran.progress')} action={t('quran.log')} onAction={() => router.push('/quran/log')} />
          <Card>
            <View style={[styles.statGrid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={styles.stat}>
                <T variant="tiny" color={colors.textFaint}>{t('quran.totalPages')}</T>
                <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.pagesTotal)}</T>
              </View>
              <View style={styles.stat}>
                <T variant="tiny" color={colors.textFaint}>{t('quran.juz')}</T>
                <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.juz)}</T>
              </View>
              <View style={styles.stat}>
                <T variant="tiny" color={colors.textFaint}>{t('quran.streak')}</T>
                <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.streak)}</T>
              </View>
              <View style={styles.stat}>
                <T variant="tiny" color={colors.textFaint}>{t('quran.avg')}</T>
                <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.avgPerDay)}</T>
              </View>
            </View>
            <View style={{ marginTop: space(4) }}>
              <WeekBars data={weekBars} />
            </View>
            <View style={{ marginTop: space(4) }}>
              <Segmented
                options={[
                  { key: 'week', label: t('quran.week') },
                  { key: 'month', label: t('quran.month') },
                ]}
                value={period}
                onChange={setPeriod}
              />
              <View style={[styles.statGrid, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: space(3) }]}>
                <View style={styles.stat}>
                  <T variant="tiny" color={colors.textFaint}>{t('quran.pagesShort')}</T>
                  <T variant="body" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(periodStats.pages)}</T>
                </View>
                <View style={styles.stat}>
                  <T variant="tiny" color={colors.textFaint}>{t('quran.sessions')}</T>
                  <T variant="body" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(periodStats.sessions)}</T>
                </View>
                <View style={styles.stat}>
                  <T variant="tiny" color={colors.textFaint}>{t('quran.minutesShort')}</T>
                  <T variant="body" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(periodStats.minutes)}</T>
                </View>
                <View style={styles.stat}>
                  <T variant="tiny" color={colors.textFaint}>{t('quran.daysRead')}</T>
                  <T variant="body" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(periodStats.daysRead)}</T>
                </View>
              </View>
            </View>
            {progress.last ? (
              <Pressable
                onPress={() => router.push(`/quran/${progress.last!.surah}`)}
                style={[styles.positionRow, { borderTopColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
              >
                <Icon name="book" size={15} color={colors.primary} />
                <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
                  {`${t('quran.position')}: ${surahLabel(progress.last.surah)} · ${t('quran.ayah')} ${progress.last.ayahEnd}`}
                </T>
                <Icon name="chevron" size={14} color={colors.textFaint} flip={rtl} />
              </Pressable>
            ) : null}
          </Card>
        </View>

        <Pressable
          onPress={() => router.push('/quran/hifz')}
          style={[styles.hifzRow, { backgroundColor: colors.surface, borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
        >
          <View style={[styles.num, { backgroundColor: colors.primarySoft }]}>
            <Icon name="star" size={16} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T variant="body" weight="medium">
              {t('hifz.title')}
            </T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
              {t('hifz.subtitle')}
            </T>
          </View>
          <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
        </Pressable>

        <View>
          <SectionHeader title={t('quran.surahs')} />
          <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Icon name="info" size={15} color={colors.textFaint} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('quran.search')}
              placeholderTextColor={colors.textFaint}
              style={[styles.searchInput, { color: colors.text, textAlign: rtl ? 'right' : 'left' }, Platform.OS === 'web' ? styles.noWebOutline : null]}
            />
          </View>
          {query.trim().length >= 2 ? (
            <Card padded={false} style={{ marginTop: space(3) }}>
              <View style={[styles.row, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <T variant="tiny" weight="medium" color={colors.textMuted} style={{ flex: 1 }}>
                  {`${t('search.ayat')} · ${num(ayahHits.length, lang)}`}
                </T>
              </View>
              {ayahHits.length === 0 ? (
                <View style={styles.row}>
                  <T variant="small" color={colors.textFaint}>
                    {t('search.noAyat')}
                  </T>
                </View>
              ) : (
                ayahHits.map((hit, i) => (
                  <Pressable
                    key={`${hit.surah}-${hit.ayah}`}
                    onPress={() => router.push(`/quran/${hit.surah}?ayah=${hit.ayah}`)}
                    style={[
                      styles.row,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <T variant="tiny" color={colors.primary} weight="medium">
                        {`${hit.surahName} · ${t('quran.ayah')} ${num(hit.ayah, lang)}`}
                      </T>
                      <T variant="small" numberOfLines={2} style={{ marginTop: 2 }}>
                        {hit.text}
                      </T>
                    </View>
                    <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
                  </Pressable>
                ))
              )}
            </Card>
          ) : null}
        </View>
      </View>
      </>
        }
        ItemSeparatorComponent={() => (
          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: space(4) }} />
        )}
        renderItem={({ item: s, index: i }) => (
              <Pressable
                key={s.n}
                onPress={() => router.push(`/quran/${s.n}`)}
                style={[
                  styles.row,
                  {
                    flexDirection: rtl ? 'row-reverse' : 'row',
                    marginHorizontal: space(4),
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderLeftWidth: StyleSheet.hairlineWidth,
                    borderRightWidth: StyleSheet.hairlineWidth,
                    borderTopWidth: i === 0 ? StyleSheet.hairlineWidth : 0,
                    borderBottomWidth: i === list.length - 1 ? StyleSheet.hairlineWidth : 0,
                    borderTopLeftRadius: i === 0 ? radius.md : 0,
                    borderTopRightRadius: i === 0 ? radius.md : 0,
                    borderBottomLeftRadius: i === list.length - 1 ? radius.md : 0,
                    borderBottomRightRadius: i === list.length - 1 ? radius.md : 0,
                  },
                ]}
              >
                <View style={[styles.num, { backgroundColor: colors.primarySoft }]}>
                  <T variant="tiny" weight="medium" color={colors.primary}>
                    {num(s.n, lang)}
                  </T>
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="body" weight="medium">
                    {surahDisplayName(s.name)}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {`${num(s.ayahs.length, lang)} ${t('quran.ayahs')} · ${t(s.type === 'makki' ? 'quran.makki' : 'quran.madani')}`}
                  </T>
                </View>
                <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
              </Pressable>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  wirdRow: { alignItems: 'center', gap: space(4) },
  search: { alignItems: 'center', gap: space(2), borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space(3), paddingVertical: space(2) },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: space(1) },
  // The browser draws its own focus ring on inputs; the box already has a border.
  noWebOutline: { outlineStyle: 'none' } as unknown as TextStyle,
  row: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  num: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  statGrid: { gap: space(2) },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  positionRow: { alignItems: 'center', gap: space(2), paddingTop: space(3), marginTop: space(4), borderTopWidth: StyleSheet.hairlineWidth },
  hifzRow: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  linkRow: { alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  linkIcon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  mushafCard: { alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  mushafIcon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
