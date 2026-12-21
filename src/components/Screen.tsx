import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { anime, colors, layout, notebook } from '../theme';

interface ScreenProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: readonly Edge[];
}

/** Anime sketchbook backdrop: sky/blush glows, sparkles and ruled paper. */
function AnimeBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.skyGlow} />
      <View style={styles.blushGlow} />
      <Text style={[styles.sparkle, styles.sparkleOne]}>✦</Text>
      <Text style={[styles.sparkle, styles.sparkleTwo]}>✦</Text>
      <Text style={[styles.sparkle, styles.sparkleThree]}>✦</Text>
      <View style={styles.marginLine} />
      <View style={styles.ruled}>
        {Array.from({ length: 48 }, (_, index) => (
          <View key={index} style={styles.ruleLine} />
        ))}
      </View>
    </View>
  );
}

/** Full-screen anime-pop paper container. Bottom edge is opt-in for docked footers. */
export function Screen({ children, style, edges = ['top', 'left', 'right'] }: ScreenProps) {
  return (
    <SafeAreaView edges={edges} style={[styles.screen, style]}>
      <AnimeBackdrop />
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
    top: -90,
    right: -80,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: anime.skyGlow,
  },
  blushGlow: {
    position: 'absolute',
    bottom: 60,
    left: -110,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: anime.blushGlow,
  },
  sparkle: {
    position: 'absolute',
    color: anime.sparkle,
    fontWeight: '700',
  },
  sparkleOne: {
    top: 20,
    right: 24,
    fontSize: 18,
  },
  sparkleTwo: {
    top: 48,
    right: 58,
    fontSize: 11,
  },
  sparkleThree: {
    top: 92,
    right: 18,
    fontSize: 9,
  },
  marginLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 26,
    width: 1.5,
    backgroundColor: notebook.marginRule,
  },
  ruled: {
    flex: 1,
  },
  ruleLine: {
    height: 34,
    borderBottomWidth: 1,
    borderBottomColor: notebook.rule,
  },
});
