import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { colors, layout } from '../theme';

interface ScreenProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: readonly Edge[];
}

/**
 * Sunset Pop backdrop: a true radial-gradient mesh (SVG gradients fading
 * to transparent) — coral top-left, rose top-right, amber bottom-right,
 * orange bottom-left over the warm cream base. Translucent glass cards,
 * docks and the tab bar float over it, matching the approved preview.
 */
function SunsetBackdrop() {
  const blobs = [
    { id: 'sunsetCoral', cx: 40, cy: 70, r: 180, color: '#FF6B35', opacity: 0.55 },
    { id: 'sunsetRose', cx: 365, cy: 180, r: 200, color: '#F43F5E', opacity: 0.48 },
    { id: 'sunsetAmber', cx: 335, cy: 750, r: 200, color: '#FFB03A', opacity: 0.52 },
    { id: 'sunsetOrange', cx: 25, cy: 620, r: 170, color: '#FF8A3D', opacity: 0.44 },
  ];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
        <Defs>
          {blobs.map((blob) => (
            <RadialGradient key={blob.id} id={blob.id} cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={blob.color} stopOpacity={blob.opacity} />
              <Stop offset="100%" stopColor={blob.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {blobs.map((blob) => (
          <Circle key={blob.id} cx={blob.cx} cy={blob.cy} r={blob.r} fill={`url(#${blob.id})`} />
        ))}
      </Svg>
    </View>
  );
}

/** Full-screen paper container. Bottom edge is opt-in for docked footers. */
export function Screen({ children, style, edges = ['top', 'left', 'right'] }: ScreenProps) {
  return (
    <SafeAreaView edges={edges} style={[styles.screen, style]}>
      <SunsetBackdrop />
      {children}
    </SafeAreaView>
  );
}

/**
 * Centered max-width wrapper for scroll content so tablet layouts stay readable.
 */
export function ContentContainer({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.content, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
  },
  blobAnchor: {
    position: 'absolute',
    width: 10,
    height: 10,
  },
  skyGlow: {
    position: 'absolute',
    top: -140,
    right: -100,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(255, 176, 58, 0.12)',
  },
  blushGlow: {
    position: 'absolute',
    bottom: 40,
    left: -140,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
  },
});
