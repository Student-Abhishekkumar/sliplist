import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, spacing, states } from '../theme';
import type { IoniconName } from './IconButton';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IoniconName;
  disabled?: boolean;
  /** Tighter padding/height for dense pickers such as the quantity sheet. */
  compact?: boolean;
}

/** Large 48dp pill used for unit selection and quick filters. */
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  disabled = false,
  compact = false,
}: ChipProps) {
  const [focused, setFocused] = useState(false);
  const contentColor = selected ? colors.onAccent : colors.textPrimary;

  return (
    <Pressable
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        selected && styles.selected,
        pressed && !disabled && (selected ? styles.selectedPressed : styles.pressed),
        focused && !disabled && styles.focused,
        disabled && styles.disabled,
      ]}
    >
      {icon ? <Ionicons name={icon} size={16} color={contentColor} /> : null}
      <Text style={[styles.label, compact && styles.labelCompact, selected && styles.labelSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    minWidth: 0,
    maxWidth: '100%',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  compact: {
    minHeight: 40,
    paddingHorizontal: spacing.sm,
  },
  selected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  pressed: {
    backgroundColor: colors.surfaceHigh,
    transform: [{ scale: states.pressedScale }],
  },
  selectedPressed: {
    backgroundColor: colors.accentPressed,
    transform: [{ scale: states.pressedScale }],
  },
  focused: {
    outlineWidth: states.focusRingWidth,
    outlineColor: states.focusRingColor,
    outlineStyle: 'solid',
    outlineOffset: states.focusRingOffset,
  },
  disabled: {
    opacity: states.disabledOpacity,
  },
  label: {
    flexShrink: 1,
    minWidth: 0,
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  labelCompact: {
    fontSize: 13,
  },
  labelSelected: {
    color: colors.onAccent,
    fontWeight: '700',
  },
});
