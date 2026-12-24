import { Ionicons } from '@expo/vector-icons';
import { useMemo, useRef, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

interface SwipeRowProps {
  children: ReactNode;
  /** Fired when the row is swiped far enough to the right (e.g. mark done). */
  onSwipeRight?: () => void;
  /** Fired when the row is swiped far enough to the left (e.g. delete). */
  onSwipeLeft?: () => void;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
}

/** Release distance that triggers the right action. */
const RIGHT_TRIGGER = 64;
/** Release distance that triggers the left action (delete is harder to fire). */
const LEFT_TRIGGER = -84;
/** Horizontal distance before a touch sequence counts as a swipe, not a tap/scroll. */
const CLAIM_DISTANCE = 14;
/** Action circle diameter at rest scale. */
const CIRCLE_SIZE = 72;
/** Drag distance after which the card starts resisting (never flies off). */
const RESIST_AT = 110;

/**
 * Samsung-call style swipe row: dragging sideways lifts the card (slight
 * tilt + scale, like grabbing the call handle) while a round action
 * circle grows from the edge with the drag — small at first, full-size
 * past the trigger, icon scaling with it. Release past the trigger fires
 * the action; otherwise the card springs back to center.
 *
 * Right = primary action (done/complete, green ✓), left = delete (red
 * trash). Built on the built-in PanResponder (no extra native modules):
 * a gesture only claims the row once it is clearly horizontal, so
 * vertical list scrolling and taps on controls inside the card keep
 * working.
 */
export function SwipeRow({
  children,
  onSwipeRight,
  onSwipeLeft,
  rightIcon = 'checkmark',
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
      damping: 20,
      stiffness: 300,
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

  // Growing call-style circles: fade + scale in with the drag, overshoot
  // past the trigger so a full drag feels "locked in".
  const rightCircleOpacity = translateX.interpolate({
    inputRange: [0, 18, RIGHT_TRIGGER],
    outputRange: [0, 0.65, 1],
    extrapolate: 'clamp',
  });
  const rightCircleScale = translateX.interpolate({
    inputRange: [0, RIGHT_TRIGGER, RESIST_AT + 40],
    outputRange: [0.45, 0.95, 1.18],
    extrapolate: 'clamp',
  });
  const leftCircleOpacity = translateX.interpolate({
    inputRange: [0, -24, LEFT_TRIGGER],
    outputRange: [0, 0.65, 1],
    extrapolate: 'clamp',
  });
  const leftCircleScale = translateX.interpolate({
    inputRange: [0, LEFT_TRIGGER, -(RESIST_AT + 40)],
    outputRange: [0.45, 0.95, 1.18],
    extrapolate: 'clamp',
  });

  // Card lift: follows the finger with a slight tilt and scale-up.
  const cardRotate = translateX.interpolate({
    inputRange: [-RESIST_AT, 0, RESIST_AT],
    outputRange: ['-1.2deg', '0deg', '1.2deg'],
    extrapolate: 'clamp',
  });
  const cardScale = translateX.interpolate({
    inputRange: [-RESIST_AT, 0, RESIST_AT],
    outputRange: [1.015, 1, 1.015],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.row}>
      {onSwipeRight ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.circle,
            styles.circleRight,
            { opacity: rightCircleOpacity, transform: [{ scale: rightCircleScale }] },
          ]}
        >
          <Ionicons name={rightIcon} size={32} color="#FFFFFF" />
        </Animated.View>
      ) : null}
      {onSwipeLeft ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.circle,
            styles.circleLeft,
            { opacity: leftCircleOpacity, transform: [{ scale: leftCircleScale }] },
          ]}
        >
          <Ionicons name={leftIcon} size={28} color="#FFFFFF" />
        </Animated.View>
      ) : null}
      <Animated.View
        style={[
          styles.foreground,
          { transform: [{ translateX }, { rotate: cardRotate }, { scale: cardScale }] },
        ]}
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
  circle: {
    position: 'absolute',
    top: '50%',
    marginTop: -CIRCLE_SIZE / 2,
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 0,
    shadowColor: '#1D1235',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  circleRight: {
    left: 10,
    backgroundColor: '#16A34A',
  },
  circleLeft: {
    right: 10,
    backgroundColor: '#DC2626',
  },
});
