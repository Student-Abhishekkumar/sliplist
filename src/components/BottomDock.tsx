import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, layout, spacing } from '../theme';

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
    backgroundColor: colors.backgroundElevated,
    borderTopWidth: 3,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    shadowColor: colors.shadow,
    shadowOpacity: 0.2,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: -3 },
    elevation: 6,
  },
  inner: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    gap: spacing.sm,
  },
});
