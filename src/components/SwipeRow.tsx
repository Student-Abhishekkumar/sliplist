import { Ionicons } from '@expo/vector-icons';
import { useMemo, useRef, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../theme';

interface SwipeRowProps {
  children: ReactNode;
  /** Fired when the row is swiped far enough to the right (e.g. mark done). */
  onSwipeRight?: () => void;
  /** Fired when the row is swiped far enough to the left (e.g. delete). */
  onSwipeLeft?: () => void;
  rightLabel?: string;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  leftLabel?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
}

/** Width of the coloured action strip revealed behind the card. */
const ACTION_WIDTH = 96;
/** Release distance that triggers the right action. */
const RIGHT_TRIGGER = 64;
/** Release distance that triggers the left action (delete is harder to fire). */
const LEFT_TRIGGER = -84;
/** Horizontal distance before a touch sequence counts as a swipe, not a tap/scroll. */
const CLAIM_DISTANCE = 14;

/**
 * Row that slides sideways to reveal actions: swipe right for the primary
 * action (done/complete), swipe left for delete. Built on the built-in
 * PanResponder (no extra native modules): a gesture only claims the row
 * once it is clearly horizontal, so vertical list scrolling and taps on
 * the controls inside the card keep working.
 */
export function SwipeRow({
  children,
  onSwipeRight,
  onSwipeLeft,
  rightLabel,
  rightIcon = 'checkmark',
  leftLabel,
  leftIcon = 'trash-outline',
  disabled = false,
}: SwipeRowProps) {
  const translateX = useRef(new Animated.Value(0)).current;
  const springBackRef = useRef<() => void>(() => undefined);

  // Keep the latest handlers in a ref so the (stable) PanResponder never
  // captures stale closures when the parent re-renders with new callbacks.
  const latestRef = useRef({ onSwipeRight, onSwipeLeft, disabled });
  latestRef.current = { onSwipeRight, onSwipeLeft, disabled };

  const springBack = () => {
    Animated.spring(translateX, {
      toValue: 0,
      damping: 22,
      stiffness: 320,
      useNativeDriver: true,
    }).start();
  };
  springBackRef.current = springBack;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) => {
          const { disabled: isDisabled } = latestRef.current;
          if (isDisabled) return false;
          const horizontal = Math.abs(gesture.dx);
          return horizontal > CLAIM_DISTANCE && horizontal > Math.abs(gesture.dy) * 1.5;
        },
        // Once a horizontal swipe owns the row, the parent FlatList must not
        // steal it as a vertical scroll.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          translateX.stopAnimation();
        },
        onPanResponderMove: (_, gesture) => {
          const { onSwipeRight: right, onSwipeLeft: left } = latestRef.current;
          let dx = gesture.dx;
          if (!right && dx > 0) dx = 0;
          if (!left && dx < 0) dx = 0;
          // Gentle resistance past the action strip so the card never flies
          // completely off-screen.
          if (dx > ACTION_WIDTH) dx = ACTION_WIDTH + (dx - ACTION_WIDTH) * 0.35;
          if (dx < -ACTION_WIDTH) dx = -ACTION_WIDTH + (dx + ACTION_WIDTH) * 0.35;
          translateX.setValue(dx);
        },
        onPanResponderRelease: (_, gesture) => {
          const { onSwipeRight: right, onSwipeLeft: left } = latestRef.current;
          const dx = gesture.dx;
          springBackRef.current();
          if (right && dx >= RIGHT_TRIGGER) {
            right();
          } else if (left && dx <= LEFT_TRIGGER) {
            left();
          }
        },
        onPanResponderTerminate: () => {
          springBackRef.current();
        },
      }),
    [translateX],
  );

  const rightActionOpacity = translateX.interpolate({
    inputRange: [0, 28, RIGHT_TRIGGER],
    outputRange: [0, 0.55, 1],
    extrapolate: 'clamp',
  });
  const leftActionOpacity = translateX.interpolate({
    inputRange: [0, -36, LEFT_TRIGGER],
    outputRange: [0, 0.55, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.row}>
      {onSwipeRight ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.action, styles.actionRight, { opacity: rightActionOpacity }]}
        >
          <Ionicons name={rightIcon} size={22} color={colors.onAccent} />
          {rightLabel ? <Text style={styles.actionLabel}>{rightLabel}</Text> : null}
        </Animated.View>
      ) : null}
      {onSwipeLeft ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.action, styles.actionLeft, { opacity: leftActionOpacity }]}
        >
          <Ionicons name={leftIcon} size={22} color={colors.onAccent} />
          {leftLabel ? <Text style={styles.actionLabel}>{leftLabel}</Text> : null}
        </Animated.View>
      ) : null}
      <Animated.View
        style={[styles.foreground, { transform: [{ translateX }] }]}
        {...panResponder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'relative',
  },
  foreground: {
    zIndex: 1,
  },
  action: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    zIndex: 0,
  },
  actionRight: {
    left: 0,
    backgroundColor: colors.success,
    borderTopLeftRadius: radius.lg,
    borderBottomLeftRadius: radius.lg,
  },
  actionLeft: {
    right: 0,
    backgroundColor: colors.danger,
    borderTopRightRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  actionLabel: {
    color: colors.onAccent,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
    paddingHorizontal: spacing.xs,
  },
});
