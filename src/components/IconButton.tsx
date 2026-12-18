import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors, layout } from '../theme';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

type Variant = 'plain' | 'surface' | 'danger';

interface IconButtonProps {
  icon: IoniconName;
  onPress: () => void;
  accessibilityLabel: string;
  variant?: Variant;
  size?: number;
  iconSize?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** 48dp minimum circular icon button used for edit, delete, back, and close actions. */
export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  variant = 'plain',
  size = layout.touchTarget,
  iconSize = 22,
  disabled = false,
  style,
}: IconButtonProps) {
  const iconColor =
    disabled
      ? colors.textDisabled
      : variant === 'danger'
        ? colors.danger
        : variant === 'surface'
          ? colors.textPrimary
          : colors.textSecondary;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      hitSlop={size >= 48 ? 0 : 8}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size, borderRadius: size / 2 },
        variant === 'surface' && styles.surface,
        variant === 'danger' && styles.danger,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Ionicons name={icon} size={iconSize} color={iconColor} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  surface: {
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.border,
  },
  danger: {
    backgroundColor: colors.dangerMuted,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  pressed: {
    backgroundColor: colors.surfaceHigh,
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.45,
  },
});
