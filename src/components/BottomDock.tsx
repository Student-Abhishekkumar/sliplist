import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, layout, shadows, spacing } from '../theme';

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
    <View style={[styles.dock, { paddingBottom }]}>
      <View style={styles.inner}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    ...shadows.dock,
  },
  inner: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    gap: spacing.sm,
  },
});
