import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { latinDigits } from '../../src/lib/format';
import { quranProvider } from '../../src/content';

const POSTPONE_DAYS = [1, 3, 7];
const SCHEDULE_DAYS = [0, 1, 3, 7, 14];

export default function RevisionScreen() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const reviews = useStore((s) => s.reviews);
  const memorization = useStore((s) => s.memorization);
  const completeReview = useStore((s) => s.completeReview);
  const rescheduleReview = useStore((s) => s.rescheduleReview);
  const dropReview = useStore((s) => s.dropReview);
  const scheduleReview = useStore((s) => s.scheduleReview);

  const today = new Date().toISOString().slice(0, 10);
  const rangeLabel = (memorizationId: string) => {
    const range = memorization.find((m) => m.id === memorizationId);
    if (!range) return '';
    const name = quranProvider.surah(range.surah)?.name ?? '';
    return `${name} · ${latinDigits(String(Math.min(range.ayahStart, range.ayahEnd)))}–${latinDigits(String(Math.max(range.ayahStart, range.ayahEnd)))}`;
  };

  const due = useMemo(() => reviews.filter((r) => !r.completedAt && r.scheduledAt.slice(0, 10) <= today), [reviews, today]);
  const upcoming = useMemo(() => reviews.filter((r) => !r.completedAt && r.scheduledAt.slice(0, 10) > today), [reviews, today]);
  const scheduledIds = useMemo(() => new Set(reviews.filter((r) => !r.completedAt).map((r) => r.memorizationId)), [reviews]);
  const unplanned = useMemo(() => memorization.filter((m) => !scheduledIds.has(m.id)), [memorization, scheduledIds]);

  const chip = (label: string, onPress: () => void, tone: 'plain' | 'primary' = 'plain') => (
    <Pressable
      key={label}
      onPress={onPress}
      style={[
        styles.chip,
        {
          borderColor: tone === 'primary' ? colors.primary : colors.border,
          backgroundColor: tone === 'primary' ? colors.primarySoft : colors.surface,
        },
      ]}
    >
      <T variant="tiny" color={tone === 'primary' ? colors.primary : colors.text}>
        {label}
      </T>
    </Pressable>
  );

  return (
    <Screen>
      <PageHeader title={t('rev.title')} subtitle={t('rev.subtitle')} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(4) }} showsVerticalScrollIndicator={false}>
        <View>
          <SectionHeader title={t('rev.due')} />
          {due.length === 0 ? (
            <Card>
              <T variant="small" color={colors.textMuted} align="center">
                {t('rev.none')}
              </T>
            </Card>
          ) : (
            <View style={{ gap: space(3) }}>
              {due.map((review) => (
                <Card key={review.id}>
                  <T variant="body" weight="medium">
                    {rangeLabel(review.memorizationId)}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {`${latinDigits(review.scheduledAt.slice(0, 10))}`}
                  </T>
                  <T variant="tiny" color={colors.textMuted} style={{ marginTop: space(3) }}>
                    {`${t('rev.done')}: ${t('rev.quality1')} 1 → 5 ${t('rev.quality5')}`}
                  </T>
                  <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2), marginTop: space(2) }}>
                    {[1, 2, 3, 4, 5].map((q) => (
                      <Pressable
                        key={q}
                        onPress={() => completeReview(review.id, q).catch(() => {})}
                        style={[styles.qChip, { borderColor: colors.border, backgroundColor: colors.surface }]}
                      >
                        <T variant="tiny" color={colors.text}>
                          {latinDigits(String(q))}
                        </T>
                      </Pressable>
                    ))}
                  </View>
                  <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2), marginTop: space(3) }}>
                    {POSTPONE_DAYS.map((d) => chip(`+${latinDigits(String(d))} ${t('rev.day')}`, () => rescheduleReview(review.id, d).catch(() => {})))}
                    {chip(t('rev.delete'), () => dropReview(review.id).catch(() => {}))}
                  </View>
                </Card>
              ))}
            </View>
          )}
        </View>

        <View>
          <SectionHeader title={t('rev.upcoming')} />
          {upcoming.length === 0 ? (
            <Card>
              <T variant="small" color={colors.textMuted} align="center">
                {lang === 'ar' ? 'مفيش مراجعات مجدولة قدام.' : 'Nothing scheduled ahead.'}
              </T>
            </Card>
          ) : (
            <View style={{ gap: space(3) }}>
              {upcoming.map((review) => (
                <Card key={review.id}>
                  <T variant="body" weight="medium">
                    {rangeLabel(review.memorizationId)}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {latinDigits(review.scheduledAt.slice(0, 10))}
                  </T>
                  <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2), marginTop: space(3) }}>
                    {POSTPONE_DAYS.map((d) => chip(`+${latinDigits(String(d))}`, () => rescheduleReview(review.id, d).catch(() => {})))}
                    {chip(t('rev.delete'), () => dropReview(review.id).catch(() => {}))}
                  </View>
                </Card>
              ))}
            </View>
          )}
        </View>

        <View>
          <SectionHeader title={t('rev.unplanned')} />
          {unplanned.length === 0 ? (
            <Card>
              <T variant="small" color={colors.textMuted} align="center">
                {lang === 'ar' ? 'كل المقاطع ليها مراجعة مجدولة.' : 'Every range has a scheduled revision.'}
              </T>
            </Card>
          ) : (
            <View style={{ gap: space(3) }}>
              {unplanned.map((range) => (
                <Card key={range.id}>
                  <T variant="body" weight="medium">
                    {rangeLabel(range.id)}
                  </T>
                  <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2), marginTop: space(3) }}>
                    {SCHEDULE_DAYS.map((d) =>
                      chip(
                        d === 0 ? t('rev.today') : `+${latinDigits(String(d))} ${t('rev.day')}`,
                        () => scheduleReview(range.id, d).catch(() => {}),
                        'primary',
                      ),
                    )}
                  </View>
                </Card>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: space(3), paddingVertical: space(1), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  qChip: { width: 34, alignItems: 'center', paddingVertical: space(1), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
});
