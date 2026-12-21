import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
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
  visible: Animated.Value;
  onHeaderLayout: (event: LayoutChangeEvent) => void;
}

/**
 * Hide-on-scroll-down / reveal-on-scroll-up state for a screen's top navbar.
 * Pair with `<CollapsibleHeader />` and wire `onScroll` + `scrollEventThrottle={16}`
 * on the screen's FlatList or ScrollView.
 */
export function useCollapsibleHeader(): CollapsibleHeaderControl {
  const visible = useRef(new Animated.Value(1)).current;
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
      Animated.timing(visible, {
        toValue: hide ? 0 : 1,
        duration: hide ? 160 : 190,
        easing: hide ? Easing.out(Easing.quad) : Easing.out(Easing.cubic),
        useNativeDriver: false,
        // Don't hold an InteractionManager handle: that makes FlatList delay
        // row work and adds visible jank while the header slides.
        isInteraction: false,
      }).start();
    },
    [visible],
  );

  // Never leave a screen focused with its navbar stuck out of view (e.g. after
  // switching tabs while the list is scrolled).
  useFocusEffect(
    useCallback(() => {
      downAccumRef.current = 0;
      setHidden(false);
      return undefined;
    }, [setHidden]),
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

  return { onScroll, height, visible, onHeaderLayout };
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
  const { height, visible, onHeaderLayout } = control;
  const [hidden, setHidden] = useState(false);
  const hiddenRef = useRef(false);

  // Track the animation on the header only (not the whole screen) so hiding
  // and showing never re-renders the list. Touch/a11y blocking flips once the
  // header has finished collapsing or starts revealing.
  useEffect(() => {
    const id = visible.addListener(({ value }) => {
      const next = value < 0.02;
      if (next !== hiddenRef.current) {
        hiddenRef.current = next;
        setHidden(next);
      }
    });
    return () => visible.removeListener(id);
  }, [visible]);

  const measured = height > 0;
  return (
    <ContentContainer>
      <Animated.View
        pointerEvents={hidden ? 'none' : 'auto'}
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        style={[
          styles.clip,
          measured && {
            height: visible.interpolate({
              inputRange: [0, 1],
              outputRange: [0, height],
            }),
          },
        ]}
      >
        <Animated.View
          onLayout={onHeaderLayout}
          style={
            measured
              ? {
                  transform: [
                    {
                      translateY: visible.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-height, 0],
                      }),
                    },
                  ],
                }
              : undefined
          }
        >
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
