import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { colors, radius, spacing } from '../theme';
import { formatDisplayDate, toIsoDate } from '../utils/date';

interface DateTimeFieldProps {
  label?: string;
  /** ISO timestamp value. */
  value: string;
  onChange: (iso: string) => void;
  /** When false only the date is shown/edited (time is preserved). */
  showTime?: boolean;
  error?: string | null;
  disabled?: boolean;
}

type AndroidMode = 'date' | 'time';

function parseValue(value: string): Date {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function formatTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Light-themed date + time picker. Android opens the native dialogs; iOS
 * shows the picker inside a bottom sheet with a Done button.
 */
export function DateTimeField({
  label,
  value,
  onChange,
  showTime = true,
  error,
  disabled = false,
}: DateTimeFieldProps) {
  const date = useMemo(() => parseValue(value), [value]);
  const [androidMode, setAndroidMode] = useState<AndroidMode | null>(null);
  const [iosMode, setIosMode] = useState<AndroidMode | null>(null);
  const hasError = Boolean(error);

  const open = (mode: AndroidMode) => {
    if (disabled) return;
    if (Platform.OS === 'ios') setIosMode(mode);
    else setAndroidMode(mode);
  };

  const closeIos = () => setIosMode(null);

  const handleAndroidChange = (event: DateTimePickerEvent, selected?: Date) => {
    const mode = androidMode;
    setAndroidMode(null);
    if (event.type !== 'set' || !selected || !mode) return;
    const merged = new Date(date);
    if (mode === 'date') {
      merged.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
    } else {
      merged.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    }
    onChange(merged.toISOString());
  };

  const handleIosChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (selected) onChange(selected.toISOString());
  };

  const dateLabel = formatDisplayDate(toIsoDate(date));
  const timeLabel = formatTime(date);
  const iosModeValue = iosMode ?? 'date';

  return (
    <View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.row}>
        <Pressable
          onPress={() => open('date')}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`${t('slip.dateLabel')}: ${dateLabel}`}
          accessibilityState={{ disabled }}
          style={({ pressed }) => [
            styles.field,
            styles.dateField,
            pressed && !disabled && styles.fieldPressed,
            hasError && styles.fieldError,
            disabled && styles.fieldDisabled,
          ]}
        >
          <Ionicons name="calendar-outline" size={20} color={colors.accent} />
          <Text style={styles.value} numberOfLines={1}>
            {dateLabel}
          </Text>
          <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
        </Pressable>

        {showTime ? (
          <Pressable
            onPress={() => open('time')}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`${t('slip.timeLabel')}: ${timeLabel}`}
            accessibilityState={{ disabled }}
            style={({ pressed }) => [
              styles.field,
              styles.timeField,
              pressed && !disabled && styles.fieldPressed,
              hasError && styles.fieldError,
              disabled && styles.fieldDisabled,
            ]}
          >
            <Ionicons name="time-outline" size={20} color={colors.accent} />
            <Text style={styles.value} numberOfLines={1}>
              {timeLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {hasError && error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      {androidMode && Platform.OS === 'android' ? (
        <DateTimePicker
          value={date}
          mode={androidMode}
          display="default"
          onChange={handleAndroidChange}
        />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal
          visible={iosMode !== null}
          transparent
          animationType="slide"
          onRequestClose={closeIos}
          statusBarTranslucent
        >
          <View style={styles.modalRoot}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={closeIos}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            />
            <View style={styles.sheet} accessibilityViewIsModal>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>{label ?? t('slip.dateTime')}</Text>
                <Pressable
                  onPress={closeIos}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.done')}
                  style={styles.sheetDone}
                >
                  <Text style={styles.sheetDoneLabel}>{t('common.done')}</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={date}
                mode={iosModeValue}
                display={iosModeValue === 'time' ? 'spinner' : 'inline'}
                themeVariant="light"
                accentColor={colors.accent}
                onChange={handleIosChange}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  field: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dateField: {
    flex: 1,
    minWidth: 0,
  },
  timeField: {
    minWidth: 100,
  },
  fieldPressed: {
    backgroundColor: colors.backgroundElevated,
    borderColor: colors.accentBorder,
  },
  fieldError: {
    borderColor: colors.danger,
  },
  fieldDisabled: {
    opacity: 0.45,
  },
  value: {
    flexShrink: 1,
    minWidth: 0,
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.xs + 2,
  },
  modalRoot: {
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
    paddingBottom: spacing.xxl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sheetTitle: {
    flex: 1,
    minWidth: 0,
    color: colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  sheetDone: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetDoneLabel: {
    color: colors.accent,
    fontSize: 16,
    fontWeight: '700',
  },
});
