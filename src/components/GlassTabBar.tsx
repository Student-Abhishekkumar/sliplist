import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { colors, spacing, sunsetGradient } from '../theme';
import { GlassSurface } from './GlassSurface';

const TAB_COUNT = 3;
const PILL_PADDING = 6;
const BAR_HEIGHT = 64;

/**
 * Floating liquid-glass tab bar with three stops: Slips, History, Settings.
 * Both input modes work side by side:
 * - Tap a tab to switch (ordinary Pressables).
 * - Drag sideways along the bar: the gradient highlight follows the finger
 *   1:1 (Reanimated worklet), haptic ticks fire at each boundary, and the
 *   nearest section is selected on release with a spring settle.
 * History lives inside the Trips stack, so its stop navigates to that nested
 * screen instead of being a fourth navigator route. The bar hides itself on
 * nested trip screens (detail, forms, shopping…) exactly like the previous
 * tab bar did — it only shows on the section roots (Slips, History, Settings).
 */
export function GlassTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);

  const itemWidth = Math.max(0, (barWidth - PILL_PADDING * 2) / TAB_COUNT);
  const highlightX = useSharedValue(0);
  const dragStartX = useSharedValue(0);
  const lastTickIndex = useRef(0);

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
    setScrubIndex(null);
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

  const tickHaptic = (index: number) => {
    if (index === lastTickIndex.current) return;
    lastTickIndex.current = index;
    Haptics.selectionAsync().catch(() => undefined);
  };

  useEffect(() => {
    if (scrubIndex !== null || itemWidth <= 0) return;
    highlightX.value = withSpring(selectedIndex * itemWidth, { damping: 20, stiffness: 320 });
  }, [selectedIndex, itemWidth, scrubIndex, highlightX]);

  const panGesture = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .onStart(() => {
      dragStartX.value = highlightX.value;
    })
    .onUpdate((event) => {
      if (itemWidth <= 0) return;
      const maxX = itemWidth * (TAB_COUNT - 1);
      const next = Math.min(maxX, Math.max(0, dragStartX.value + event.translationX));
      highlightX.value = next;
      const nearest = Math.round(next / itemWidth);
      runOnJS(tickHaptic)(nearest);
      runOnJS(setScrubIndex)(nearest);
    })
    .onEnd(() => {
      if (itemWidth <= 0) return;
      const target = Math.min(TAB_COUNT - 1, Math.max(0, Math.round(highlightX.value / itemWidth)));
      highlightX.value = withSpring(target * itemWidth, { damping: 20, stiffness: 320 });
      runOnJS(selectTab)(target);
    })
    .onFinalize(() => {
      runOnJS(setScrubIndex)(null);
    });

  const highlightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: highlightX.value }],
  }));

  if (isHidden) return null;

  const activeIndex = scrubIndex ?? selectedIndex;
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
      <View pointerEvents="none" style={styles.stripBlobLeft} />
      <View pointerEvents="none" style={styles.stripBlobRight} />
      <GestureDetector gesture={panGesture}>
        <GlassSurface
          intensity={62}
          tintColor="rgba(255, 253, 248, 0.42)"
          style={styles.pill}
        >
          <View style={styles.bar} onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}>
            {itemWidth > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[styles.highlight, { width: itemWidth }, highlightStyle]}
              >
                <LinearGradient
                  colors={[...sunsetGradient]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
            ) : null}
            {items.map((item, index) => {
              const active = index === activeIndex;
              return (
                <Pressable
                  key={item.label}
                  onPress={() => selectTab(index)}
                  accessibilityRole="tab"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: index === selectedIndex }}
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
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    backgroundColor: 'transparent',
  },
  stripBlobLeft: {
    position: 'absolute',
    left: -40,
    bottom: -70,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255, 176, 58, 0.45)',
  },
  stripBlobRight: {
    position: 'absolute',
    right: -50,
    bottom: -80,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(244, 63, 94, 0.38)',
  },
  pill: {
    borderRadius: 999,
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
    left: PILL_PADDING,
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
