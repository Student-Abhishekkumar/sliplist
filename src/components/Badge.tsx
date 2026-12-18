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
    borderColor: colors.border,
    color: colors.textSecondary,
  },
  danger: {
    backgroundColor: colors.dangerMuted,
    borderColor: colors.dangerBorder,
    color: colors.danger,
  },
  warning: {
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderColor: 'rgba(251, 191, 36, 0.35)',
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
      <Text style={[styles.label, { color: toneStyle.color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 26,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
