import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../theme';

interface GlassSurfaceProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Translucent tint laid over the blur (keeps text contrast on busy glass). */
  tintColor?: string;
  intensity?: number;
}

/**
 * Frosted-glass surface: native `expo-blur` behind a translucent warm tint.
 * On iOS 26+ this mirrors the liquid-glass look; on Android the dimezis blur
 * gives the same soft translucent fallback. Use sparingly (tab bar, docks,
 * sheets) — never per-row inside a FlatList, where the blur cost adds up.
 */
export function GlassSurface({
  children,
  style,
  tintColor = 'rgba(255, 253, 248, 0.55)',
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
    backgroundColor: colors.surface,
    shadowColor: colors.shadow,
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
});
