import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

interface GlassSurfaceProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Translucent tint laid over the blur (keeps text contrast on busy glass). */
  tintColor?: string;
  intensity?: number;
}

/**
 * Frosted-glass surface: native `expo-blur` behind a flat translucent tint.
 * No solid background on the outer View on purpose: a filled surface behind
 * the BlurView renders as an opaque slab on Android and covers the
 * backdrop. Transparent lets the blur sample whatever is behind.
 * Use sparingly (tab bar, docks) — never per-row inside a FlatList, where
 * the blur cost adds up.
 */
export function GlassSurface({
  children,
  style,
  tintColor = 'rgba(255, 255, 255, 0.62)',
  intensity = 55,
}: GlassSurfaceProps) {
  return (
    <View style={[styles.surface, style]}>
      <BlurView
        intensity={intensity}
        tint="light"
        blurMethod="dimezisBlurViewSdk31Plus"
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tintColor }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    shadowColor: '#18181B',
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
});
