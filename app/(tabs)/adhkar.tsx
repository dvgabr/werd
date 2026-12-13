import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, Screen, SectionHeader } from '../../src/components/layout';
import { Meter } from '../../src/components/Bars';
import { radius, space } from '../../src/theme';
import type { DhikrGroup } from '../../src/data/content';
import { HISN_CHAPTERS, hisnGroupChapters } from '../../src/data/hisn';
import { adhkarChaptersProgress } from '../../src/lib/adhkar-cards';
import { lastPrayerKey } from '../../src/lib/prayer';

const GROUPS: { key: DhikrGroup; labelKey: string; icon: 'sun' | 'beads' | 'moon' | 'mosque'; noteKey?: string }[] = [
  { key: 'morning', labelKey: 'adhkar.morning', icon: 'sun' },
  { key: 'evening', labelKey: 'adhkar.evening', icon: 'moon' },
  { key: 'after', labelKey: 'adhkar.after', icon: 'beads' },
  { key: 'sleep', labelKey: 'adhkar.sleepWaking', icon: 'moon' },
  { key: 'home', labelKey: 'adhkar.home', icon: 'mosque' },
  { key: 'mosque', labelKey: 'adhkar.mosque', icon: 'mosque' },
  { key: 'general', labelKey: 'adhkar.general', icon: 'beads' },
];

export default function AdhkarScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const dhikr = useStore((s) => s.dhikr);
  const settings = useStore((s) => s.settings);
  // The post-prayer group counts the prayer that most recently began, the same
  // default the reader opens with.
  const afterPrayer = lastPrayerKey(settings);

  return (
    <Screen>
      <View style={styles.header}>
        <T variant="h1" weight="semibold">
          {t('adhkar.title')}
        </T>
        <T variant="small" color={colors.textFaint} style={{ marginTop: 2 }}>
          {t('adhkar.subtitle')}
        </T>
      </View>

      <View style={{ paddingHorizontal: space(4), gap: space(3) }}>
        <SectionHeader title={t('ux.adhkarGroups')} />
        {GROUPS.map((g) => {
          const chapters = hisnGroupChapters(g.key);
          const progress = adhkarChaptersProgress(chapters, dhikr, g.key === 'after' ? afterPrayer : undefined);
          const percent = progress.percent;
          return (
            <Pressable key={g.key} accessibilityRole="button" accessibilityLabel={t(g.labelKey)} onPress={() => router.push(`/adhkar/${g.key}`)}>
              <Card>
                <View style={[styles.cardRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
                    <Icon name={g.icon} size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1, gap: space(1.5) }}>
                    <View style={[styles.titleRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <T variant="title" weight="semibold" style={{ flex: 1 }}>
                        {t(g.labelKey)}
                      </T>
                      {percent === 100 ? (
                        <View style={[styles.doneChip, { backgroundColor: colors.primarySoft }]}>
                          <Icon name="check" size={12} color={colors.primary} strokeWidth={3} />
                          <T variant="tiny" color={colors.primary} weight="medium">
                            {t('common.done')}
                          </T>
                        </View>
                      ) : null}
                    </View>
                    <T variant="tiny" color={colors.textFaint}>
                      {`${progress.done} ${t('common.of')} ${progress.total} · ${percent}%`}
                    </T>
                    <Meter percent={percent} height={5} />
                  </View>
                  <Icon name="chevron" size={16} color={colors.textMuted} flip={rtl} />
                </View>
              </Card>
            </Pressable>
          );
        })}
        <SectionHeader title={t('ux.moreAdhkar')} />
        <Pressable onPress={() => router.push('/adhkar/log')}>
          <Card>
            <View style={[styles.cardRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="list" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('adhkar.log')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {t('adhkar.logSubtitle')}
                </T>
              </View>
              <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
            </View>
          </Card>
        </Pressable>
        <Pressable onPress={() => router.push('/tasbeeh')}>
          <Card>
            <View style={[styles.cardRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={[styles.icon, { backgroundColor: colors.primary }]}>
                <Icon name="beads" size={20} color={colors.onPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="title" weight="semibold">
                  {t('tasbeeh.title')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {t('tasbeeh.subtitle')}
                </T>
              </View>
              <Icon name="chevron" size={16} color={colors.textFaint} flip={rtl} />
            </View>
          </Card>
        </Pressable>
         <Pressable onPress={() => router.push('/adhkar/all')}>
          <Card>
            <View style={[styles.cardRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={[styles.icon, { backgroundColor: colors.primary }]}>
                <Icon name="book" size={20} color={colors.onPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="title" weight="semibold">
                  {t('adhkar.allCardTitle')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {t('adhkar.allCardSubtitle').replace('{count}', String(HISN_CHAPTERS.length))}
                </T>
              </View>
              <Icon name="chevron" size={16} color={colors.textFaint} flip={rtl} />
            </View>
          </Card>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space(5), paddingBottom: space(4) },
  cardRow: { alignItems: 'center', gap: space(4) },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  titleRow: { alignItems: 'center', gap: space(2) },
  doneChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space(2), paddingVertical: 3, borderRadius: radius.pill },
});
