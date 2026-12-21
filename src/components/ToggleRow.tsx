import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, states } from '../theme';

interface ToggleRowProps {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  description?: string;
  disabled?: boolean;
}

/** Accessible full-width switch row (48dp+) with a custom themed track. */
export function ToggleRow({
  label,
  value,
  onChange,
  description,
  disabled = false,
}: ToggleRowProps) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      onPress={() => onChange(!value)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      style={({ pressed }) => [
        styles.row,
        pressed && !disabled && styles.pressed,
        focused && !disabled && styles.focused,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.textWrap}>
        <Text style={styles.label}>{label}</Text>
        {description ? <Text style={styles.description}>{description}</Text> : null}
      </View>
      <View style={[styles.track, value && styles.trackOn]}>
        <View style={[styles.thumb, value && styles.thumbOn]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  pressed: {
    backgroundColor: colors.surfaceHigh,
    opacity: states.pressedOpacity,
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
  textWrap: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  description: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  track: {
    width: 46,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfacePressed,
    padding: 2,
    justifyContent: 'center',
  },
  trackOn: {
    backgroundColor: colors.accentMuted,
    borderColor: colors.accentBorder,
  },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.textMuted,
  },
  thumbOn: {
    backgroundColor: colors.accent,
    transform: [{ translateX: 20 }],
  },
});
