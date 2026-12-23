import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { colors, radius, spacing } from '../theme';
import { BottomSheetModal } from './BottomSheetModal';
import { Button } from './Button';
import type { IoniconName } from './IconButton';

interface NumericKeypadModalProps {
  visible: boolean;
  title: string;
  /** Uncontrolled initial value, used when `value` is not supplied. */
  initialValue?: string;
  /** Controlled value; pass together with `onChangeValue`. */
  value?: string;
  onChangeValue?: (value: string) => void;
  /** Shown before the number, e.g. "₹". */
  prefix?: string;
  /** Shown after the number, e.g. "kg". */
  suffix?: string;
  hint?: string;
  allowDecimal?: boolean;
  maxDecimals?: number;
  maxIntegerDigits?: number;
  /** Optional controls between the title and the display (e.g. mode chips). */
  topContent?: ReactNode;
  /** Optional live helper line below the number (e.g. computed total). */
  previewText?: string | null;
  /** Optional parent-side validation; Done is disabled when false. */
  canSubmit?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onSubmit: (value: string) => void;
}

interface KeyProps {
  label?: string;
  icon?: IoniconName;
  accessibilityLabel: string;
  onPress: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
}

function KeyButton({ label, icon, accessibilityLabel, onPress, onLongPress, disabled }: KeyProps) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.key,
        pressed && !disabled && styles.keyPressed,
        disabled && styles.keyDisabled,
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={24} color={colors.textPrimary} />
      ) : (
        <Text style={styles.keyLabel}>{label}</Text>
      )}
    </Pressable>
  );
}

/**
 * One-handed custom numeric keypad used for quantity, price, and extra charge
 * amounts. Avoids the system keyboard so the field never gets covered and only
 * valid numeric characters can be typed. Supports controlled (`value` +
 * `onChangeValue`) and uncontrolled (`initialValue`) usage.
 */
export function NumericKeypadModal({
  visible,
  title,
  initialValue = '',
  value,
  onChangeValue,
  prefix,
  suffix,
  hint,
  allowDecimal = true,
  maxDecimals = 3,
  maxIntegerDigits = 6,
  topContent,
  previewText,
  canSubmit: canSubmitProp,
  loading = false,
  onCancel,
  onSubmit,
}: NumericKeypadModalProps) {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(initialValue);
  const currentValue = isControlled ? value : internalValue;
  // Uncontrolled edit fields open pre-filled (e.g. quantity "1"): the first
  // digit typed replaces the old value instead of appending ("1" + "2" would
  // otherwise become "12"), so changing 1 -> 2 is a single tap. Backspace,
  // clear and "." count as touching the value, after which digits append.
  const untouchedRef = useRef(true);

  useEffect(() => {
    if (visible && !isControlled) {
      setInternalValue(initialValue);
      untouchedRef.current = true;
    }
  }, [visible, initialValue, isControlled]);

  const setValue = (updater: (previous: string) => string) => {
    const next = updater(currentValue);
    if (next === currentValue) return;
    if (isControlled) onChangeValue?.(next);
    else setInternalValue(next);
  };

  const appendDigit = (digit: string) => {
    if (!isControlled && untouchedRef.current && currentValue !== '') {
      untouchedRef.current = false;
      setInternalValue(digit);
      return;
    }
    untouchedRef.current = false;
    setValue((previous) => {
      if (previous.includes('.')) {
        const [, fraction = ''] = previous.split('.');
        if (fraction.length >= maxDecimals) return previous;
        return previous + digit;
      }
      if (previous === '0') return digit;
      if (previous.length >= maxIntegerDigits) return previous;
      return previous + digit;
    });
  };

  const appendDecimal = () => {
    if (!allowDecimal) return;
    untouchedRef.current = false;
    setValue((previous) => {
      if (previous.includes('.')) return previous;
      return previous === '' ? '0.' : `${previous}.`;
    });
  };

  const backspace = () => {
    untouchedRef.current = false;
    setValue((previous) => previous.slice(0, -1));
  };

  const clear = () => {
    if (currentValue === '') return;
    untouchedRef.current = false;
    if (isControlled) onChangeValue?.('');
    else setInternalValue('');
  };

  const displayed = currentValue === '' ? '0' : currentValue;
  const baseCanSubmit = currentValue !== '' && currentValue !== '.';
  const canSubmit = baseCanSubmit && canSubmitProp !== false && !loading;

  return (
    <BottomSheetModal visible={visible} title={title} subtitle={hint} onClose={onCancel}>
      {topContent ? <View style={styles.topContent}>{topContent}</View> : null}

      <View style={styles.display} accessibilityLiveRegion="polite">
        {prefix ? <Text style={styles.displayAffix}>{prefix}</Text> : null}
        <Text
          style={[styles.displayValue, currentValue === '' && styles.displayPlaceholder]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {displayed}
        </Text>
        {suffix ? <Text style={styles.displayAffix}>{suffix}</Text> : null}
      </View>

      {previewText ? (
        <Text style={styles.preview} numberOfLines={2} accessibilityLiveRegion="polite">
          {previewText}
        </Text>
      ) : null}

      <View style={styles.keypad}>
        <View style={styles.keyRow}>
          <KeyButton label="1" accessibilityLabel="1" onPress={() => appendDigit('1')} />
          <KeyButton label="2" accessibilityLabel="2" onPress={() => appendDigit('2')} />
          <KeyButton label="3" accessibilityLabel="3" onPress={() => appendDigit('3')} />
        </View>
        <View style={styles.keyRow}>
          <KeyButton label="4" accessibilityLabel="4" onPress={() => appendDigit('4')} />
          <KeyButton label="5" accessibilityLabel="5" onPress={() => appendDigit('5')} />
          <KeyButton label="6" accessibilityLabel="6" onPress={() => appendDigit('6')} />
        </View>
        <View style={styles.keyRow}>
          <KeyButton label="7" accessibilityLabel="7" onPress={() => appendDigit('7')} />
          <KeyButton label="8" accessibilityLabel="8" onPress={() => appendDigit('8')} />
          <KeyButton label="9" accessibilityLabel="9" onPress={() => appendDigit('9')} />
        </View>
        <View style={styles.keyRow}>
          <KeyButton
            label="."
            accessibilityLabel={t('common.decimalPoint')}
            onPress={appendDecimal}
            disabled={!allowDecimal}
          />
          <KeyButton label="0" accessibilityLabel="0" onPress={() => appendDigit('0')} />
          <KeyButton
            icon="backspace-outline"
            accessibilityLabel={t('common.backspace')}
            onPress={backspace}
            onLongPress={clear}
          />
        </View>
      </View>

      <Button
        label={t('common.done')}
        onPress={() => onSubmit(currentValue)}
        disabled={!canSubmit}
        loading={loading}
        icon="checkmark"
      />
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  topContent: {
    marginBottom: spacing.md,
  },
  display: {
    minHeight: 68,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  displayValue: {
    flexShrink: 1,
    minWidth: 0,
    color: colors.textPrimary,
    fontSize: 36,
    lineHeight: 46,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  displayPlaceholder: {
    color: colors.textMuted,
  },
  displayAffix: {
    flexShrink: 0,
    color: colors.accent,
    fontSize: 19,
    fontWeight: '700',
  },
  preview: {
    color: colors.accent,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    marginBottom: spacing.md,
    minHeight: 20,
  },
  keypad: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  keyRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  key: {
    flex: 1,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: {
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.accentBorder,
  },
  keyDisabled: {
    opacity: 0.3,
  },
  keyLabel: {
    color: colors.textPrimary,
    fontSize: 22,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
