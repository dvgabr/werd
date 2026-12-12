import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import * as Location from 'expo-location';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Segmented, Stepper } from '../../src/components/controls';
import { radius, space } from '../../src/theme';
import { METHODS } from '../../src/lib/prayer';
import cities from '../../src/data/cities.json';

type City = { name: string; label: string; lat: number; lon: number };

export default function LocationSettings() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const [query, setQuery] = useState('');
  const [gps, setGps] = useState<'idle' | 'loading' | 'denied'>('idle');

  const list = useMemo(() => {
    const q = query.trim();
    const all = cities as City[];
    return q ? all.filter((c) => c.name.includes(q) || c.label.includes(q)) : all;
  }, [query]);

  const useGps = async () => {
    setGps('loading');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setGps('denied');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      let city = settings.city;
      let country = settings.country;
      try {
        const places = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        if (places[0]?.city) city = places[0].city;
        if (places[0]?.country) country = places[0].country;
      } catch {}
      await updateSettings({ lat: pos.coords.latitude, lon: pos.coords.longitude, city, country, useGps: true });
      setGps('idle');
    } catch {
      setGps('denied');
    }
  };

  return (
    <Screen>
      <PageHeader title={t('profile.location')} subtitle={`${settings.city} · ${settings.lat.toFixed(2)}, ${settings.lon.toFixed(2)}`} />
      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        <Card padded={false}>
          <Pressable onPress={useGps} style={[styles.gpsRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
              <Icon name="location" size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="body" weight="medium">
                {t('onb.useGps')}
              </T>
              <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                {gps === 'loading' ? t('common.loading') : gps === 'denied' ? t('onb.gpsDenied') : settings.useGps ? t('common.done') : t('common.optional')}
              </T>
            </View>
            <Icon name="chevron" size={16} color={colors.textFaint} flip={rtl} />
          </Pressable>
        </Card>

        <View>
          <SectionHeader title={t('profile.city')} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={lang === 'ar' ? 'ابحث عن مدينة' : 'Search a city'}
            placeholderTextColor={colors.textFaint}
            style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
          />
          <Card padded={false} style={{ marginTop: space(3) }}>
            {list.slice(0, 40).map((c, i) => {
              const on = c.name === settings.city && Math.abs(c.lat - settings.lat) < 0.001;
              return (
                <Pressable
                  key={c.name}
                  onPress={() => updateSettings({ city: c.name, lat: c.lat, lon: c.lon, useGps: false })}
                  style={[
                    styles.cityRow,
                    { flexDirection: rtl ? 'row-reverse' : 'row' },
                    i < Math.min(list.length, 40) - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                  ]}
                >
                  <T variant="body" color={on ? colors.primary : colors.text} weight={on ? 'semibold' : 'regular'} style={{ flex: 1 }}>
                    {c.name}
                  </T>
                  {on ? <Icon name="check" size={17} color={colors.primary} /> : null}
                </Pressable>
              );
            })}
          </Card>
        </View>

        <View>
          <SectionHeader title={t('profile.method')} />
          <Card padded={false}>
            {METHODS.map((m, i) => {
              const on = settings.method === m.key;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => updateSettings({ method: m.key })}
                  style={[
                    styles.cityRow,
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
          </Card>
        </View>

        <View>
          <SectionHeader title={t('profile.madhab')} />
          <Card>
            <Segmented
              options={[
                { key: 'shafi', label: t('onb.madhabShafi') },
                { key: 'hanafi', label: t('onb.madhabHanafi') },
              ]}
              value={settings.madhab}
              onChange={(v) => updateSettings({ madhab: v })}
            />
          </Card>
        </View>

        <View>
          <SectionHeader title={t('profile.hijriOffset')} />
          <Card>
            <View style={[styles.offsetRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <T variant="body" style={{ flex: 1 }}>
                {t('profile.hijriOffset')}
              </T>
              <Stepper value={settings.hijriOffset} min={-2} max={2} onChange={(v) => updateSettings({ hijriOffset: v })} />
            </View>
          </Card>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gpsRow: { alignItems: 'center', gap: space(3), padding: space(4) },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, height: 46, paddingHorizontal: space(4), fontFamily: 'PlexRegular', fontSize: 15 },
  cityRow: { alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3.5), gap: space(2) },
  offsetRow: { alignItems: 'center', gap: space(3) },
});
