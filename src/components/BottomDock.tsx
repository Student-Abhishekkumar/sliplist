import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout, spacing } from '../theme';
import { GlassSurface } from './GlassSurface';

interface BottomDockProps {
  children: ReactNode;
  /** Set false when the screen already sits above a tab bar (tab bar handles the inset). */
  insetBottom?: boolean;
}

/**
 * Fixed bottom action area so primary buttons stay within thumb reach.
 * Buttons are full-width inside a centered max-width column.
 */
export function BottomDock({ children, insetBottom = true }: BottomDockProps) {
  const insets = useSafeAreaInsets();
  const paddingBottom = insetBottom ? Math.max(insets.bottom, spacing.md) + spacing.sm : spacing.md;

  return (
    <GlassSurface intensity={50} tintColor="rgba(255, 253, 248, 0.72)" style={[styles.dock, { paddingBottom }]}>
      <View style={styles.inner}>{children}</View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  dock: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.7)',
    borderLeftWidth: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderRadius: 0,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  inner: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    gap: spacing.sm,
  },
});
