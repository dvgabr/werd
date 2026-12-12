import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader } from '../../src/components/layout';
import { Icon } from '../../src/components/Icon';
import { Sheet } from '../../src/components/Sheet';
import { tafsirProvider } from '../../src/content';
import { Button, Stepper } from '../../src/components/controls';
import { radius, space } from '../../src/theme';
import { dayKey, latinDigits, num } from '../../src/lib/format';
import { quranProvider, surahDisplayName } from '../../src/content';
import { hizbStarts, juzStarts } from '../../src/lib/quran-index';

const SURAHS = quranProvider.surahs;

export default function SurahScreen() {
  const params = useLocalSearchParams<{ surah: string; ayah?: string }>();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const quran = useStore((s) => s.quran);
  const addQuran = useStore((s) => s.addQuran);
  const session = useStore((s) => s.session);
  const startSession = useStore((s) => s.startSession);
  const advanceSession = useStore((s) => s.advanceSession);
  const finishSession = useStore((s) => s.finishSession);
  const cancelSession = useStore((s) => s.cancelSession);
  const loadOpenSession = useStore((s) => s.loadOpenSession);
  const bookmarks = useStore((s) => s.bookmarks);
  const toggleBookmark = useStore((s) => s.toggleBookmark);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const [readerOpen, setReaderOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const router = useRouter();
  const targetAyah = Number(params.ayah ?? 0);
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const offsets = useRef<Record<number, number>>({});
  const listTop = useRef(0);

  // Reading palette: the app theme by default, plus sepia and night for long reads.
  const readerTheme = settings.quranReadingTheme ?? 'paper';
  const palette =
    readerTheme === 'sepia'
      ? { bg: '#F6ECD8', text: '#2A2318', muted: '#6B5C42' }
      : readerTheme === 'night'
        ? { bg: '#0E1512', text: '#E8E4D8', muted: '#9AA39B' }
        : { bg: colors.bg, text: colors.text, muted: colors.textMuted };
  const surahTafsir = tafsirProvider.forSurah(Number(params.surah));
  const ayahSize = settings.quranFontSize ?? 24;
  const ayahLine = Math.round(ayahSize * (settings.quranLineHeight ?? 1.9));

  // An unknown path segment (a stale link, a removed route) must not reach the
  // surah data: show a named unavailable state instead of crashing the screen.
  const requested = Number(params.surah ?? 1);
  const valid = Number.isFinite(requested) && requested >= 1 && requested <= SURAHS.length;
  const surah = valid ? SURAHS[requested - 1] : null;
  const today = dayKey(new Date());

  const [target, setTarget] = useState<number | null>(null);
  const [minutes, setMinutes] = useState(10);

  const lastToday = useMemo(
    () => (surah ? quran.filter((q) => q.date === today && q.surah === surah.n).sort((a, b) => b.ayahEnd - a.ayahEnd)[0] ?? null : null),
    [quran, today, surah],
  );

  useEffect(() => {
    loadOpenSession('quran');
  }, [loadOpenSession]);

  // Jumping to a juz/hizb/ayah must land on that ayah, not at the top of the surah.
  useEffect(() => {
    if (!targetAyah) return;
    const timer = setTimeout(() => {
      const y = offsets.current[targetAyah];
      if (typeof y === 'number') {
        scrollRef.current?.scrollTo({ y: Math.max(0, listTop.current + y - 90), animated: false });
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [targetAyah, surah?.n]);

  const surahNumber = surah?.n ?? 0;
  const openHere = session && session.contentType === 'quran' && session.contentRef === String(surahNumber) ? session : null;
  const bookmarkFor = (ayah: number) => bookmarks.find((b) => b.contentType === 'quran' && b.reference === `${surahNumber}:${ayah}`) ?? null;

  const start = lastToday ? lastToday.ayahEnd + 1 : 1;
  const end = target ?? start;
  const pages = useMemo(() => {
    if (!target || !surah) return 0;
    const fromPage = surah.ayahs[Math.min(start, surah.ayahs.length) - 1]?.[1] ?? 1;
    const toPage = surah.ayahs[Math.min(end, surah.ayahs.length) - 1]?.[1] ?? fromPage;
    return toPage > fromPage ? toPage - fromPage + 1 : 0.5;
  }, [target, start, end, surah]);

  const save = async () => {
    if (!target || !surah) return;
    await addQuran({
      date: today,
      surah: surah.n,
      ayahStart: start,
      ayahEnd: Math.max(start, end),
      pages,
      minutes,
      kind: 'reading',
      notes: null,
    });
    setTarget(null);
  };

  if (!surah) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <PageHeader title={t('quran.title')} subtitle={t('quran.subtitle')} />
        <View style={{ paddingHorizontal: space(5), paddingTop: space(8) }}>
          <T variant="body" color={colors.textMuted} align="center">
            {lang === 'ar' ? 'هذه الصفحة غير متاحة.' : 'This page is not available.'}
          </T>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View style={{ backgroundColor: colors.bg }}>
        <PageHeader title={surahDisplayName(surah.name)} subtitle={`${num(surah.ayahs.length, lang)} ${t('quran.ayahs')} · ${t(surah.type === 'makki' ? 'quran.makki' : 'quran.madani')}`} />
      </View>
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10) }} showsVerticalScrollIndicator={false}>
        <Pressable
          onPress={() => setReaderOpen(true)}
          style={[styles.readerRow, { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' }]}
        >
          <Icon name="sliders" size={15} color={colors.primary} />
          <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
            {`${t('reader.settings')} · ${t('reader.fontSize')} ${latinDigits(String(ayahSize))} · ${t('reader.theme')}`}
          </T>
          <Icon name="chevron" size={14} color={colors.textFaint} flip={rtl} />
        </Pressable>
        <Pressable
          onPress={() => setJumpOpen(true)}
          style={[styles.readerRow, { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' }]}
        >
          <Icon name="list" size={15} color={colors.primary} />
          <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
            {`${t('jump.title')} · ${t('jump.juz')} · ${t('jump.hizb')}`}
          </T>
          <Icon name="chevron" size={14} color={colors.textFaint} flip={rtl} />
        </Pressable>
        <Pressable
          onPress={() =>
            router.push(
              `/quran/mushaf?page=${surah.ayahs[Math.min(start, surah.ayahs.length) - 1]?.[1] ?? 1}`,
            )
          }
          style={[styles.readerRow, { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' }]}
        >
          <Icon name="book" size={15} color={colors.primary} />
          <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
            {t('mushaf.open')}
          </T>
          <Icon name="chevron" size={14} color={colors.textFaint} flip={rtl} />
        </Pressable>
        <Card tone={openHere ? 'primarySoft' : 'surface'} style={{ marginBottom: space(4), borderColor: openHere ? 'transparent' : colors.border }}>
          {openHere ? (
            <View style={{ gap: space(3) }}>
              <T variant="small" weight="semibold" color={colors.primary}>
                {t('session.open')}
              </T>
              <T variant="tiny" color={colors.primary}>
                {t('session.range').replace('{a}', latinDigits(openHere.startRef.split(':')[1] ?? '1')).replace('{b}', latinDigits(openHere.endRef.split(':')[1] ?? '1'))}
              </T>
              <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(3) }}>
                <Pressable
                  onPress={() => finishSession().catch(() => {})}
                  style={{ flex: 1, alignItems: 'center', paddingVertical: space(2), borderRadius: radius.pill, backgroundColor: colors.primary }}
                >
                  <T variant="small" weight="medium" color={colors.onPrimary}>
                    {t('session.finish')}
                  </T>
                </Pressable>
                <Pressable
                  onPress={() => cancelSession().catch(() => {})}
                  style={{ flex: 1, alignItems: 'center', paddingVertical: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}
                >
                  <T variant="small" color={colors.textMuted}>
                    {t('session.cancel')}
                  </T>
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => startSession('quran', String(surahNumber), `${surahNumber}:${start}`).catch(() => {})}
              style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}
            >
              <Icon name="clock" size={16} color={colors.primary} />
              <T variant="body" weight="medium" style={{ flex: 1 }}>
                {t('session.start')}
              </T>
              <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
            </Pressable>
          )}
        </Card>
        {surah.b ? (
          <T variant="quran" align="center" color={colors.primary} style={{ marginBottom: space(5) }}>
            {surah.b}
          </T>
        ) : null}
        <View style={{ width: '100%' }} onLayout={(e) => { listTop.current = e.nativeEvent.layout.y; }}>
          {surah.ayahs.map((a, i) => {
            const prev = i > 0 ? surah.ayahs[i - 1] : null;
            const newPage = prev && prev[1] !== a[1];
            return (
              <React.Fragment key={i}>
                {newPage ? (
                  <View style={{ width: '100%', alignItems: 'center', paddingVertical: space(3) }}>
                    <T variant="tiny" color={colors.textFaint}>
                      {`${t('quran.page')} ${num(a[1], lang)}`}
                    </T>
                  </View>
                ) : null}
                <Pressable
                  onPress={() => {
                    setTarget(i + 1);
                    if (openHere) advanceSession(`${surahNumber}:${i + 1}`, i + 1 - Number(openHere.startRef.split(':')[1] ?? 1) + 1).catch(() => {});
                  }}
                  onLayout={(e) => { offsets.current[i + 1] = e.nativeEvent.layout.y; }}
                  style={{ width: '100%' }}
                >
                  <T
                    variant="quran"
                    color={targetAyah === i + 1 ? colors.primary : palette.text}
                    style={{
                      paddingVertical: 6,
                      fontSize: ayahSize,
                      lineHeight: ayahLine,
                      backgroundColor: targetAyah === i + 1 ? colors.primarySoft : 'transparent',
                      borderRadius: radius.sm,
                    }}
                  >
                    {`${a[0]} ﴿${num(i + 1, lang)}﴾`}
                  </T>
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>
      </ScrollView>

      <Sheet
        open={target !== null}
        onClose={() => setTarget(null)}
        title={t('quran.recordWird')}
        footer={
          openHere ? (
            <Button
              label={t('session.finish')}
              onPress={() => {
                finishSession().catch(() => {});
                setTarget(null);
              }}
            />
          ) : (
            <Button label={t('common.save')} onPress={save} />
          )
        }
      >
        <View style={{ gap: space(4) }}>
          <T variant="small" color={colors.textMuted}>
            {`${surahDisplayName(surah.name)} · ${t('quran.from')} ${num(start, lang)} ${t('quran.to')} ${num(Math.max(start, end), lang)}`}
          </T>
          {openHere ? null : (
            <>
              <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}>
                <T variant="body" style={{ flex: 1 }}>
                  {t('quran.pagesRead')}
                </T>
                <T variant="body" weight="semibold" color={colors.primary}>
                  {pages}
                </T>
              </View>
              <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}>
                <T variant="body" style={{ flex: 1 }}>
                  {t('quran.minutes')}
                </T>
                <Stepper value={minutes} min={1} max={180} step={5} onChange={setMinutes} />
              </View>
            </>
          )}
          <Pressable
            onPress={() => toggleBookmark('quran', `${surahNumber}:${end}`).catch(() => {})}
            style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3), paddingTop: space(2) }}
          >
            <Icon name="star" size={16} color={bookmarkFor(end) ? colors.primary : colors.textFaint} />
            <T variant="body" style={{ flex: 1 }} color={bookmarkFor(end) ? colors.primary : colors.text}>
              {bookmarkFor(end) ? t('quran.bookmarked') : t('quran.bookmark')}
            </T>
          </Pressable>
        </View>
      </Sheet>

      <Sheet open={readerOpen} onClose={() => setReaderOpen(false)} title={t('reader.settings')}>
        <View style={{ gap: space(5) }}>
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}>
            <T variant="body" style={{ flex: 1 }}>
              {t('reader.fontSize')}
            </T>
            <Stepper value={ayahSize} min={18} max={44} step={2} onChange={(v) => updateSettings({ quranFontSize: v }).catch(() => {})} />
          </View>
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}>
            <T variant="body" style={{ flex: 1 }}>
              {t('reader.lineHeight')}
            </T>
            <Stepper
              value={Math.round((settings.quranLineHeight ?? 1.9) * 10)}
              min={14}
              max={28}
              step={1}
              onChange={(v) => updateSettings({ quranLineHeight: Math.round(v) / 10 }).catch(() => {})}
            />
          </View>
          <View>
            <T variant="tiny" color={colors.textFaint} style={{ marginBottom: space(2) }}>
              {t('reader.theme')}
            </T>
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2) }}>
              {(['paper', 'sepia', 'night'] as const).map((key) => {
                const on = readerTheme === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => updateSettings({ quranReadingTheme: key }).catch(() => {})}
                    style={[
                      styles.themeChip,
                      { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : colors.surface },
                    ]}
                  >
                    <T variant="small" color={on ? colors.primary : colors.text} weight={on ? 'semibold' : 'regular'}>
                      {t(key === 'paper' ? 'reader.paper' : key === 'sepia' ? 'reader.sepia' : 'reader.night')}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: space(2) }}>
            <T variant="tiny" color={colors.textFaint}>
              {t('reader.translation')}
            </T>
            <View
              style={[
                styles.unavailableRow,
                { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' },
              ]}
            >
              <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
                {t('reader.translationMissing')}
              </T>
              <T variant="tiny" color={colors.textFaint}>
                {t('reader.unavailable')}
              </T>
            </View>
          </View>

          <View style={{ gap: space(2) }}>
            <T variant="tiny" color={colors.textFaint}>
              {t('reader.tafsir')}
            </T>
            {surahTafsir.length > 0 ? (
              <Pressable
                onPress={() => router.push(`/tafsir/${surahTafsir[0].id}`)}
                style={[
                  styles.unavailableRow,
                  { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' },
                ]}
              >
                <T variant="small" color={colors.text} style={{ flex: 1 }}>
                  {`${tafsirProvider.source.nameAr} · ${num(surahTafsir.length, lang)}`}
                </T>
                <Icon name="chevron" size={14} color={colors.textFaint} flip={rtl} />
              </Pressable>
            ) : (
              <T variant="small" color={colors.textMuted}>
                {t('reader.tafsirMissing')}
              </T>
            )}
          </View>
        </View>
      </Sheet>

      <Sheet open={jumpOpen} onClose={() => setJumpOpen(false)} title={t('jump.title')}>
        <View style={{ gap: space(4) }}>
          <T variant="tiny" color={colors.textFaint}>
            {t('jump.juz')}
          </T>
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: space(2) }}>
            {juzStarts().map((p, i) => (
              <Pressable
                key={`j${i}`}
                onPress={() => {
                  setJumpOpen(false);
                  router.push(`/quran/${p.surah}?ayah=${p.ayah}`);
                }}
                style={[styles.jumpChip, { borderColor: colors.border, backgroundColor: colors.surface }]}
              >
                <T variant="tiny" color={colors.text}>
                  {latinDigits(String(i + 1))}
                </T>
              </Pressable>
            ))}
          </View>
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
            {t('jump.hizb')}
          </T>
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: space(2) }}>
            {hizbStarts().map((p, i) => (
              <Pressable
                key={`h${i}`}
                onPress={() => {
                  setJumpOpen(false);
                  router.push(`/quran/${p.surah}?ayah=${p.ayah}`);
                }}
                style={[styles.jumpChip, { borderColor: colors.border, backgroundColor: colors.surface }]}
              >
                <T variant="tiny" color={colors.text}>
                  {latinDigits(String(i + 1))}
                </T>
              </Pressable>
            ))}
          </View>
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  unavailableRow: { alignItems: 'center', gap: space(2), paddingHorizontal: space(3), paddingVertical: space(2.5), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  readerRow: { alignItems: 'center', gap: space(2), paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, marginBottom: space(3) },
  themeChip: { flex: 1, alignItems: 'center', paddingVertical: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  jumpChip: { minWidth: 40, alignItems: 'center', paddingVertical: space(1), paddingHorizontal: space(2), borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth },
});
