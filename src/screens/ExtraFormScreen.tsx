import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { NumericKeypadModal } from '../components/NumericKeypadModal';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { TextField } from '../components/TextField';
import { useLanguage } from '../hooks/useLanguage';
import { t, type TranslationKey } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { useShoppingStore } from '../store/useShoppingStore';
import { colors, radius, spacing, textStyles } from '../theme';
import {
  MAX_PRICE_DECIMALS,
  MAX_PRICE_INTEGER_DIGITS,
  formatSignedPaise,
  paiseToInput,
  parseRupeesToPaise,
} from '../utils/money';
import { cleanName } from '../utils/text';

type Props = NativeStackScreenProps<TripsStackParamList, 'ExtraForm'>;
type ExtraKind = 'charge' | 'discount';

const PRESETS: ReadonlyArray<{ key: TranslationKey; kind: ExtraKind }> = [
  { key: 'extras.presetDelivery', kind: 'charge' },
  { key: 'extras.presetBag', kind: 'charge' },
  { key: 'extras.presetPackaging', kind: 'charge' },
  { key: 'extras.presetGst', kind: 'charge' },
  { key: 'extras.presetDiscount', kind: 'discount' },
];

/** Add or edit one extra charge/discount for a trip. */
export function ExtraFormScreen({ navigation, route }: Props) {
  useLanguage();

  const { tripId, extraId } = route.params;
  const isEdit = Boolean(extraId);

  const data = useShoppingStore((state) => state.data);
  const loading = useShoppingStore((state) => state.loading);
  const saving = useShoppingStore((state) => state.saving);
  const error = useShoppingStore((state) => state.error);
  const loadShopping = useShoppingStore((state) => state.loadShopping);
  const addExtra = useShoppingStore((state) => state.addExtra);
  const updateExtra = useShoppingStore((state) => state.updateExtra);
  const deleteExtra = useShoppingStore((state) => state.deleteExtra);
  const clearError = useShoppingStore((state) => state.clearError);

  const [kind, setKind] = useState<ExtraKind>('charge');
  const [label, setLabel] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [labelError, setLabelError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [keypadVisible, setKeypadVisible] = useState(false);
  const [amountBeforeEdit, setAmountBeforeEdit] = useState('');
  const [initialized, setInitialized] = useState(!isEdit);
  const submitLockRef = useRef(false);
  const header = useCollapsibleHeader();

  const shopping = data?.trip.id === tripId ? data : null;
  const extra = extraId ? shopping?.extras.find((entry) => entry.id === extraId) : undefined;

  useEffect(() => {
    clearError();
  }, [clearError]);

  useEffect(() => {
    if (!shopping) void loadShopping(tripId);
  }, [shopping, loadShopping, tripId]);

  // Edit mode: prefill once from the loaded shopping data.
  useEffect(() => {
    if (!isEdit || initialized || !extra) return;
    setKind(extra.amountPaise < 0 ? 'discount' : 'charge');
    setLabel(extra.label);
    setAmountInput(paiseToInput(Math.abs(extra.amountPaise)));
    setInitialized(true);
  }, [isEdit, initialized, extra]);

  const openAmountKeypad = useCallback(() => {
    Keyboard.dismiss();
    setAmountBeforeEdit(amountInput);
    setKeypadVisible(true);
  }, [amountInput]);

  const cancelAmountKeypad = useCallback(() => {
    setAmountInput(amountBeforeEdit);
    setKeypadVisible(false);
  }, [amountBeforeEdit]);

  const parsedAmount = parseRupeesToPaise(amountInput);
  const keypadPreview =
    parsedAmount !== null && parsedAmount > 0
      ? formatSignedPaise(kind === 'charge' ? parsedAmount : -parsedAmount)
      : null;
  const keypadCanSubmit = parsedAmount !== null && parsedAmount > 0;

  const handleAmountDone = useCallback((raw: string) => {
    const parsed = parseRupeesToPaise(raw);
    if (parsed === null || parsed <= 0) return;
    setAmountInput(paiseToInput(parsed));
    setAmountError(null);
    setKeypadVisible(false);
  }, []);

  const handleSave = useCallback(async () => {
    if (submitLockRef.current) return;
    const cleanedLabel = cleanName(label);
    const labelValid = cleanedLabel.length > 0;
    const amount = parseRupeesToPaise(amountInput);
    const amountValid = amount !== null && amount > 0;

    setLabelError(labelValid ? null : t('extras.labelRequired'));
    setAmountError(amountValid ? null : t('extras.amountRequired'));
    if (!labelValid || !amountValid || amount === null) return;

    const signedAmount = kind === 'charge' ? amount : -amount;
    const payload = { label: cleanedLabel, amountPaise: signedAmount };

    submitLockRef.current = true;
    try {
      const ok =
        isEdit && extraId
          ? await updateExtra(tripId, extraId, payload)
          : await addExtra(tripId, payload);
      if (ok) navigation.goBack();
    } finally {
      submitLockRef.current = false;
    }
  }, [label, amountInput, kind, isEdit, extraId, tripId, updateExtra, addExtra, navigation]);

  const handleDelete = useCallback(() => {
    if (!extraId) return;
    Alert.alert(
      t('extras.deleteConfirmTitle'),
      t('extras.deleteConfirmMessage', { label: extra?.label ?? label }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const ok = await deleteExtra(tripId, extraId);
              if (ok) navigation.goBack();
            })();
          },
        },
      ],
    );
  }, [extraId, extra, label, deleteExtra, tripId, navigation]);

  const title = isEdit ? t('extras.editTitle') : t('extras.addTitle');

  if (!shopping) {
    const waiting = loading || !error;
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={title} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <View style={styles.centered}>
          {waiting ? (
            <ActivityIndicator color={colors.accent} size="large" />
          ) : (
            <ErrorBanner message={error ?? t('errors.generic')} onRetry={() => void loadShopping(tripId)} />
          )}
        </View>
      </Screen>
    );
  }

  if (isEdit && !extra) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={title} subtitle={shopping.trip.title} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <EmptyState
          icon="pricetags-outline"
          title={t('extras.notFoundTitle')}
          message={t('extras.notFoundMessage')}
          actionLabel={t('common.back')}
          onAction={() => navigation.goBack()}
          style={styles.centered}
        />
      </Screen>
    );
  }

  if (isEdit && !initialized) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={title} subtitle={shopping.trip.title} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <View style={styles.centered}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <CollapsibleHeader
        control={header}
        title={title}
        subtitle={shopping.trip.title}
        onBack={() => navigation.goBack()}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onScroll={header.onScroll}
          scrollEventThrottle={16}
        >
          <ContentContainer style={styles.form}>
            {error ? <ErrorBanner message={error} onDismiss={clearError} /> : null}

            <View>
              <Text style={styles.fieldLabel}>{t('extras.title')}</Text>
              <View style={styles.kindRow}>
                <Chip
                  label={t('extras.charge')}
                  icon="add-circle-outline"
                  selected={kind === 'charge'}
                  onPress={() => setKind('charge')}
                />
                <Chip
                  label={t('extras.discount')}
                  icon="remove-circle-outline"
                  selected={kind === 'discount'}
                  onPress={() => setKind('discount')}
                />
              </View>
            </View>

            <View>
              <TextField
                label={t('extras.labelLabel')}
                placeholder={t('extras.labelPlaceholder')}
                value={label}
                onChangeText={(value) => {
                  setLabel(value);
                  if (labelError) setLabelError(null);
                }}
                error={labelError}
                autoFocus={!isEdit}
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={80}
                returnKeyType="done"
                onSubmitEditing={() => openAmountKeypad()}
              />
              <View style={styles.presetWrap}>
                {PRESETS.map((preset) => (
                  <Chip
                    key={preset.key}
                    label={t(preset.key)}
                    selected={false}
                    onPress={() => {
                      setKind(preset.kind);
                      setLabel(t(preset.key));
                      if (labelError) setLabelError(null);
                    }}
                  />
                ))}
              </View>
            </View>

            <View>
              <Text style={styles.fieldLabel}>{t('extras.amountLabel')}</Text>
              <Pressable
                onPress={openAmountKeypad}
                accessibilityRole="button"
                accessibilityLabel={`${t('extras.amountLabel')}: ${
                  amountInput ? `₹${amountInput}` : t('extras.amountPlaceholder')
                }`}
                style={({ pressed }) => [
                  styles.amountField,
                  pressed && styles.amountFieldPressed,
                  amountError ? styles.amountFieldError : null,
                ]}
              >
                <Ionicons name="keypad-outline" size={20} color={colors.accent} />
                {amountInput ? <Text style={styles.amountPrefix}>₹</Text> : null}
                <Text
                  style={[styles.amountValue, amountInput.length === 0 && styles.amountPlaceholder]}
                  numberOfLines={1}
                >
                  {amountInput.length > 0 ? amountInput : t('extras.amountPlaceholder')}
                </Text>
                <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
              </Pressable>
              {amountError ? (
                <Text style={styles.fieldError} accessibilityLiveRegion="polite">
                  {amountError}
                </Text>
              ) : (
                <Text style={styles.amountHint}>
                  {kind === 'charge' ? t('extras.amountHintCharge') : t('extras.amountHintDiscount')}
                </Text>
              )}
            </View>

            {isEdit ? (
              <Button
                label={t('extras.delete')}
                variant="danger"
                icon="trash-outline"
                onPress={handleDelete}
                disabled={saving}
                style={styles.deleteButton}
              />
            ) : null}
          </ContentContainer>
        </ScrollView>

        <BottomDock>
          <Button
            label={isEdit ? t('extras.update') : t('extras.save')}
            icon={isEdit ? 'checkmark' : 'add'}
            onPress={() => void handleSave()}
            loading={saving}
          />
        </BottomDock>
      </KeyboardAvoidingView>

      <NumericKeypadModal
        visible={keypadVisible}
        title={t('extras.amountTitle')}
        hint={
          kind === 'charge' ? t('extras.amountHintCharge') : t('extras.amountHintDiscount')
        }
        value={amountInput}
        onChangeValue={(value) => {
          setAmountInput(value);
          if (amountError) setAmountError(null);
        }}
        prefix="₹"
        allowDecimal
        maxDecimals={MAX_PRICE_DECIMALS}
        maxIntegerDigits={MAX_PRICE_INTEGER_DIGITS}
        canSubmit={keypadCanSubmit}
        previewText={keypadPreview}
        onCancel={cancelAmountKeypad}
        onSubmit={handleAmountDone}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  form: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.xl,
  },
  fieldLabel: {
    ...textStyles.label,
    marginBottom: spacing.sm,
  },
  kindRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  presetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  amountField: {
    minHeight: 56,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  amountFieldPressed: {
    backgroundColor: colors.backgroundElevated,
    borderColor: colors.accentBorder,
  },
  amountFieldError: {
    borderColor: colors.danger,
  },
  amountPrefix: {
    color: colors.accent,
    fontSize: 20,
    fontWeight: '700',
  },
  amountValue: {
    flex: 1,
    minWidth: 0,
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  amountPlaceholder: {
    color: colors.textMuted,
    fontSize: 16,
    fontWeight: '500',
  },
  fieldError: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.xs + 2,
  },
  amountHint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.xs + 2,
  },
  deleteButton: {
    marginTop: spacing.lg,
  },
});
