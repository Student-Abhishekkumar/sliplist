import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { ContentContainer } from './Screen';
import { ScreenHeader } from './ScreenHeader';

/** Pixels scrolled down before the header starts hiding. */
const HIDE_AFTER_DOWN = 28;
/** Any upward scroll at least this large brings the header back. */
const SHOW_AFTER_UP = 5;
/** Scroll offset treated as "at the top" (header always stays visible). */
const TOP_SNAP = 8;
/** Minimum offset before hiding is allowed, so short lists never hide it. */
const HIDE_MIN_OFFSET = 32;
/**
 * Ignore upward scroll right after hiding: collapsing the header grows the
 * list viewport, which can clamp the offset upward at the bottom of a list and
 * would otherwise immediately reveal the header again (flicker loop).
 */
const HIDE_GUARD_MS = 300;

export interface CollapsibleHeaderControl {
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  height: number;
  progress: SharedValue<number>;
  onHeaderLayout: (event: LayoutChangeEvent) => void;
}

/**
 * Hide-on-scroll-down / reveal-on-scroll-up state for a screen's top navbar.
 * Pair with `<CollapsibleHeader />` and wire `onScroll` + `scrollEventThrottle={16}`
 * on the screen's FlatList or ScrollView.
 *
 * The slide/collapse runs on the UI thread via Reanimated so scrolling down
 * never waits on JS-thread layout updates.
 */
export function useCollapsibleHeader(): CollapsibleHeaderControl {
  const progress = useSharedValue(1);
  const hiddenRef = useRef(false);
  const lastOffsetRef = useRef(0);
  const downAccumRef = useRef(0);
  const hideGuardUntilRef = useRef(0);
  const heightRef = useRef(0);
  const [height, setHeight] = useState(0);

  const setHidden = useCallback(
    (hide: boolean) => {
      if (hiddenRef.current === hide) return;
      hiddenRef.current = hide;
      if (hide) hideGuardUntilRef.current = Date.now() + HIDE_GUARD_MS;
      progress.value = withTiming(hide ? 0 : 1, {
        duration: hide ? 170 : 200,
        easing: hide ? Easing.out(Easing.quad) : Easing.out(Easing.cubic),
      });
    },
    [progress],
  );

  // Never leave a screen focused with its navbar stuck out of view (e.g. after
  // switching tabs while the list is scrolled).
  useFocusEffect(
    useCallback(() => {
      downAccumRef.current = 0;
      hiddenRef.current = false;
      progress.value = 1;
      return undefined;
    }, [progress]),
  );

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = Math.max(0, event.nativeEvent.contentOffset.y);
      const delta = y - lastOffsetRef.current;
      lastOffsetRef.current = y;

      if (y <= TOP_SNAP) {
        downAccumRef.current = 0;
        setHidden(false);
        return;
      }

      if (hiddenRef.current) {
        if (delta < -SHOW_AFTER_UP && Date.now() >= hideGuardUntilRef.current) {
          downAccumRef.current = 0;
          setHidden(false);
        }
        return;
      }

      if (delta > 0) {
        downAccumRef.current += delta;
        if (y > HIDE_MIN_OFFSET && downAccumRef.current >= HIDE_AFTER_DOWN) {
          downAccumRef.current = 0;
          setHidden(true);
        }
      } else if (delta < -SHOW_AFTER_UP) {
        downAccumRef.current = 0;
      }
    },
    [setHidden],
  );

  const onHeaderLayout = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    if (next > 0 && Math.abs(next - heightRef.current) > 0.5) {
      heightRef.current = next;
      setHeight(next);
    }
  }, []);

  return { onScroll, height, progress, onHeaderLayout };
}

interface CollapsibleHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  control: CollapsibleHeaderControl;
}

/**
 * ScreenHeader wrapped in a collapsing clip. Scrolling a screen's list down
 * slides the navbar up and collapses its height; scrolling up brings it back.
 */
export function CollapsibleHeader({
  title,
  subtitle,
  onBack,
  right,
  control,
}: CollapsibleHeaderProps) {
  const { height, progress, onHeaderLayout } = control;
  const [hidden, setHidden] = useState(false);

  // Flip touch/a11y blocking on the header only (never the list) once the
  // collapse has finished or the reveal has started.
  useAnimatedReaction(
    () => progress.value < 0.02,
    (isHidden, previous) => {
      if (isHidden !== previous) {
        runOnJS(setHidden)(isHidden);
      }
    },
  );

  const clipStyle = useAnimatedStyle(() => {
    if (height <= 0) return {};
    return { height: progress.value * height };
  });

  const innerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: height > 0 ? -(1 - progress.value) * height : 0 }],
  }));

  return (
    <ContentContainer>
      <Animated.View
        pointerEvents={hidden ? 'none' : 'auto'}
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        style={[styles.clip, clipStyle]}
      >
        <Animated.View onLayout={onHeaderLayout} style={innerStyle}>
          <ScreenHeader title={title} subtitle={subtitle} onBack={onBack} right={right} />
        </Animated.View>
      </Animated.View>
    </ContentContainer>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
});
