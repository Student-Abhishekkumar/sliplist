import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import type { ShoppingItem } from '../repositories';
import { spacing } from '../theme';
import {
  MAX_PRICE_INTEGER_DIGITS,
  MAX_PRICE_PAISE,
  formatPaise,
  paiseToInput,
  parseRupeesToPaise,
  rateToTotalPaise,
  totalToRatePaise,
} from '../utils/money';
import { formatQtyWithUnit } from '../utils/quantity';
import { Chip } from './Chip';
import { NumericKeypadModal } from './NumericKeypadModal';

type PriceMode = 'total' | 'rate';

interface PriceEntryModalProps {
  visible: boolean;
  item: ShoppingItem | null;
  loading?: boolean;
  onCancel: () => void;
  /** Called with the final total price for the whole merged line, in paise. */
  onSubmit: (pricePaise: number) => void;
}

/**
 * Price entry for one merged shopping line. The user can type either the
 * total price for the line or a per-unit rate; a live preview always shows the
 * resulting line total before saving.
 */
export function PriceEntryModal({
  visible,
  item,
  loading = false,
  onCancel,
  onSubmit,
}: PriceEntryModalProps) {
  const [mode, setMode] = useState<PriceMode>('total');
  const [input, setInput] = useState('');

  const itemId = item?.id;
  const itemPrice = item?.pricePaise;

  useEffect(() => {
    if (!visible) return;
    setMode('total');
    setInput(paiseToInput(itemPrice ?? 0));
  }, [visible, itemId, itemPrice]);

  if (!item) return null;

  const qtyMilli = item.totalQtyMilli;
  const qtyLabel = formatQtyWithUnit(qtyMilli, item.unit);
  const parsed = parseRupeesToPaise(input);
  const computedTotal =
    parsed === null ? null : mode === 'total' ? parsed : qtyMilli > 0 ? rateToTotalPaise(parsed, qtyMilli) : null;
  const canSubmit = parsed !== null && computedTotal !== null && computedTotal <= MAX_PRICE_PAISE;

  const previewText =
    parsed === null || computedTotal === null
      ? t('shopping.priceEmptyPreview')
      : mode === 'total'
        ? t('shopping.pricePreviewTotal', { amount: formatPaise(computedTotal) })
        : t('shopping.pricePreviewRate', {
            rate: formatPaise(parsed),
            unit: item.unit,
            amount: formatPaise(computedTotal),
          });

  const switchMode = (nextMode: PriceMode) => {
    if (nextMode === mode) return;
    const current = parseRupeesToPaise(input);
    if (current !== null && qtyMilli > 0) {
      const converted =
        nextMode === 'rate'
          ? totalToRatePaise(current, qtyMilli)
          : rateToTotalPaise(current, qtyMilli);
      // If the converted value cannot be represented in the keypad's input
      // range, clear it so the user can enter a fresh value instead of being
      // stuck with an unparseable field.
      setInput(converted > MAX_PRICE_PAISE ? '' : paiseToInput(converted));
    }
    setMode(nextMode);
  };

  const handleDone = (raw: string) => {
    const amount = parseRupeesToPaise(raw);
    if (amount === null || qtyMilli <= 0) return;
    const finalPaise = mode === 'total' ? amount : rateToTotalPaise(amount, qtyMilli);
    if (finalPaise > MAX_PRICE_PAISE) return;
    onSubmit(finalPaise);
  };

  return (
    <NumericKeypadModal
      visible={visible}
      title={t('shopping.priceTitle', { name: item.name })}
      hint={t('shopping.priceQtyHint', { qty: qtyLabel })}
      value={input}
      onChangeValue={setInput}
      prefix="₹"
      suffix={mode === 'rate' ? `/${item.unit}` : undefined}
      allowDecimal
      maxDecimals={2}
      maxIntegerDigits={MAX_PRICE_INTEGER_DIGITS}
      canSubmit={canSubmit}
      loading={loading}
      previewText={previewText}
      topContent={
        <View style={styles.modeRow}>
          <Chip
            label={t('shopping.priceModeTotal')}
            selected={mode === 'total'}
            onPress={() => switchMode('total')}
          />
          <Chip
            label={t('shopping.priceModeRate')}
            selected={mode === 'rate'}
            onPress={() => switchMode('rate')}
          />
        </View>
      }
      onCancel={onCancel}
      onSubmit={handleDone}
    />
  );
}

const styles = StyleSheet.create({
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
