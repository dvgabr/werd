import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { tafsirProvider } from '../../src/content';
const tafsir = tafsirProvider.all();
import { latinDigits } from '../../src/lib/format';

export default function TafsirScreen() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const activities = useStore((s) => s.activities);
  const records = useStore((s) => s.records);
  const toggleActivity = useStore((s) => s.toggleActivity);

  const router = useRouter();
  const tafsirReads = useStore((s) => s.tafsirReads);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const today = new Date().toISOString().slice(0, 10);
  const weekFrom = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const readToday = tafsirReads.filter((r) => r.readAt.slice(0, 10) === today).length;
  const readWeek = tafsirReads.filter((r) => r.readAt.slice(0, 10) >= weekFrom).length;
  const target = settings.tafsirDailyTarget ?? 1;

  const activity = activities.find((a) => a.key === 'tafsir');
  const done = activity ? Boolean(records[activity.id]?.completed) : false;

  return (
    <Screen>
      <PageHeader title={t('tafsir.title')} subtitle={t('tafsir.subtitle')} />
      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        <Card tone={done ? 'primarySoft' : 'surface'} style={done ? { borderColor: 'transparent' } : undefined}>
          <View style={[styles.doneRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={{ flex: 1 }}>
              <T variant="body" weight="semibold" color={done ? colors.primary : colors.text}>
                {done ? t('tafsir.doneToday') : t('tafsir.todayTarget')}
              </T>
              <T variant="tiny" color={done ? colors.primary : colors.textFaint} style={{ marginTop: 2 }}>
                {t('tafsir.one')}
              </T>
            </View>
            {activity ? (
              <Pressable
                onPress={() => toggleActivity(activity.id)}
                style={[styles.markBtn, { borderColor: done ? colors.primary : colors.border, backgroundColor: done ? colors.primary : 'transparent' }]}
              >
                <Icon name={done ? 'check' : 'plus'} size={14} color={done ? colors.onPrimary : colors.primary} />
                <T variant="small" weight="medium" color={done ? colors.onPrimary : colors.primary}>
                  {done ? t('common.done') : t('tafsir.markRead')}
                </T>
              </Pressable>
            ) : null}
          </View>
        </Card>

        <Card>
          <View style={{ gap: space(3) }}>
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center' }}>
              <T variant="body" weight="medium" style={{ flex: 1 }}>
                {t('tafsir.progress')}
              </T>
              <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2) }}>
                {[1, 2, 3].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => updateSettings({ tafsirDailyTarget: n }).catch(() => {})}
                    style={[styles.targetChip, { borderColor: target === n ? colors.primary : colors.border, backgroundColor: target === n ? colors.primarySoft : colors.surface }]}
                  >
                    <T variant="tiny" color={target === n ? colors.primary : colors.text}>{latinDigits(String(n))}</T>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: space(3) }}>
              <T variant="tiny" color={colors.textMuted}>{`${t('hadith.readToday')}: ${latinDigits(String(readToday))} / ${latinDigits(String(target))}`}</T>
              <T variant="tiny" color={colors.textMuted}>{`${t('hadith.readWeek')}: ${latinDigits(String(readWeek))}`}</T>
              <T variant="tiny" color={colors.textMuted}>{`${t('hadith.totalRead')}: ${latinDigits(String(tafsirReads.length))} / ${latinDigits(String(tafsir.length))}`}</T>
            </View>
          </View>
        </Card>

        <View>
          <SectionHeader title={t('tafsir.entries')} />
          <View style={{ gap: space(3) }}>
            {tafsir.map((item) => (
              <Card key={item.id}>
                <View style={[styles.sourceRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.sourceChip, { backgroundColor: colors.primarySoft }]}>
                    <T variant="tiny" color={colors.primary}>
                      {`${item.surah} · ${item.numberInSurah}`}
                    </T>
                  </View>
                </View>
                <T variant="quran" style={{ marginTop: space(3) }}>
                  {`${item.ayah} ﴿${item.numberInSurah}﴾`}
                </T>
                <Pressable onPress={() => router.push(`/tafsir/${item.id}`)}>
                  <T variant="body" color={colors.textMuted} style={{ marginTop: space(3), lineHeight: 28 }} numberOfLines={4}>
                    {item.text}
                  </T>
                  <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(1), marginTop: space(2) }}>
                    <T variant="tiny" color={colors.primary}>{t('tafsir.open')}</T>
                    <Icon name="chevron" size={13} color={colors.primary} flip={rtl} />
                  </View>
                </Pressable>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
                  {`${latinDigits(item.source ?? tafsirProvider.source.nameAr)} · ${tafsirProvider.source.version}`}
                </T>
              </Card>
            ))}
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  targetChip: { width: 34, alignItems: 'center', paddingVertical: space(1), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  doneRow: { alignItems: 'center', gap: space(3) },
  markBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  sourceRow: { alignItems: 'center' },
  sourceChip: { paddingHorizontal: space(2.5), paddingVertical: 4, borderRadius: radius.sm },
});
