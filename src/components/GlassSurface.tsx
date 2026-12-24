import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

interface GlassSurfaceProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Translucent tint laid over the blur (keeps text contrast on busy glass). */
  tintColor?: string;
  /**
   * Optional two-stop diagonal tint gradient (top-left → bottom-right) used
   * instead of the flat tintColor — matches the Sunset Pop preview glass.
   */
  tintGradient?: readonly [string, string];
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
  tintGradient,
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
      {tintGradient ? (
        <LinearGradient
          pointerEvents="none"
          colors={[...tintGradient]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tintColor }]} />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    // No solid background here on purpose: a filled surface behind the
    // BlurView renders as an opaque slab on Android and covers the
    // backdrop. Transparent lets the blur sample the sunset mesh behind.
    shadowColor: '#7C2D12',
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
});
