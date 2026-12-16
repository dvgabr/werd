import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { buildMemorizationEntries, memoOverview, type PickedSurah } from '../../src/lib/memorization';
import { PORTION_LINES, daysForSurah, memoPlanDays, surahLength, surahLines, type MemoPlanDay, type PortionUnit } from '../../src/lib/memo-plan';
import { quranProvider, surahDisplayName, surahLabel } from '../../src/content';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Button, Segmented, Stepper } from '../../src/components/controls';
import { Sheet } from '../../src/components/Sheet';
import { radius, space } from '../../src/theme';
import { dayKey, instantDayLabel, num } from '../../src/lib/format';
import rawQuran from '../../src/data/quran.json';

type Ayah = [string, number, number, number];
type Surah = { n: number; name: string; en: string; type: 'makki' | 'madani'; b: string | null; ayahs: Ayah[] };
const SURAHS = (rawQuran as { surahs: Surah[] }).surahs;
const PORTION_UNITS: PortionUnit[] = ['quarter', 'half', 'page', 'twoPages', 'hizb'];

export default function HifzScreen() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const router = useRouter();
  const memorization = useStore((s) => s.memorization);
  const addMemorization = useStore((s) => s.addMemorization);
  const reviewMemorization = useStore((s) => s.reviewMemorization);
  const removeMemorization = useStore((s) => s.removeMemorization);
  const memoPlan = useStore((s) => s.settings.memoPlan);
  const setMemoPlan = useStore((s) => s.setMemoPlan);
  const scheduleReview = useStore((s) => s.scheduleReview);

  const today = dayKey(new Date());
  const [addOpen, setAddOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [planSurahOpen, setPlanSurahOpen] = useState(false);
  const [planQuery, setPlanQuery] = useState('');
  /** Every surah picked for this add, each with its own Ayah range. */
  const [picked, setPicked] = useState<PickedSurah[]>([]);
  const [focus, setFocus] = useState<number | null>(null);
  const [kind, setKind] = useState<'new' | 'revision'>('new');

  const [planDays, setPlanDays] = useState(5);
  const [planUnit, setPlanUnit] = useState<PortionUnit>('page');
  const [planSurah, setPlanSurah] = useState(2);
  const [planAyah, setPlanAyah] = useState(1);
  // The portion can be a page share or a plain count of ayat a day.
  const [planMode, setPlanMode] = useState<'portion' | 'ayahs'>('portion');
  const [planAyahsText, setPlanAyahsText] = useState('5');

  const [reviewFor, setReviewFor] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const due = useMemo(
    () => memorization.filter((m) => !m.nextReview || m.nextReview <= today).length,
    [memorization, today],
  );

  // Every one of the 114 surahs is reachable; typing only narrows the list.
  const results = useMemo(() => {
    const q = query.trim();
    if (!q) return SURAHS;
    return SURAHS.filter((s) => s.name.includes(q) || surahDisplayName(s.name).includes(q) || String(s.n) === q || s.en.toLowerCase().includes(q.toLowerCase()));
  }, [query]);

  // The plan's surah is picked from a list rather than stepped through 114 names.
  const planSurahs = useMemo(() => {
    const q = planQuery.trim();
    if (!q) return SURAHS;
    return SURAHS.filter((s) => s.name.includes(q) || surahDisplayName(s.name).includes(q) || String(s.n) === q || s.en.toLowerCase().includes(q.toLowerCase()));
  }, [planQuery]);

  // The typed count, read back as a number the plan can use.
  const planAyahsCount = Math.max(1, Math.min(surahLength(planSurah) || 1, Number(planAyahsText) || 1));
  const planSurahLines = surahLines(planSurah);
  const planDaysNeeded = daysForSurah(
    planSurah,
    planAyah,
    planUnit,
    planMode === 'ayahs' ? planAyahsCount : undefined,
  );

  const focused = picked.find((p) => p.surah === focus) ?? null;

  // The plan's next days, so today's portion can be shown without recomputing
  // it on every render and without guessing what a rest day looks like.
  const planUpcoming = useMemo(() => (memoPlan ? memoPlanDays(memoPlan, 60) : []), [memoPlan]);
  const planToday = useMemo(() => planUpcoming.find((d) => d.date === today) ?? null, [planUpcoming, today]);
  const planNext = planToday ?? planUpcoming[0] ?? null;

  const completePlanDay = async (day: MemoPlanDay) => {
    if (!memoPlan) return;
    // The portion becomes a memorisation entry, and the plan moves to the ayah
    // after it, so the same portion is never counted twice.
    await addMemorization({
      surah: day.surah,
      ayahStart: day.fromAyah,
      ayahEnd: day.toAyah,
      kind: 'new',
      quality: null,
      lastReview: null,
      nextReview: today,
      notes: null,
      difficulty: null,
      durationMinutes: 0,
      type: 'new',
    });
    // The portion is due for its first review today, so the loop the plan opens
    // does not dead-end in the unscheduled list.
    const created = useStore
      .getState()
      .memorization.find((m) => m.surah === day.surah && m.ayahStart === day.fromAyah && m.ayahEnd === day.toAyah);
    if (created) await scheduleReview(created.id, 0);
    await setMemoPlan({
      ...memoPlan,
      startDate: today,
      surah: day.endsSurah ? Math.min(114, day.surah + 1) : day.surah,
      fromAyah: day.endsSurah ? 1 : day.toAyah + 1,
    });
  };

  const toggleSurah = (n: number, length: number) => {
    setPicked((current) => {
      if (current.some((p) => p.surah === n)) {
        setFocus((f) => (f === n ? null : f));
        return current.filter((p) => p.surah !== n);
      }
      setFocus(n);
      // A surah is added as its whole range; the steppers can narrow it.
      return [...current, { surah: n, from: 1, to: length }];
    });
  };

  const updateFocused = (patch: Partial<Pick<PickedSurah, 'from' | 'to'>>) => {
    if (focus == null) return;
    setPicked((current) => current.map((p) => (p.surah === focus ? { ...p, ...patch } : p)));
  };

  const save = async () => {
    if (!picked.length) return;
    const entries = buildMemorizationEntries({
      picked,
      surahLength: (n: number) => SURAHS[n - 1]?.ayahs.length ?? 1,
      kind,
      today,
    });
    // One saved record per surah: nothing is merged into a single range.
    for (const entry of entries) await addMemorization(entry);
    setAddOpen(false);
    setQuery('');
    setPicked([]);
    setFocus(null);
  };

  const reviewed = memorization.find((m) => m.id === reviewFor) ?? null;

  // The map is computed from the saved ranges (overlaps merged), so a surah is
  // only "complete" when every one of its ayahs is memorized (Stage 3 §2.3).
  const overview = useMemo(() => memoOverview(memorization, new Date().toISOString()), [memorization]);

  return (
    <Screen>
      <PageHeader title={t('hifz.title')} subtitle={t('hifz.subtitle')} />

      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        <Card tone="primarySoft" style={{ borderColor: 'transparent' }}>
          <View style={[styles.summary, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.primary}>
                {t('hifz.dueToday')}
              </T>
              <T variant="h2" weight="semibold" color={colors.primary} style={{ marginTop: space(1) }}>
                {`${num(due, lang)} ${t('hifz.ranges')}`}
              </T>
              <T variant="tiny" color={colors.primary} style={{ marginTop: 2 }}>
                {`${num(memorization.length, lang)} ${t('hifz.total')}`}
              </T>
            </View>
            <View style={{ gap: space(2), alignItems: rtl ? 'flex-start' : 'flex-end' }}>
              <Pressable onPress={() => setAddOpen(true)} style={[styles.addBtn, { backgroundColor: colors.primary }]}>
                <Icon name="plus" size={16} color={colors.onPrimary} />
                <T variant="small" weight="semibold" color={colors.onPrimary}>
                  {t('hifz.add')}
                </T>
              </Pressable>
              <Pressable
                onPress={() => router.push('/quran/revision')}
                style={[styles.addBtn, { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.primary }]}
              >
                <Icon name="calendar" size={14} color={colors.primary} />
                <T variant="small" color={colors.primary}>
                  {t('rev.title')}
                </T>
              </Pressable>
            </View>
          </View>
        </Card>

        <Card>
          <View style={{ gap: space(3) }}>
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center' }}>
              <T variant="body" weight="medium" style={{ flex: 1 }}>
                {t('hifz.mapTitle')}
              </T>
              <T variant="small" weight="semibold" color={colors.primary}>
                {`${num(overview.percent, lang)}%`}
              </T>
            </View>
            <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.primarySoft, overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, overview.percent)}%`, height: 8, backgroundColor: colors.primary }} />
            </View>
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: space(3) }}>
              <T variant="tiny" color={colors.textMuted}>{`${t('hifz.mapAyahs')}: ${num(overview.memorizedAyahs, lang)} / ${num(overview.totalAyahs, lang)}`}</T>
              <T variant="tiny" color={colors.textMuted}>{`${t('hifz.mapSurahs')}: ${num(overview.completeSurahs, lang)}`}</T>
              <T variant="tiny" color={colors.textMuted}>{`${t('hifz.mapJuz')}: ${num(overview.touchedJuz, lang)}`}</T>
            </View>
            {overview.surahs.length === 0 ? null : (
              <View style={{ gap: space(2), marginTop: space(1) }}>
                {overview.surahs.slice(0, 6).map((row) => {
                  const label = surahLabel(row.surah);
                  const stateColor =
                    row.state === 'complete' ? colors.success : row.state === 'needsRevision' ? colors.warning : colors.primary;
                  const stateLabel =
                    row.state === 'complete' ? t('hifz.stateComplete') : row.state === 'needsRevision' ? t('hifz.stateRevision') : t('hifz.statePartial');
                  return (
                    <View key={row.surah} style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(2) }}>
                      <T variant="small" style={{ flex: 1 }}>{label}</T>
                      <T variant="tiny" color={colors.textFaint}>{`${num(row.memorized, lang)} / ${num(row.total, lang)}`}</T>
                      <View style={{ paddingHorizontal: space(2), paddingVertical: 2, borderRadius: radius.pill, backgroundColor: `${stateColor}1A` }}>
                        <T variant="tiny" color={stateColor}>{stateLabel}</T>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </Card>

        <View>
          <SectionHeader title={t('hifz.planTitle')} />
          <Card>
            {!memoPlan ? (
              <View style={{ gap: space(3) }}>
                <T variant="tiny" color={colors.textFaint}>
                  {t('hifz.planEmpty')}
                </T>
                <View style={[styles.planRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <T variant="small" style={{ flex: 1 }}>{t('hifz.planDays')}</T>
                  <Stepper value={planDays} min={1} max={7} onChange={setPlanDays} />
                </View>
                <View style={{ gap: space(2) }}>
                  <T variant="small">{t('hifz.planHowMuch')}</T>
                  <Segmented
                    options={[
                      { key: 'portion', label: t('hifz.planByPortion') },
                      { key: 'ayahs', label: t('hifz.planByAyahs') },
                    ]}
                    value={planMode}
                    onChange={setPlanMode}
                  />
                  {planMode === 'portion' ? (
                    <Segmented
                      options={PORTION_UNITS.map((u) => ({ key: u, label: t(`hifz.portion.${u}`) }))}
                      value={planUnit}
                      onChange={setPlanUnit}
                    />
                  ) : (
                    <View style={[styles.planRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <T variant="small" style={{ flex: 1 }}>{t('hifz.planAyahsPerDay')}</T>
                      <TextInput
                        value={planAyahsText}
                        onChangeText={(v) => setPlanAyahsText(v.replace(/[^0-9]/g, '').slice(0, 3))}
                        keyboardType="number-pad"
                        placeholder="5"
                        placeholderTextColor={colors.textFaint}
                        accessibilityLabel={t('hifz.planAyahsPerDay')}
                        style={[styles.ayahInput, { borderColor: colors.border, color: colors.text }]}
                      />
                    </View>
                  )}
                </View>
                <View style={{ gap: space(2) }}>
                  <T variant="small">{t('hifz.planSurah')}</T>
                  <Pressable
                    onPress={() => setPlanSurahOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel={t('hifz.planSurah')}
                    style={[styles.dropdown, { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                  >
                    <T variant="small" style={{ flex: 1 }}>{`${num(planSurah, lang)}. ${surahLabel(planSurah)}`}</T>
                    <Icon name="chevronDown" size={16} color={colors.textMuted} />
                  </Pressable>
                </View>
                <View style={[styles.planRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <T variant="small" style={{ flex: 1 }}>{t('hifz.planAyah')}</T>
                  <Stepper
                    value={planAyah}
                    min={1}
                    max={Math.max(1, surahLength(planSurah))}
                    onChange={setPlanAyah}
                  />
                </View>
                <T variant="tiny" color={colors.textFaint}>
                  {`${t('hifz.planSurahLines').replace('{lines}', num(planSurahLines, lang))} · ${
                    planMode === 'portion'
                      ? t('hifz.planLinesPerDay').replace('{lines}', num(PORTION_LINES[planUnit], lang))
                      : t('hifz.planAyahsPerDayShort').replace('{count}', num(planAyahsCount, lang))
                  } · ${t('hifz.planDaysNeeded').replace('{days}', num(planDaysNeeded, lang))}`}
                </T>
                <Button
                  label={t('hifz.planStart')}
                  onPress={() =>
                    setMemoPlan({
                      startDate: today,
                      daysPerWeek: planDays,
                      unit: planUnit,
                      surah: planSurah,
                      fromAyah: planAyah,
                      mode: planMode,
                      ayahsPerDay: planMode === 'ayahs' ? planAyahsCount : undefined,
                    })
                  }
                />
              </View>
            ) : (
              <View style={{ gap: space(2) }}>
                <T variant="tiny" color={colors.textFaint}>
                  {planToday ? t('hifz.planToday') : `${t('hifz.planRest')} · ${t('hifz.planNext')}`}
                </T>
                {planNext ? (
                  <>
                    <T variant="body" weight="medium">
                      {`${surahLabel(planNext.surah)} · ${num(planNext.fromAyah, lang)}–${num(planNext.toAyah, lang)}`}
                    </T>
                    <Button label={t('hifz.planDone')} onPress={() => completePlanDay(planNext)} />
                  </>
                ) : null}
                <Pressable onPress={() => setMemoPlan(null)} style={{ alignSelf: 'center', paddingVertical: space(2) }}>
                  <T variant="tiny" weight="medium" color={colors.primary}>{t('hifz.planEdit')}</T>
                </Pressable>
              </View>
            )}
          </Card>
        </View>

        <View>
          <SectionHeader title={t('hifz.myRanges')} />
          <Card padded={false}>
            {memorization.length === 0 ? (
              <Pressable onPress={() => setAddOpen(true)} style={[styles.empty, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="book" size={16} color={colors.primary} />
                </View>
                <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
                  {t('hifz.empty')}
                </T>
              </Pressable>
            ) : (
              memorization.map((m, i) => {
                const s = SURAHS[m.surah - 1];
                const isDue = !m.nextReview || m.nextReview <= today;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      setReviewFor(m.id);
                      setConfirmDelete(false);
                    }}
                    style={[
                      styles.row,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    ]}
                  >
                    <View style={[styles.badge, { backgroundColor: isDue ? colors.primarySoft : colors.surfaceAlt }]}>
                      <Icon name={m.kind === 'new' ? 'star' : 'list'} size={15} color={isDue ? colors.primary : colors.textMuted} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T variant="body" weight="medium">
                        {`${s ? surahDisplayName(s.name) : ''} · ${t('hifz.from')} ${num(m.ayahStart, lang)} ${t('hifz.to')} ${num(m.ayahEnd, lang)}`}
                      </T>
                      <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                        {m.nextReview
                          ? isDue
                            ? t('hifz.dueNow')
                            : `${t('hifz.nextReview')} ${instantDayLabel(m.nextReview, lang)}`
                          : t('hifz.dueNow')}
                      </T>
                    </View>
                    <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
                  </Pressable>
                );
              })
            )}
          </Card>
        </View>
      </View>

      <Sheet open={planSurahOpen} onClose={() => setPlanSurahOpen(false)} title={t('hifz.planSurah')}>
        <View style={{ gap: space(2) }}>
          <TextInput
            value={planQuery}
            onChangeText={setPlanQuery}
            placeholder={t('quran.search')}
            placeholderTextColor={colors.textFaint}
            style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
          />
          <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
            {planSurahs.map((s) => (
              <Pressable
                key={s.n}
                onPress={() => {
                  setPlanSurah(s.n);
                  setPlanAyah(1);
                  setPlanSurahOpen(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: planSurah === s.n }}
                style={[
                  styles.pickRow,
                  {
                    flexDirection: rtl ? 'row-reverse' : 'row',
                    backgroundColor: planSurah === s.n ? colors.primarySoft : 'transparent',
                  },
                ]}
              >
                {planSurah === s.n ? <Icon name="check" size={14} color={colors.primary} /> : null}
                <T variant="small" style={{ flex: 1 }}>{`${num(s.n, lang)}. ${surahDisplayName(s.name)}`}</T>
                <T variant="tiny" color={colors.textFaint}>{t('hifz.verseCount', { count: num(s.ayahs.length, lang) })}</T>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Sheet>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title={t('hifz.add')} footer={<Button label={t('hifz.saveCount', { count: picked.length })} onPress={save} disabled={picked.length === 0} />}>
        <View style={{ gap: space(4) }}>
          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.label}>
              {t('hifz.surah')}
            </T>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('quran.search')}
              placeholderTextColor={colors.textFaint}
              style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
            />
            <ScrollView style={{ maxHeight: 260, marginTop: space(2) }} keyboardShouldPersistTaps="handled">
              {results.map((s) => (
                <Pressable
                  key={s.n}
                  onPress={() => toggleSurah(s.n, s.ayahs.length)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: picked.some((p) => p.surah === s.n) }}
                  style={[
                    styles.pickRow,
                    {
                      flexDirection: rtl ? 'row-reverse' : 'row',
                      backgroundColor: picked.some((p) => p.surah === s.n) ? colors.primarySoft : 'transparent',
                    },
                  ]}
                >
                  {picked.some((p) => p.surah === s.n) ? <Icon name="check" size={14} color={colors.primary} /> : null}
                  <T variant="small" style={{ flex: 1 }}>
                    {`${num(s.n, lang)}. ${surahDisplayName(s.name)}`}
                  </T>
                  <T variant="tiny" color={colors.textFaint}>
                    {t('hifz.verseCount', { count: num(s.ayahs.length, lang) })}
                  </T>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {picked.length ? (
            <View style={{ gap: space(2) }}>
              <T variant="tiny" color={colors.textFaint} style={styles.label}>
                {t('hifz.picked', { count: picked.length })}
              </T>
              <View style={[styles.inline, { flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap' }]}>
                {picked.map((item) => {
                  const length = SURAHS[item.surah - 1]?.ayahs.length ?? item.to;
                  const whole = item.from === 1 && item.to === length;
                  const range = whole
                    ? t('hifz.verseCount', { count: num(length, lang) })
                    : `${num(item.from, lang)}-${num(item.to, lang)} ${t('hifz.ofTotal', { total: num(length, lang) })}`;
                  return (
                    <Pressable
                      key={item.surah}
                      onPress={() => setFocus(item.surah)}
                      style={[
                        styles.chip,
                        {
                          flexDirection: rtl ? 'row-reverse' : 'row',
                          backgroundColor: focus === item.surah ? colors.primarySoft : colors.surfaceAlt,
                          borderColor: focus === item.surah ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <T variant="tiny" color={focus === item.surah ? colors.primary : colors.textMuted}>
                        {`${surahLabel(item.surah)} · ${range}`}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
              {focused ? (
                <View style={[styles.inline, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={{ flex: 1 }}>
                    <T variant="tiny" color={colors.textFaint} style={styles.label}>
                      {t('hifz.from')}
                    </T>
                    <Stepper
                      value={focused.from}
                      min={1}
                      max={SURAHS[focused.surah - 1].ayahs.length}
                      onChange={(v) => updateFocused({ from: v, to: Math.max(v, focused.to) })}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="tiny" color={colors.textFaint} style={styles.label}>
                      {t('hifz.to')}
                    </T>
                    <Stepper
                      value={focused.to}
                      min={focused.from}
                      max={SURAHS[focused.surah - 1].ayahs.length}
                      onChange={(v) => updateFocused({ to: v })}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          ) : (
            <T variant="tiny" color={colors.textFaint}>
              {t('hifz.pickHint')}
            </T>
          )}

          <Segmented
            options={[
              { key: 'new', label: t('hifz.kindNew') },
              { key: 'revision', label: t('hifz.kindRevision') },
            ]}
            value={kind}
            onChange={setKind}
          />
        </View>
      </Sheet>

      <Sheet
        open={reviewFor !== null}
        onClose={() => setReviewFor(null)}
        title={t('hifz.review')}
        footer={
          <View style={{ gap: space(3) }}>
            <Button label={t('common.close')} variant="ghost" onPress={() => setReviewFor(null)} />
            <Pressable onPress={() => setConfirmDelete(true)} style={{ alignItems: 'center', paddingVertical: space(2) }}>
              <T variant="small" color={colors.error}>
                {confirmDelete ? t('common.confirm') : t('hifz.delete')}
              </T>
            </Pressable>
            {confirmDelete && reviewed ? (
              <Button
                label={t('hifz.delete')}
                variant="ghost"
                onPress={async () => {
                  await removeMemorization(reviewed.id);
                  setReviewFor(null);
                  setConfirmDelete(false);
                }}
              />
            ) : null}
          </View>
        }
      >
        {reviewed ? (
          <View style={{ gap: space(4) }}>
            <T variant="body" weight="medium">
              {`${surahLabel(reviewed.surah)} · ${t('hifz.from')} ${num(reviewed.ayahStart, lang)} ${t('hifz.to')} ${num(reviewed.ayahEnd, lang)}`}
            </T>
            <T variant="small" color={colors.textMuted}>
              {t('hifz.qualityHint')}
            </T>
            <View style={[styles.qualityRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {[1, 2, 3, 4, 5].map((q) => (
                <Pressable
                  key={q}
                  onPress={async () => {
                    await reviewMemorization(reviewed.id, q);
                    setReviewFor(null);
                  }}
                  style={[styles.quality, { borderColor: colors.border, backgroundColor: reviewed.quality === q ? colors.primary : 'transparent' }]}
                >
                  <T variant="body" weight="semibold" color={reviewed.quality === q ? colors.onPrimary : colors.text}>
                    {num(q, lang)}
                  </T>
                </Pressable>
              ))}
            </View>
            {reviewed.lastReview ? (
              <T variant="tiny" color={colors.textFaint}>
                {`${t('hifz.lastReview')} ${reviewed.lastReview}`}
              </T>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dropdown: {
    alignItems: 'center',
    gap: space(2),
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space(3),
    minHeight: 44,
  },
  planRow: { alignItems: 'center', gap: space(2) },
  ayahInput: {
    width: 76,
    height: 44,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    textAlign: 'center',
    fontFamily: 'System',
  },
  summary: { alignItems: 'center', gap: space(3) },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill },
  row: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  empty: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(4) },
  badge: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { marginBottom: space(2) },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.sm, paddingHorizontal: space(3), paddingVertical: space(2.5), fontSize: 15 },
  pickRow: { alignItems: 'center', gap: space(2), paddingHorizontal: space(2), paddingVertical: space(2), borderRadius: radius.sm },
  chip: { paddingHorizontal: space(2), paddingVertical: 4, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  inline: { gap: space(3) },
  qualityRow: { gap: space(2) },
  quality: { flex: 1, alignItems: 'center', paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
});
