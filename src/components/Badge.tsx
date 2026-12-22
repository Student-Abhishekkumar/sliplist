import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../theme';

type Tone = 'accent' | 'neutral' | 'danger' | 'warning';

interface BadgeProps {
  label: string;
  tone?: Tone;
}

const toneStyles: Record<Tone, { backgroundColor: string; borderColor: string; color: string }> = {
  accent: {
    backgroundColor: colors.accentMuted,
    borderColor: colors.accentBorder,
    color: colors.accent,
  },
  neutral: {
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.borderSubtle,
    color: colors.textSecondary,
  },
  danger: {
    backgroundColor: colors.dangerMuted,
    borderColor: colors.dangerBorder,
    color: colors.danger,
  },
  warning: {
    backgroundColor: colors.warningMuted,
    borderColor: colors.warningBorder,
    color: colors.warning,
  },
};

/** Small status pill: active/completed, etc. */
export function Badge({ label, tone = 'neutral' }: BadgeProps) {
  const toneStyle = toneStyles[tone];
  return (
    <View
      style={[
        styles.base,
        { backgroundColor: toneStyle.backgroundColor, borderColor: toneStyle.borderColor },
      ]}
    >
      <Text style={[styles.label, { color: toneStyle.color }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 24,
    maxWidth: '100%',
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
