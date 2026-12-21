import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { colors, notebook, spacing, textStyles } from '../theme';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
}

/**
 * In-screen header (native stack headers are hidden so every screen shares the
 * same anime-pop look and large back target).
 */
export function ScreenHeader({ title, subtitle, onBack, right }: ScreenHeaderProps) {
  return (
    <View style={styles.container}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          hitSlop={4}
          style={({ pressed }) => [styles.backButton, pressed && styles.backButtonPressed]}
        >
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </Pressable>
      ) : null}
      <View style={styles.textWrap}>
        <View style={styles.titleRow}>
          <Text style={styles.titleHighlight} numberOfLines={2} accessibilityRole="header">
            {title}
          </Text>
        </View>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  titleHighlight: {
    ...textStyles.title,
    flexShrink: 1,
    maxWidth: '100%',
    fontSize: 24,
    lineHeight: 30,
    backgroundColor: notebook.highlight,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 1,
    borderRadius: 8,
    overflow: 'hidden',
  },
  subtitle: {
    ...textStyles.secondary,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  right: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  backButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  backButtonPressed: {
    backgroundColor: colors.surfaceHigh,
  },
});
