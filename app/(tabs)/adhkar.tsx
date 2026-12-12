import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, Screen } from '../../src/components/layout';
import { Meter } from '../../src/components/Bars';
import { ProgressRing } from '../../src/components/ProgressRing';
import { radius, space } from '../../src/theme';
import { adhkarByGroup, type DhikrGroup } from '../../src/data/content';
import { num, percentLabel } from '../../src/lib/format';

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
  const { t, rtl, lang } = useI18n();
  const dhikr = useStore((s) => s.dhikr);
  const activities = useStore((s) => s.activities);
  const records = useStore((s) => s.records);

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
        {GROUPS.filter((g) => adhkarByGroup(g.key).length > 0).map((g) => {
          const list = adhkarByGroup(g.key);
          const done = list.filter((d) => (dhikr[d.id]?.count ?? 0) >= d.count).length;
          const percent = list.length ? Math.round((done / list.length) * 100) : 0;
          const activityKey = g.key === 'after' ? 'adhkar_after' : g.key === 'morning' ? 'adhkar_morning' : null;
          const activity = activityKey ? activities.find((a) => a.key === activityKey) : undefined;
          const activityDone = activity ? records[activity.id]?.completed : false;
          return (
            <Pressable key={g.key} onPress={() => router.push(`/adhkar/${g.key}`)}>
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
                      {activityDone ? (
                        <View style={[styles.doneChip, { backgroundColor: colors.primarySoft }]}>
                          <Icon name="check" size={12} color={colors.primary} strokeWidth={3} />
                          <T variant="tiny" color={colors.primary} weight="medium">
                            {t('common.done')}
                          </T>
                        </View>
                      ) : null}
                    </View>
                    <T variant="tiny" color={colors.textFaint}>
                      {`${done} ${t('common.of')} ${list.length} · ${percent}%`}
                    </T>
                    <Meter percent={percent} height={5} />
                  </View>
                  <ProgressRing percent={percent} size={54} stroke={5}>
                    <T variant="tiny" weight="medium" color={colors.primary}>
                      {`${percent}%`}
                    </T>
                  </ProgressRing>
                </View>
              </Card>
            </Pressable>
          );
        })}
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
