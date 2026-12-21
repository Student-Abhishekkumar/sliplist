import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { colors, radius, spacing } from '../theme';
import { formatDisplayDate, isoToDate, toIsoDate } from '../utils/date';

interface DateFieldProps {
  label?: string;
  /** ISO date string: YYYY-MM-DD */
  value: string;
  onChange: (iso: string) => void;
  error?: string | null;
}

/**
 * Light-themed date picker. Android opens the native calendar dialog; iOS
 * shows an inline calendar inside a bottom sheet.
 */
export function DateField({ label, value, onChange, error }: DateFieldProps) {
  const [visible, setVisible] = useState(false);
  const date = useMemo(() => isoToDate(value), [value]);
  const hasError = Boolean(error);

  const handleAndroidChange = (event: DateTimePickerEvent, selected?: Date) => {
    setVisible(false);
    if (event.type === 'set' && selected) onChange(toIsoDate(selected));
  };

  const handleIosChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (selected) onChange(toIsoDate(selected));
  };

  return (
    <View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <Pressable
        onPress={() => setVisible(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label ?? t('slip.dateLabel')}: ${formatDisplayDate(value)}`}
        style={({ pressed }) => [
          styles.field,
          pressed && styles.fieldPressed,
          hasError && styles.fieldError,
        ]}
      >
        <Ionicons name="calendar-outline" size={20} color={colors.accent} />
        <Text style={styles.value} numberOfLines={1}>
          {formatDisplayDate(value)}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>
      {hasError && error ? <Text style={styles.error}>{error}</Text> : null}

      {visible && Platform.OS === 'android' ? (
        <DateTimePicker
          value={date}
          mode="date"
          display="default"
          onChange={handleAndroidChange}
        />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal
          visible={visible}
          transparent
          animationType="slide"
          onRequestClose={() => setVisible(false)}
          statusBarTranslucent
        >
          <View style={styles.modalRoot}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setVisible(false)}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            />
            <View style={styles.sheet} accessibilityViewIsModal>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>{label ?? t('slip.dateLabel')}</Text>
                <Pressable
                  onPress={() => setVisible(false)}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.done')}
                  style={styles.sheetDone}
                >
                  <Text style={styles.sheetDoneLabel}>{t('common.done')}</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={date}
                mode="date"
                display="inline"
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
  field: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  fieldPressed: {
    backgroundColor: colors.backgroundElevated,
    borderColor: colors.accentBorder,
  },
  fieldError: {
    borderColor: colors.danger,
  },
  value: {
    flex: 1,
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
