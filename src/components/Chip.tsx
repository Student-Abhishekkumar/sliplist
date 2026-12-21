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
}

/** Large 48dp pill used for unit selection and quick filters. */
export function Chip({ label, selected = false, onPress, icon, disabled = false }: ChipProps) {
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
        selected && styles.selected,
        pressed && !disabled && (selected ? styles.selectedPressed : styles.pressed),
        focused && !disabled && styles.focused,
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
    minWidth: 0,
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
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
    backgroundColor: colors.surfacePressed,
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
  labelSelected: {
    color: colors.onAccent,
    fontWeight: '700',
  },
});
