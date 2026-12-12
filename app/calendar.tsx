import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../src/store';
import { useTheme } from '../src/theme/useTheme';
import { useI18n } from '../src/i18n';
import { T } from '../src/components/Text';
import { Icon } from '../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../src/components/layout';
import { Button } from '../src/components/controls';
import { Sheet } from '../src/components/Sheet';
import { radius, space } from '../src/theme';
import { useRangeStats } from '../src/hooks/useRangeStats';
import { buildDayItems, completedCount, dayPercent, optionalPercent } from '../src/lib/report';
import { scheduleFor } from '../src/lib/prayer';
import { dayKey, num } from '../src/lib/format';
import { hijriLabel, hijriMonthName, monthYearLabel, toHijri, weekdayName } from '../src/lib/hijri';
import { occasionLabel, occasionNote, occasionsForDate } from '../src/lib/islamic-calendar';
import type { Category, DailyRecord, PrayerKey, PrayerRecord } from '../src/types';

const PRAYERS: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export default function CalendarScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const userOccasions = useStore((s) => s.userOccasions);
  const addUserOccasion = useStore((s) => s.addUserOccasion);
  const setOccasionConfirmation = useStore((s) => s.setOccasionConfirmation);
  const removeUserOccasion = useStore((s) => s.removeUserOccasion);
  const activities = useStore((s) => s.activities);
  const stats = useRangeStats(150);

  const [cursor, setCursor] = useState(new Date());
  const [selected, setSelected] = useState<string | null>(null);
  // Category filter for the day panel (Stage 4 §6.3).
  const [filter, setFilter] = useState<Category | 'all'>('all');
  const [occOpen, setOccOpen] = useState(false);
  const [occTitle, setOccTitle] = useState('');
  const [occMonth, setOccMonth] = useState('9');
  const [occDay, setOccDay] = useState('1');

  const today = dayKey(new Date());
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = first.getDay();

  const monthLabel = monthYearLabel(first, lang);
  const hijriRange = (() => {
    const start = toHijri(first, settings.hijriOffset);
    const mid = toHijri(new Date(year, month, 15), settings.hijriOffset);
    if (start.month !== mid.month) {
      return `${hijriMonthName(start.month, lang)} – ${hijriMonthName(mid.month, lang)} ${num(mid.year, lang)} هـ`;
    }
    return `${hijriMonthName(start.month, lang)} ${num(start.year, lang)} هـ`;
  })();

  const cells = useMemo(() => {
    const out: { key: string | null; day: number }[] = [];
    for (let i = 0; i < leading; i += 1) out.push({ key: null, day: 0 });
    for (let d = 1; d <= daysInMonth; d += 1) {
      out.push({ key: dayKey(new Date(year, month, d)), day: d });
    }
    return out;
  }, [leading, daysInMonth, year, month]);

  const selectedItems = useMemo(() => {
    if (!selected) return [];
    const date = new Date(`${selected}T12:00:00`);
    const dayRecords: Record<string, DailyRecord> = {};
    for (const r of stats.records) if (r.date === selected) dayRecords[r.activityId] = r;
    const dayPrayers: Partial<Record<PrayerKey, PrayerRecord>> = {};
    for (const p of stats.prayers) if (p.date === selected) dayPrayers[p.prayer] = p;
    const daySnaps = stats.snapshots.filter((s) => s.date === selected);
    return buildDayItems({
      date,
      dateKey: selected,
      todayKey: today,
      now: new Date(),
      activities,
      snapshot: daySnaps,
      records: dayRecords,
      prayers: dayPrayers,
      times: scheduleFor(date, settings),
      settings,
    });
  }, [selected, stats.records, stats.prayers, stats.snapshots, activities, settings, today]);

  const shift = (delta: number) => setCursor(new Date(year, month + delta, 1));

  const filteredItems = useMemo(
    () => (filter === 'all' ? selectedItems : selectedItems.filter((it) => it.category === filter)),
    [selectedItems, filter],
  );

  const selectedDay = selected ? new Date(`${selected}T12:00:00`) : null;
  const selectedHijri = selectedDay
    ? `${weekdayName(selectedDay, lang)} · ${hijriLabel(selectedDay, lang, settings.hijriOffset)}`
    : '';
  const selectedHijriDate = selectedDay ? toHijri(selectedDay, settings.hijriOffset) : null;
  const selectedOccasions = selectedDay ? occasionsForDate(selectedDay, settings.hijriOffset) : [];
  const selectedUserOccasions = selectedHijriDate
    ? userOccasions.filter((o) => o.hijriMonth === selectedHijriDate.month && o.hijriDay === selectedHijriDate.day)
    : [];

  return (
    <Screen>
      <PageHeader title={t('calendar.title')} subtitle={hijriRange} />

      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        <View style={[styles.monthBar, { backgroundColor: colors.surface, borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Pressable onPress={() => shift(-1)} hitSlop={8} style={styles.arrow}>
            <Icon name="back" size={16} color={colors.text} flip={rtl} />
          </Pressable>
          <T variant="body" weight="semibold" style={{ flex: 1, textAlign: 'center' }}>
            {monthLabel}
          </T>
          <Pressable onPress={() => shift(1)} hitSlop={8} style={styles.arrow}>
            <Icon name="chevron" size={16} color={colors.text} flip={rtl} />
          </Pressable>
        </View>

        <T variant="tiny" color={colors.textFaint}>
          {t('calendar.calculatedNote')}
        </T>

        <View style={[styles.filterRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          {(['all', 'prayer', 'quran', 'adhkar', 'habit', 'sunnah', 'fasting'] as (Category | 'all')[]).map((key) => {
            const active = filter === key;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                accessibilityRole="button"
                accessibilityLabel={key === 'all' ? t('common.all') : t(`cat.${key}`)}
                style={[styles.filterChip, { backgroundColor: active ? colors.primary : colors.surface, borderColor: active ? colors.primary : colors.border }]}
              >
                <T variant="tiny" weight={active ? 'semibold' : 'regular'} color={active ? colors.onPrimary : colors.textMuted}>
                  {key === 'all' ? t('common.all') : t(`cat.${key}`)}
                </T>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => setOccOpen(true)}
          style={[styles.monthBar, { backgroundColor: colors.surface, borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
          accessibilityRole="button"
          accessibilityLabel={t('calendar.addOccasion')}
        >
          <Icon name="plus" size={15} color={colors.primary} />
          <T variant="small" color={colors.primary} weight="medium" style={{ flex: 1 }}>
            {t('calendar.addOccasion')}
          </T>
        </Pressable>

        <Card>
          <View style={[styles.weekRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {(lang === 'ar' ? ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S']).map((d, i) => (
              <T key={`${d}-${i}`} variant="tiny" color={colors.textFaint} style={styles.weekCell}>
                {d}
              </T>
            ))}
          </View>
          <View style={[styles.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {cells.map((c, i) => {
              if (!c.key) return <View key={`blank-${i}`} style={styles.cell} />;
              const pct = stats.percents[c.key];
              const has = typeof pct === 'number' && pct > 0;
              const isToday = c.key === today;
              const bg = !has ? 'transparent' : pct >= 80 ? colors.primary : pct >= 40 ? colors.primarySoft : colors.surfaceAlt;
              const fg = pct >= 80 ? colors.onPrimary : has ? colors.primary : colors.textMuted;
              const occasions = occasionsForDate(new Date(`${c.key}T12:00:00`), settings.hijriOffset);
              return (
                <Pressable key={c.key} onPress={() => setSelected(c.key)} style={styles.cell}>
                  <View
                    style={[
                      styles.dayDot,
                      { backgroundColor: bg, borderColor: isToday ? colors.primary : 'transparent', borderWidth: isToday ? 1.5 : 0 },
                    ]}
                  >
                    <T variant="small" weight={isToday ? 'semibold' : 'regular'} color={isToday ? colors.primary : fg}>
                      {num(c.day, lang)}
                    </T>
                  </View>
                  {occasions.length ? (
                    <View
                      accessibilityLabel={occasionLabel(occasions[0], lang)}
                      style={[styles.occasionDot, { backgroundColor: occasions[0].type === 'eid' ? colors.warning : colors.primary }]}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          <View style={[styles.legend, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {[
              { c: colors.primary, label: t('calendar.high') },
              { c: colors.primarySoft, label: t('calendar.mid') },
              { c: colors.surfaceAlt, label: t('calendar.low') },
            ].map((l) => (
              <View key={l.label} style={[styles.legendItem, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.legendDot, { backgroundColor: l.c }]} />
                <T variant="tiny" color={colors.textFaint}>
                  {l.label}
                </T>
              </View>
            ))}
          </View>
        </Card>

        <View>
          <SectionHeader title={t('calendar.last30')} />
          <Card>
            <View style={[styles.summaryRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1 }}>
                <T variant="tiny" color={colors.textFaint}>
                  {t('calendar.average')}
                </T>
                <T variant="h2" weight="semibold" color={colors.primary} style={{ marginTop: space(1) }}>
                  {`${Math.round(
                    Object.keys(stats.percents).reduce((s, k) => s + stats.percents[k], 0) / Math.max(1, Object.keys(stats.percents).length),
                  )}%`}
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T variant="tiny" color={colors.textFaint}>
                  {t('calendar.daysTracked')}
                </T>
                <T variant="h2" weight="semibold" style={{ marginTop: space(1) }}>
                  {`${Object.keys(stats.percents).filter((k) => stats.percents[k] > 0).length}`}
                </T>
              </View>
            </View>
          </Card>
        </View>
      </View>

      <Sheet open={selected !== null} onClose={() => setSelected(null)} title={selected ? `${selected.split('-')[2]}/${selected.split('-')[1]}` : ''}>
        <View style={{ gap: space(3) }}>
          {selected ? (
            <T variant="tiny" color={colors.textFaint}>
              {`${selectedHijri} · ${t('calendar.calculated')}`}
            </T>
          ) : null}
          {selectedUserOccasions.length ? (
            <View style={{ gap: space(2) }}>
              {selectedUserOccasions.map((o) => (
                <View key={o.id} style={[styles.occasionRow, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                  <T variant="small" weight="medium">
                    {lang === 'ar' ? o.titleAr : o.titleEn}
                  </T>
                  <T variant="tiny" color={colors.textFaint}>
                    {o.confirmation === 'confirmed' ? t('calendar.confirmedByYou') : t('calendar.calculated')}
                  </T>
                  <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(3), marginTop: space(1) }}>
                    <Pressable onPress={() => setOccasionConfirmation(o.id, o.confirmation !== 'confirmed')}>
                      <T variant="tiny" color={colors.primary}>
                        {o.confirmation === 'confirmed' ? t('calendar.unconfirm') : t('calendar.confirmMine')}
                      </T>
                    </Pressable>
                    <Pressable onPress={() => removeUserOccasion(o.id)}>
                      <T variant="tiny" color={colors.error}>
                        {t('common.delete')}
                      </T>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {selectedOccasions.length ? (
            <View style={{ gap: space(2) }}>
              {selectedOccasions.map((o) => (
                <View key={o.id} style={[styles.occasionRow, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
                  <T variant="small" weight="medium" color={colors.text}>
                    {occasionLabel(o, lang)}
                  </T>
                  <T variant="tiny" color={colors.textFaint}>
                    {`${t('calendar.calculated')} · ${occasionNote(o, lang)}`}
                  </T>
                </View>
              ))}
            </View>
          ) : null}
          <View style={[styles.summaryRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <T variant="body" weight="semibold" color={colors.primary}>
              {`${dayPercent(selectedItems)}%`}
            </T>
            <T variant="small" color={colors.textMuted} style={{ writingDirection: 'ltr' }}>
              {`${completedCount(selectedItems).completed} / ${completedCount(selectedItems).total}`}
            </T>
          </View>
          <T variant="tiny" color={colors.textFaint}>
            {`${t('progress.optional')} ${optionalPercent(selectedItems)}%`}
          </T>
          {filteredItems.map((it) => {
            const done = it.target > 0 && it.done >= it.target;
            return (
              <View key={it.key} style={[styles.detailRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.tick, { backgroundColor: done ? colors.primary : colors.surfaceAlt }]}>
                  {done ? <Icon name="check" size={11} color={colors.onPrimary} strokeWidth={3} /> : null}
                </View>
                <T variant="small" style={{ flex: 1 }} color={done ? colors.text : colors.textMuted}>
                  {lang === 'ar' ? it.titleAr : it.titleEn}
                </T>
                {it.target > 1 ? (
                  <T variant="tiny" color={colors.textFaint} style={{ writingDirection: 'ltr' }}>
                    {`${Math.round(it.done)}/${Math.round(it.target)}`}
                  </T>
                ) : null}
              </View>
            );
          })}
          <Pressable
            onPress={() => {
              const key = selected;
              setSelected(null);
              if (key) router.push(`/prayers/fajr?date=${key}`);
            }}
            style={[styles.editBtn, { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
          >
            <Icon name="edit" size={14} color={colors.primary} />
            <T variant="small" weight="medium" color={colors.primary}>
              {t('calendar.editDay')}
            </T>
          </Pressable>
          <Pressable
            onPress={() => {
              const key = selected;
              setSelected(null);
              if (key) router.push(`/records/${key}`);
            }}
            style={[styles.editBtn, { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row', marginTop: 0 }]}
          >
            <Icon name="edit" size={14} color={colors.primary} />
            <T variant="small" weight="medium" color={colors.primary}>
              {t('calendar.editActivities')}
            </T>
          </Pressable>
        </View>
      </Sheet>

      <Sheet
        open={occOpen}
        onClose={() => setOccOpen(false)}
        title={t('calendar.addOccasion')}
        footer={
          <Button
            label={t('common.save')}
            disabled={!occTitle.trim() || !Number(occMonth) || !Number(occDay)}
            onPress={async () => {
              await addUserOccasion({
                titleAr: occTitle.trim(),
                titleEn: occTitle.trim(),
                hijriMonth: Math.min(12, Math.max(1, Number(occMonth))),
                hijriDay: Math.min(30, Math.max(1, Number(occDay))),
                note: null,
              });
              setOccTitle('');
              setOccOpen(false);
            }}
          />
        }
      >
        <View style={{ gap: space(4) }}>
          <View>
            <T variant="tiny" color={colors.textFaint} style={{ marginBottom: space(2) }}>
              {t('calendar.occasionName')}
            </T>
            <TextInput
              value={occTitle}
              onChangeText={setOccTitle}
              placeholder={t('calendar.occasionPlaceholder')}
              placeholderTextColor={colors.textFaint}
              style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
            />
          </View>
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(3) }}>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.textFaint} style={{ marginBottom: space(2) }}>
                {t('calendar.hijriMonth')}
              </T>
              <TextInput
                value={occMonth}
                onChangeText={setOccMonth}
                keyboardType="number-pad"
                style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'left' }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.textFaint} style={{ marginBottom: space(2) }}>
                {t('calendar.hijriDay')}
              </T>
              <TextInput
                value={occDay}
                onChangeText={setOccDay}
                keyboardType="number-pad"
                style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'left' }]}
              />
            </View>
          </View>
          <T variant="tiny" color={colors.textFaint}>
            {t('calendar.occasionHint')}
          </T>
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  monthBar: { alignItems: 'center', borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingVertical: space(2) },
  arrow: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  weekRow: { marginBottom: space(2) },
  weekCell: { flex: 1, textAlign: 'center' },
  grid: { flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: space(1) },
  dayDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  legend: { marginTop: space(3), gap: space(3) },
  filterRow: { flexWrap: 'wrap', gap: space(2) },
  filterChip: { paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space(3), paddingVertical: space(2.5) },
  occasionDot: { width: 4, height: 4, borderRadius: 2, marginTop: 2 },
  occasionRow: { gap: 2, padding: space(2.5), borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth },
  legendItem: { alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  summaryRow: { alignItems: 'center', gap: space(3) },
  detailRow: { alignItems: 'center', gap: space(2) },
  editBtn: { alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: space(3), paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  tick: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
