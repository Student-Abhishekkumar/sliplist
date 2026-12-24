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

/** Release distance that triggers the right action. */
const RIGHT_TRIGGER = 64;
/** Release distance that triggers the left action (delete is harder to fire). */
const LEFT_TRIGGER = -84;
/** Horizontal distance before a touch sequence counts as a swipe, not a tap/scroll. */
const CLAIM_DISTANCE = 14;
/** Drag distance after which the card starts resisting (never flies off). */
const RESIST_AT = 110;

/**
 * Clean background-reveal swipe row: no icons, no labels, no strips.
 * A full-size background layer sits directly below the card with the same
 * corner radius; sliding the card sideways simply uncovers it — green on
 * the left (right-swipe action, e.g. done/complete), red on the right
 * (left-swipe action, e.g. delete). Release past the trigger fires the
 * action, otherwise the card springs back to center.
 *
 * Built on the built-in PanResponder (no extra native modules): a
 * gesture only claims the row once it is clearly horizontal, so vertical
 * list scrolling and taps on controls inside the card keep working.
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
          // Gentle resistance past the trigger zone so the card never
          // flies completely off-screen.
          if (dx > RESIST_AT) dx = RESIST_AT + (dx - RESIST_AT) * 0.35;
          if (dx < -RESIST_AT) dx = -RESIST_AT + (dx + RESIST_AT) * 0.35;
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

  // Actions stay fully invisible at rest (even if the card briefly
  // shrinks/translucency-shifts while pressed) and fade in only once a
  // real horizontal drag starts.
  const rightActionOpacity = translateX.interpolate({
    inputRange: [0, 24],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const leftActionOpacity = translateX.interpolate({
    inputRange: [0, -24],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.row}>
      {/* Background layer below the card: same size and corner radius.
          Left half = right-swipe colour, right half = left-swipe colour.
          The card physically uncovers whichever side it slides away from;
          the clipped container keeps the revealed corners rounded exactly
          like the card's. Icons/labels fade in with the drag only. */}
      <View pointerEvents="none" style={styles.bgLayer}>
        {onSwipeRight ? (
          <Animated.View
            style={[styles.bgHalf, styles.bgRightAction, styles.bgActionLeft, { opacity: rightActionOpacity }]}
          >
            <View style={styles.bgActionContent}>
              <View style={styles.iconCircle}>
                <Ionicons name={rightIcon} size={22} color={colors.success} />
              </View>
              {rightLabel ? (
                <View style={styles.actionLabelPill}>
                  <Text style={styles.actionLabel}>{rightLabel}</Text>
                </View>
              ) : null}
            </View>
          </Animated.View>
        ) : null}
        {onSwipeLeft ? (
          <Animated.View
            style={[styles.bgHalf, styles.bgLeftAction, styles.bgActionRight, { opacity: leftActionOpacity }]}
          >
            <View style={styles.bgActionContent}>
              <View style={styles.iconCircle}>
                <Ionicons name={leftIcon} size={20} color={colors.danger} />
              </View>
              {leftLabel ? (
                <View style={styles.actionLabelPill}>
                  <Text style={styles.actionLabel}>{leftLabel}</Text>
                </View>
              ) : null}
            </View>
          </Animated.View>
        ) : null}
      </View>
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
  bgLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.lg,
    overflow: 'hidden',
    zIndex: 0,
    flexDirection: 'row',
  },
  bgHalf: {
    flex: 1,
  },
  bgActionLeft: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingLeft: spacing.sm,
  },
  bgActionRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: spacing.sm,
  },
  bgActionContent: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#18181B',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  actionLabelPill: {
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  actionLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  bgRightAction: {
    backgroundColor: colors.success,
  },
  bgLeftAction: {
    backgroundColor: colors.danger,
  },
});
