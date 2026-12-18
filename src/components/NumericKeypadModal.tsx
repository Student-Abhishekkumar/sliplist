import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { colors, radius, spacing, textStyles } from '../theme';
import { Button } from './Button';
import { IconButton, type IoniconName } from './IconButton';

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
  const insets = useSafeAreaInsets();
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(initialValue);
  const currentValue = isControlled ? value : internalValue;

  useEffect(() => {
    if (visible && !isControlled) setInternalValue(initialValue);
  }, [visible, initialValue, isControlled]);

  const setValue = (updater: (previous: string) => string) => {
    const next = updater(currentValue);
    if (next === currentValue) return;
    if (isControlled) onChangeValue?.(next);
    else setInternalValue(next);
  };

  const appendDigit = (digit: string) => {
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
    setValue((previous) => {
      if (previous.includes('.')) return previous;
      return previous === '' ? '0.' : `${previous}.`;
    });
  };

  const backspace = () => {
    setValue((previous) => previous.slice(0, -1));
  };

  const clear = () => {
    if (currentValue === '') return;
    if (isControlled) onChangeValue?.('');
    else setInternalValue('');
  };

  const displayed = currentValue === '' ? '0' : currentValue;
  const baseCanSubmit = currentValue !== '' && currentValue !== '.';
  const canSubmit = baseCanSubmit && canSubmitProp !== false && !loading;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel={t('common.cancel')} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <Text style={textStyles.heading} numberOfLines={1}>
                {title}
              </Text>
              {hint ? (
                <Text style={styles.hint} numberOfLines={2}>
                  {hint}
                </Text>
              ) : null}
            </View>
            <IconButton
              icon="close"
              onPress={onCancel}
              accessibilityLabel={t('common.close')}
              variant="surface"
              iconSize={20}
            />
          </View>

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
                accessibilityLabel="Decimal point"
                onPress={appendDecimal}
                disabled={!allowDecimal}
              />
              <KeyButton label="0" accessibilityLabel="0" onPress={() => appendDigit('0')} />
              <KeyButton
                icon="backspace-outline"
                accessibilityLabel="Backspace"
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
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.backgroundElevated,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  headerText: {
    flex: 1,
    paddingRight: spacing.md,
  },
  hint: {
    ...textStyles.caption,
    marginTop: 2,
  },
  topContent: {
    marginBottom: spacing.md,
  },
  display: {
    minHeight: 76,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  displayValue: {
    color: colors.textPrimary,
    fontSize: 40,
    lineHeight: 52,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    textAlign: 'right',
  },
  displayPlaceholder: {
    color: colors.textMuted,
  },
  displayAffix: {
    color: colors.accent,
    fontSize: 20,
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
    marginBottom: spacing.lg,
  },
  keyRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  key: {
    flex: 1,
    height: 56,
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
    fontSize: 24,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
