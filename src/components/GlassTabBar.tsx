import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { colors, spacing, sunsetGradient } from '../theme';
import { GlassSurface } from './GlassSurface';

const TAB_COUNT = 3;
const PILL_PADDING = 6;
const BAR_HEIGHT = 64;

/**
 * Floating liquid-glass tab bar with three stops: Slips, History, Settings.
 * Tap a tab to switch. History lives inside the Trips stack, so its stop
 * navigates to that nested screen instead of being a fourth navigator route.
 * The bar hides itself on nested trip screens (detail, forms, shopping…)
 * and only shows on the section roots (Slips, History, Settings).
 */
export function GlassTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);

  const itemWidth = Math.max(0, (barWidth - PILL_PADDING * 2) / TAB_COUNT);

  const focusedRoute = state.routes[state.index]!;
  const nestedName =
    focusedRoute.name === 'TripsTab'
      ? (getFocusedRouteNameFromRoute(focusedRoute) ?? 'TripList')
      : null;

  const selectedIndex =
    focusedRoute.name === 'SettingsTab' ? 2 : nestedName === 'History' ? 1 : 0;

  const isHidden =
    focusedRoute.name === 'TripsTab' && nestedName !== 'TripList' && nestedName !== 'History';

  const selectTab = (index: number) => {
    if (index === 2) {
      const event = navigation.emit({
        type: 'tabPress',
        target: focusedRoute.key,
        canPreventDefault: true,
      });
      if (focusedRoute.name !== 'SettingsTab' && !event.defaultPrevented) {
        navigation.navigate('SettingsTab');
      }
      return;
    }
    if (index === 1) {
      navigation.navigate('TripsTab', { screen: 'History' });
    } else {
      navigation.navigate('TripsTab', { screen: 'TripList' });
    }
  };

  if (isHidden) return null;

  const items = [
    {
      label: t('tabs.trips'),
      focusedIcon: 'receipt' as const,
      icon: 'receipt-outline' as const,
    },
    {
      label: t('trips.history'),
      focusedIcon: 'time' as const,
      icon: 'time-outline' as const,
    },
    {
      label: t('tabs.settings'),
      focusedIcon: 'settings' as const,
      icon: 'settings-outline' as const,
    },
  ];

  return (
    <View
      testID="glass-tab-bar"
      style={[
        styles.wrap,
        { paddingBottom: Math.max(insets.bottom, spacing.sm) },
      ]}
    >
      <GlassSurface
        intensity={62}
        tintGradient={['rgba(255, 253, 248, 0.62)', 'rgba(255, 253, 248, 0.42)']}
        style={styles.pill}
      >
        <View style={styles.bar} onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}>
          {itemWidth > 0 ? (
            <View
              pointerEvents="none"
              style={[
                styles.highlight,
                { width: itemWidth, left: PILL_PADDING + selectedIndex * itemWidth },
              ]}
            >
              <LinearGradient
                colors={[...sunsetGradient]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
            </View>
          ) : null}
          {items.map((item, index) => {
            const active = index === selectedIndex;
            return (
              <Pressable
                key={item.label}
                onPress={() => selectTab(index)}
                accessibilityRole="tab"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                style={styles.tab}
              >
                <Ionicons
                  name={active ? item.focusedIcon : item.icon}
                  size={20}
                  color={active ? colors.onAccent : colors.textMuted}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.tabLabel, active && styles.tabLabelActive]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    backgroundColor: 'transparent',
  },
  pill: {
    borderRadius: 999,
    // Preview glass shadow (soft rose, 0 12px 28px) — overrides the shared
    // GlassSurface shadow so the floating pill matches the approved look 1:1.
    shadowColor: '#BE3C3C',
    shadowOpacity: 0.22,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  bar: {
    height: BAR_HEIGHT,
    flexDirection: 'row',
    padding: PILL_PADDING,
    position: 'relative',
  },
  highlight: {
    position: 'absolute',
    top: PILL_PADDING,
    bottom: PILL_PADDING,
    borderRadius: 999,
    overflow: 'hidden',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: 999,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
  },
  tabLabelActive: {
    color: colors.onAccent,
  },
});
