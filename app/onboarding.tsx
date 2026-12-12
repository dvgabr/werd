import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../src/store';
import { useTheme } from '../src/theme/useTheme';
import { useI18n } from '../src/i18n';
import { T } from '../src/components/Text';
import { Icon } from '../src/components/Icon';
import { Button, Segmented } from '../src/components/controls';
import { radius, space } from '../src/theme';
import { METHODS } from '../src/lib/prayer';
import cities from '../src/data/cities.json';

type City = { name: string; label: string; lat: number; lon: number };

export default function Onboarding() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);

  const [step, setStep] = useState(0);
  const [query, setQuery] = useState('');
  const [gpsState, setGpsState] = useState<'idle' | 'loading' | 'denied'>('idle');

  const cityList = useMemo(() => {
    const list = cities as City[];
    const q = query.trim();
    if (!q) return list;
    return list.filter((c) => c.name.includes(q) || c.label.includes(q));
  }, [query]);

  const askLocation = async () => {
    setGpsState('loading');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setGpsState('denied');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      let city = settings.city;
      let country = settings.country;
      try {
        const places = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        if (places[0]?.city) city = places[0].city;
        if (places[0]?.country) country = places[0].country;
      } catch {
        /* reverse geocoding is best effort */
      }
      await updateSettings({ lat: pos.coords.latitude, lon: pos.coords.longitude, city, country, useGps: true });
      setGpsState('idle');
    } catch {
      setGpsState('denied');
    }
  };

  const finish = async () => {
    await updateSettings({ onboarded: true });
    router.replace('/(tabs)');
  };

  const next = () => (step < 3 ? setStep(step + 1) : finish());
  const back = () => (step > 0 ? setStep(step - 1) : undefined);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top + space(4), paddingBottom: insets.bottom + space(4) }]}>
      <View style={styles.dots}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.dot,
              { backgroundColor: i <= step ? colors.primary : colors.border },
              i === step && { width: 22 },
            ]}
          />
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {step === 0 ? (
          <Animated.View entering={FadeIn} style={styles.center}>
            <View style={[styles.mark, { backgroundColor: colors.primarySoft }]}>
              <Icon name="mosque" size={40} color={colors.primary} />
            </View>
            <T variant="display" style={{ marginTop: space(6) }}>
              {t('onb.welcomeTitle')}
            </T>
            <T variant="body" color={colors.textMuted} align="center" style={{ marginTop: space(3), maxWidth: 320 }}>
              {t('onb.welcomeBody')}
            </T>
          </Animated.View>
        ) : null}

        {step === 1 ? (
          <Animated.View entering={FadeIn}>
            <T variant="h1" weight="semibold">
              {t('onb.language')}
            </T>
            <View style={styles.langRow}>
              {(['ar', 'en'] as const).map((l) => {
                const on = settings.lang === l;
                return (
                  <Pressable
                    key={l}
                    onPress={() => updateSettings({ lang: l })}
                    style={[
                      styles.langCard,
                      { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : colors.surface },
                    ]}
                  >
                    <T variant="title" weight="semibold" color={on ? colors.primary : colors.text}>
                      {l === 'ar' ? 'العربية' : 'English'}
                    </T>
                    <T variant="tiny" color={colors.textMuted} style={{ marginTop: 2 }}>
                      {l === 'ar' ? 'من اليمين إلى اليسار' : 'Left to right'}
                    </T>
                  </Pressable>
                );
              })}
            </View>
            <T variant="h1" weight="semibold" style={{ marginTop: space(8) }}>
              {t('onb.appearance')}
            </T>
            <View style={{ marginTop: space(3) }}>
              <Segmented
                options={[
                  { key: 'light', label: t('onb.themeLight') },
                  { key: 'dark', label: t('onb.themeDark') },
                  { key: 'system', label: t('onb.themeSystem') },
                ]}
                value={settings.theme}
                onChange={(v) => updateSettings({ theme: v })}
              />
            </View>
          </Animated.View>
        ) : null}

        {step === 2 ? (
          <Animated.View entering={FadeIn}>
            <T variant="h1" weight="semibold">
              {t('onb.locationTitle')}
            </T>
            <T variant="small" color={colors.textMuted} style={{ marginTop: space(2) }}>
              {t('onb.locationBody')}
            </T>
            <Pressable
              onPress={askLocation}
              style={[styles.gps, { borderColor: colors.border, backgroundColor: colors.surface }]}
            >
              <View style={[styles.gpsIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="location" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('onb.useGps')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {gpsState === 'loading'
                    ? t('common.loading')
                    : gpsState === 'denied'
                      ? t('onb.gpsDenied')
                      : `${settings.city}`}
                </T>
              </View>
            </Pressable>

            <T variant="small" color={colors.textMuted} style={{ marginTop: space(6), marginBottom: space(2) }}>
              {t('onb.orChoose')}
            </T>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={settings.lang === 'ar' ? 'ابحث عن مدينة' : 'Search a city'}
              placeholderTextColor={colors.textFaint}
              style={[
                styles.input,
                { borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, textAlign: rtl ? 'right' : 'left' },
              ]}
            />
            <View style={[styles.cityList, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              {cityList.map((c, i) => {
                const on = c.name === settings.city && Math.abs(c.lat - settings.lat) < 0.001;
                return (
                  <Pressable
                    key={c.name}
                    onPress={() => updateSettings({ city: c.name, lat: c.lat, lon: c.lon, useGps: false })}
                    style={[
                      styles.cityRow,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      i < cityList.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                    ]}
                  >
                    <T variant="body" color={on ? colors.primary : colors.text} weight={on ? 'semibold' : 'regular'} style={{ flex: 1 }}>
                      {c.name}
                    </T>
                    {on ? <Icon name="check" size={17} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        ) : null}

        {step === 3 ? (
          <Animated.View entering={FadeIn}>
            <T variant="h1" weight="semibold">
              {t('onb.prayerTitle')}
            </T>
            <T variant="small" color={colors.textMuted} style={{ marginTop: space(2) }}>
              {t('onb.prayerBody')}
            </T>
            <View style={[styles.methodList, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              {METHODS.map((m, i) => {
                const on = settings.method === m.key;
                return (
                  <Pressable
                    key={m.key}
                    onPress={() => updateSettings({ method: m.key })}
                    style={[
                      styles.methodRow,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      i < METHODS.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                    ]}
                  >
                    <T variant="small" color={on ? colors.primary : colors.text} weight={on ? 'semibold' : 'regular'} style={{ flex: 1 }}>
                      {t(m.labelKey)}
                    </T>
                    {on ? <Icon name="check" size={17} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>

            <T variant="small" color={colors.textMuted} style={{ marginTop: space(6), marginBottom: space(2) }}>
              {t('onb.madhab')}
            </T>
            <Segmented
              options={[
                { key: 'shafi', label: t('onb.madhabShafi') },
                { key: 'hanafi', label: t('onb.madhabHanafi') },
              ]}
              value={settings.madhab}
              onChange={(v) => updateSettings({ madhab: v })}
            />
          </Animated.View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {step > 0 ? (
          <Button label={t('common.back')} variant="ghost" onPress={back} style={{ flex: 1 }} />
        ) : null}
        <Button label={step === 3 ? t('onb.ready') : t('common.next')} onPress={next} style={{ flex: 1.4 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: space(5) },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center', paddingVertical: space(2) },
  dot: { width: 8, height: 8, borderRadius: 4 },
  body: { paddingTop: space(6), paddingBottom: space(6) },
  center: { alignItems: 'center', justifyContent: 'center', paddingTop: space(28) },
  mark: { width: 84, height: 84, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  langRow: { flexDirection: 'row', gap: space(3), marginTop: space(3) },
  langCard: { flex: 1, padding: space(4), borderRadius: radius.md, borderWidth: 1 },
  gps: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(4), borderRadius: radius.md, borderWidth: 1, marginTop: space(4) },
  gpsIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space(4), height: 46, fontFamily: 'PlexRegular', fontSize: 15 },
  cityList: { marginTop: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  cityRow: { alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3.5), gap: space(2) },
  methodList: { marginTop: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  methodRow: { alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3.5), gap: space(2) },
  footer: { flexDirection: 'row', gap: space(3), paddingTop: space(3) },
});
