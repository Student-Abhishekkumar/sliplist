import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { anime, colors, layout } from '../theme';

interface ScreenProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: readonly Edge[];
}

/** Soft paper backdrop: two gentle corner glows, no ruled lines or margins. */
function SoftBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.skyGlow} />
      <View style={styles.blushGlow} />
    </View>
  );
}

/** Full-screen paper container. Bottom edge is opt-in for docked footers. */
export function Screen({ children, style, edges = ['top', 'left', 'right'] }: ScreenProps) {
  return (
    <SafeAreaView edges={edges} style={[styles.screen, style]}>
      <SoftBackdrop />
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
  skyGlow: {
    position: 'absolute',
    top: -140,
    right: -100,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: anime.skyGlow,
  },
  blushGlow: {
    position: 'absolute',
    bottom: 40,
    left: -140,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: anime.blushGlow,
  },
});
