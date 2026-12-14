import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { Icon, type IconName } from '../../src/components/Icon';
import { T } from '../../src/components/Text';
import { PlayerDock } from '../../src/components/PlayerDock';

const ICONS: Record<string, IconName> = {
  index: 'sun',
  worship: 'mosque',
  adhkar: 'beads',
  progress: 'chart',
  profile: 'user',
};

/**
 * The props expo-router 58 hands to a custom tab bar: `emitter` and
 * `navigateToTab`, not a `navigation` object. Reading `navigation.emit` here is
 * what used to throw "Cannot read properties of undefined (reading 'emit')" and
 * left every tab press doing nothing.
 *
 * `navigateToTab` takes the route *key* (`index-…`), not the route name. Passing
 * `route.name` makes expo-router warn and drop the press, so the bar looks dead.
 */
type TabBarProps = {
  state: { index: number; routes: { key: string; name: string; params?: object }[] };
  descriptors: Record<string, { options: { title?: string } }>;
  emitter: {
    emit: (event: { type: 'tabPress' | 'tabLongPress'; target: string; canPreventDefault?: boolean }) => { defaultPrevented?: boolean } | undefined;
  };
  navigateToTab: (routeKey: string) => void;
};

function TabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: insets.bottom + 8,
          flexDirection: rtl ? 'row-reverse' : 'row',
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key];
        const label = (options.title as string) ?? route.name;
        const onPress = () => {
          // The navigator's own emitter decides whether the press is allowed; the
          // tab is only opened when nothing prevented it. Focused tabs still get
          // the event (screens use it to scroll to top) but are not re-navigated.
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (focused || event?.defaultPrevented) return;
          navigateToTab(route.key);
        };
        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            style={styles.tab}
          >
            <Icon name={ICONS[route.name] ?? 'star'} size={22} color={focused ? colors.primary : colors.textFaint} />
            <T variant="tiny" weight={focused ? 'medium' : 'regular'} color={focused ? colors.primary : colors.textFaint} style={{ marginTop: 3 }}>
              {label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

// The tab bar's own height: its padding, the icon, the label under it. The
// player strip sits just above it, so it never covers the tabs.
const TAB_BAR_HEIGHT = 58;

export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
    <Tabs
      tabBar={(props) => <TabBar {...(props as unknown as TabBarProps)} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="index" options={{ title: t('nav.today') }} />
      <Tabs.Screen name="worship" options={{ title: t('nav.worship') }} />
      <Tabs.Screen name="adhkar" options={{ title: t('nav.adhkar') }} />
      <Tabs.Screen name="progress" options={{ title: t('nav.progress') }} />
      <Tabs.Screen name="profile" options={{ title: t('nav.profile') }} />
    </Tabs>
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', paddingBottom: TAB_BAR_HEIGHT + insets.bottom }]}>
      <PlayerDock variant="compact" />
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 2 },
});
