import { StyleSheet, Text, View } from 'react-native';
import type { SlipHideFlags } from '../db/models';
import { t, type TranslationKey } from '../i18n';
import { colors, spacing } from '../theme';
import { ToggleRow } from './ToggleRow';

interface SlipVisibilityTogglesProps {
  hideFlags: SlipHideFlags;
  gstinVisible: boolean;
  onChangeHideFlag: (key: keyof SlipHideFlags, hidden: boolean) => void;
  onToggleGstin: (visible: boolean) => void;
  hasUpiId: boolean;
  disabled?: boolean;
}

const HIDDEN_FIELDS_BEFORE_GSTIN: ReadonlyArray<{
  key: keyof SlipHideFlags;
  labelKey: TranslationKey;
}> = [
  { key: 'time', labelKey: 'slip.showTime' },
  { key: 'shopAddress', labelKey: 'slip.showShopAddress' },
  { key: 'shopPhone', labelKey: 'slip.showShopPhone' },
];

const HIDDEN_FIELDS_AFTER_GSTIN: ReadonlyArray<{
  key: keyof SlipHideFlags;
  labelKey: TranslationKey;
}> = [
  { key: 'buyer', labelKey: 'slip.showBuyer' },
  { key: 'logo', labelKey: 'slip.showLogo' },
  { key: 'paymentMode', labelKey: 'slip.showPaymentMode' },
  { key: 'upiQr', labelKey: 'slip.showUpiQr' },
  { key: 'note', labelKey: 'slip.showNote' },
];

/** Shared "show on receipt" toggles used by the slip editor and Settings. */
export function SlipVisibilityToggles({
  hideFlags,
  gstinVisible,
  onChangeHideFlag,
  onToggleGstin,
  hasUpiId,
  disabled = false,
}: SlipVisibilityTogglesProps) {
  return (
    <View style={styles.wrap}>
      {HIDDEN_FIELDS_BEFORE_GSTIN.map(({ key, labelKey }) => (
        <ToggleRow
          key={key}
          label={t(labelKey)}
          value={!hideFlags[key]}
          onChange={(visible) => onChangeHideFlag(key, !visible)}
          disabled={disabled}
        />
      ))}
      <ToggleRow
        label={t('slip.showGstin')}
        value={gstinVisible}
        onChange={onToggleGstin}
        disabled={disabled}
      />
      {HIDDEN_FIELDS_AFTER_GSTIN.map(({ key, labelKey }) => (
        <ToggleRow
          key={key}
          label={t(labelKey)}
          value={!hideFlags[key]}
          onChange={(visible) => onChangeHideFlag(key, !visible)}
          disabled={disabled}
        />
      ))}
      {!hideFlags.upiQr && !hasUpiId ? (
        <Text style={styles.hint}>{t('slip.upiMissingHint')}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 2,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
  },
});
