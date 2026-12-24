import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { colors, spacing, sunsetGradient } from '../theme';
import { GlassSurface } from './GlassSurface';

const TAB_COUNT = 3;
const PILL_PADDING = 6;
const BAR_HEIGHT = 64;

interface GlassTabBarProps {
  /** Committed section index (drives icon tint when not scrubbing). */
  page: number;
  /** Continuous pager position (0..2); the highlight follows it 1:1. */
  pageProgress: SharedValue<number>;
  /** Measured tab width, written by this bar on layout, read by the drag. */
  itemWidth: SharedValue<number>;
  /** Select a section (pager springs to it and commits the page). */
  onSelectPage: (index: number) => void;
  /** Tap/drag lifecycle hooks for the pager (visibility + haptics). */
  onDragStart?: () => void;
  onDragEnd?: () => void;
}

/**
 * Floating liquid-glass tab bar: Slips / History / Settings.
 * Both input modes work side by side:
 * - Tap a tab to spring the pager to that section.
 * - Drag sideways along the bar: the gradient highlight tracks the finger
 *   1:1 (Reanimated worklet, haptic ticks at each boundary) AND the section
 *   pager itself follows the same drag amount, so the sections slide as one
 *   connected surface instead of jumping like separate windows on release.
 */
export function GlassTabBar({
  page,
  pageProgress,
  itemWidth,
  onSelectPage,
  onDragStart,
  onDragEnd,
}: GlassTabBarProps) {
  const insets = useSafeAreaInsets();
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const dragStartProgress = useRef(0);
  const lastTickIndex = useRef(page);

  const tickHaptic = (index: number) => {
    if (index === lastTickIndex.current) return;
    lastTickIndex.current = index;
    Haptics.selectionAsync().catch(() => undefined);
  };

  const panGesture = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .onStart(() => {
      dragStartProgress.current = pageProgress.value;
      if (onDragStart) runOnJS(onDragStart)();
    })
    .onUpdate((event) => {
      const width = itemWidth.value;
      if (width <= 0) return;
      const next = Math.min(
        TAB_COUNT - 1,
        Math.max(0, dragStartProgress.current + event.translationX / width),
      );
      pageProgress.value = next;
      const nearest = Math.round(next);
      runOnJS(tickHaptic)(nearest);
      runOnJS(setScrubIndex)(nearest);
    })
    .onEnd(() => {
      const target = Math.min(
        TAB_COUNT - 1,
        Math.max(0, Math.round(pageProgress.value)),
      );
      runOnJS(onSelectPage)(target);
    })
    .onFinalize(() => {
      runOnJS(setScrubIndex)(null);
      if (onDragEnd) runOnJS(onDragEnd)();
    });

  const highlightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pageProgress.value * itemWidth.value }],
  }));

  const activeIndex = scrubIndex ?? page;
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
      style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}
    >
      <GestureDetector gesture={panGesture}>
        <GlassSurface intensity={62} tintColor="rgba(255, 253, 248, 0.42)" style={styles.pill}>
          <View
            style={styles.bar}
            onLayout={(event) => {
              itemWidth.value =
                (event.nativeEvent.layout.width - PILL_PADDING * 2) / TAB_COUNT;
            }}
          >
            <Animated.View pointerEvents="none" style={[styles.highlightWrap, highlightStyle]}>
              <LinearGradient
                colors={[...sunsetGradient]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.highlight}
              />
            </Animated.View>
            {items.map((item, index) => {
              const active = index === activeIndex;
              return (
                <Pressable
                  key={item.label}
                  onPress={() => onSelectPage(index)}
                  accessibilityRole="tab"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: index === page }}
                  style={styles.tab}
                >
                  <Ionicons
                    name={active ? item.focusedIcon : item.icon}
                    size={20}
                    color={active ? colors.onAccent : colors.textMuted}
                  />
                  <Text numberOfLines={1} style={[styles.tabLabel, active && styles.tabLabelActive]}>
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
    backgroundColor: colors.background,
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
  highlightWrap: {
    position: 'absolute',
    top: PILL_PADDING,
    bottom: PILL_PADDING,
    left: PILL_PADDING,
    width: '33.333%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  highlight: {
    flex: 1,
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
