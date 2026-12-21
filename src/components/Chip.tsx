import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, spacing } from '../theme';
import type { IoniconName } from './IconButton';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IoniconName;
  disabled?: boolean;
}

/** Large 48dp pill used for unit selection and quick filters. */
export function Chip({ label, selected = false, onPress, icon, disabled = false }: ChipProps) {
  const contentColor = selected ? colors.onAccent : colors.textPrimary;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.base,
        selected && styles.selected,
        pressed && !disabled && (selected ? styles.selectedPressed : styles.pressed),
        disabled && styles.disabled,
      ]}
    >
      {icon ? <Ionicons name={icon} size={16} color={contentColor} /> : null}
      <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  selected: {
    backgroundColor: colors.accent,
    borderColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfaceHigh,
    transform: [{ scale: 0.97 }],
  },
  selectedPressed: {
    backgroundColor: colors.accentPressed,
    transform: [{ scale: 0.97 }],
  },
  disabled: {
    opacity: 0.45,
  },
  label: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  labelSelected: {
    color: colors.onAccent,
    fontWeight: '700',
  },
});
