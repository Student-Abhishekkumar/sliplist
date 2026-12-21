import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { t } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { usePasteDraftStore } from '../store/usePasteDraftStore';
import { useTripStore } from '../store/useTripStore';
import { colors, radius, spacing, textStyles } from '../theme';
import {
  DEFAULT_UNIT,
  UNITS,
  formatQtyMilli,
  parseQtyToMilli,
  type Unit,
} from '../utils/quantity';
import { cleanName } from '../utils/text';

type Props = NativeStackScreenProps<TripsStackParamList, 'ItemForm'>;

/**
 * Add or edit one item inside a person's box: name, qty, unit chips, note.
 * With a `draftId`, reads and writes the in-memory Paste-to-List draft instead.
 */
export function ItemFormScreen({ navigation, route }: Props) {
  useLanguage();

  const { tripId, draftId, personId, itemId } = route.params;
  const isDraft = Boolean(draftId);
  const isEdit = Boolean(itemId);

  const activeTrip = useTripStore((state) => state.activeTrip);
  const detailLoading = useTripStore((state) => state.detailLoading);
  const saving = useTripStore((state) => state.saving);
  const error = useTripStore((state) => state.error);
  const loadTrip = useTripStore((state) => state.loadTrip);
  const addItem = useTripStore((state) => state.addItem);
  const updateItem = useTripStore((state) => state.updateItem);
  const clearError = useTripStore((state) => state.clearError);

  const draft = usePasteDraftStore((state) => state.draft);
  const addDraftItem = usePasteDraftStore((state) => state.addDraftItem);
  const updateDraftItem = usePasteDraftStore((state) => state.updateDraftItem);

  const [name, setName] = useState('');
  const [qtyInput, setQtyInput] = useState('');
  const [selectedUnit, setSelectedUnit] = useState<Unit>(DEFAULT_UNIT);
  const [note, setNote] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [qtyError, setQtyError] = useState<string | null>(null);
  const [keypadVisible, setKeypadVisible] = useState(false);
  const [initialized, setInitialized] = useState(!isEdit);
  const [detailLoaded, setDetailLoaded] = useState(isDraft);
  const submitLockRef = useRef(false);
  const header = useCollapsibleHeader();

  const draftValid = !isDraft || (draft !== null && draft.id === draftId);
  const activeDraft = isDraft && draft && draft.id === draftId ? draft : null;
  const draftPerson = activeDraft
    ? activeDraft.people.find((entry) => entry.id === personId)
    : undefined;
  const draftItem = draftPerson?.items.find((entry) => entry.id === itemId);

  const detail = !isDraft && activeTrip && activeTrip.trip.id === tripId ? activeTrip : null;
  const dbPerson = detail?.people.find((entry) => entry.id === personId);
  const dbItem = dbPerson?.items.find((entry) => entry.id === itemId);

  const person = isDraft ? draftPerson : dbPerson;
  const item = isDraft ? draftItem : dbItem;

  useEffect(() => {
    clearError();
  }, [clearError]);

  useEffect(() => {
    if (isDraft || !tripId) {
      setDetailLoaded(true);
      return;
    }
    let active = true;
    setDetailLoaded(false);
    void loadTrip(tripId).finally(() => {
      if (active) setDetailLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [isDraft, loadTrip, tripId]);

  // Edit mode: prefill once from the draft or the loaded trip.
  useEffect(() => {
    if (!isEdit || initialized || !item) return;
    setName(item.name);
    setQtyInput(formatQtyMilli(item.qtyMilli));
    setSelectedUnit(item.unit);
    setNote(item.note ?? '');
    setInitialized(true);
  }, [isEdit, initialized, item]);

  const openKeypad = useCallback(() => {
    Keyboard.dismiss();
    setKeypadVisible(true);
  }, []);

  const handleQtySubmit = useCallback((value: string) => {
    // Normalise a trailing decimal point ("2." -> "2") before storing the input.
    let normalized = value.endsWith('.') ? value.slice(0, -1) : value;
    if (normalized === '') normalized = '0';
    setQtyInput(normalized);
    setQtyError(null);
    setKeypadVisible(false);
  }, []);

  const handleSave = useCallback(async () => {
    if (submitLockRef.current) return;
    const cleanedName = cleanName(name);
    const nameValid = cleanedName.length > 0;
    const milli = parseQtyToMilli(qtyInput);
    const qtyValid = milli !== null && milli > 0;

    setNameError(nameValid ? null : t('itemForm.nameRequired'));
    setQtyError(qtyValid ? null : t('itemForm.qtyRequired'));
    if (!nameValid || !qtyValid || milli === null) return;

    const cleanedNote = note.trim();
    const payload = {
      name: cleanedName,
      qtyMilli: milli,
      unit: selectedUnit,
      note: cleanedNote.length > 0 ? cleanedNote : null,
    };

    submitLockRef.current = true;
    try {
      if (isDraft && draftId) {
        const ok =
          isEdit && itemId
            ? updateDraftItem(draftId, itemId, payload)
            : addDraftItem(draftId, personId, payload) !== null;
        if (ok) navigation.goBack();
        return;
      }

      if (!tripId) return;
      const ok =
        isEdit && itemId
          ? await updateItem(tripId, itemId, payload)
          : await addItem(tripId, personId, payload);
      if (ok) navigation.goBack();
    } finally {
      submitLockRef.current = false;
    }
  }, [
    name,
    qtyInput,
    note,
    selectedUnit,
    isDraft,
    draftId,
    isEdit,
    itemId,
    personId,
    tripId,
    updateDraftItem,
    addDraftItem,
    updateItem,
    addItem,
    navigation,
  ]);

  const title = isEdit ? t('itemForm.editTitle') : t('itemForm.addTitle');

  if (isDraft && !draftValid) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={title} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <EmptyState
          icon="document-text-outline"
          title={t('paste.draftNotFoundTitle')}
          message={t('paste.draftNotFoundMessage')}
          actionLabel={t('common.back')}
          actionIcon="arrow-back-outline"
          onAction={() => navigation.goBack()}
          style={styles.centered}
        />
      </Screen>
    );
  }

  if (!isDraft && (!detail || !detailLoaded)) {
    const waiting = !detailLoaded || detailLoading || !error;
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={title} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <View style={styles.centered}>
          {waiting ? (
            <ActivityIndicator color={colors.accent} size="large" />
          ) : (
            <ErrorBanner
              message={error ?? t('errors.generic')}
              onRetry={tripId ? () => void loadTrip(tripId) : undefined}
            />
          )}
        </View>
      </Screen>
    );
  }

  if (!person) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={title} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <EmptyState
          icon="person-outline"
          title={t('itemForm.personNotFoundTitle')}
          message={t('itemForm.personNotFoundMessage')}
          actionLabel={t('tripDetail.title')}
          actionIcon="arrow-back-outline"
          onAction={() => navigation.goBack()}
          style={styles.centered}
        />
      </Screen>
    );
  }

  if (isEdit && !item) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={title} subtitle={person.name} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <EmptyState
          icon="cart-outline"
          title={t('itemForm.notFoundTitle')}
          message={t('itemForm.notFoundMessage')}
          actionLabel={t('tripDetail.title')}
          actionIcon="arrow-back-outline"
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
          <ScreenHeader title={title} subtitle={person.name} onBack={() => navigation.goBack()} />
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
        subtitle={person.name}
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

            <TextField
              label={t('itemForm.nameLabel')}
              placeholder={t('itemForm.namePlaceholder')}
              value={name}
              onChangeText={(value) => {
                setName(value);
                if (nameError) setNameError(null);
              }}
              error={nameError}
              autoFocus={!isEdit}
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={80}
              returnKeyType="done"
              onSubmitEditing={() => openKeypad()}
            />

            <View>
              <Text style={styles.fieldLabel}>{t('itemForm.qtyLabel')}</Text>
              <Pressable
                onPress={openKeypad}
                accessibilityRole="button"
                accessibilityLabel={`${t('itemForm.qtyLabel')}: ${
                  qtyInput ? `${qtyInput} ${selectedUnit}` : t('itemForm.qtyPlaceholder')
                }`}
                style={({ pressed }) => [
                  styles.qtyField,
                  pressed && styles.qtyFieldPressed,
                  qtyError ? styles.qtyFieldError : null,
                ]}
              >
                <Ionicons name="keypad-outline" size={20} color={colors.accent} />
                <Text
                  style={[styles.qtyValue, qtyInput.length === 0 && styles.qtyPlaceholder]}
                  numberOfLines={1}
                >
                  {qtyInput.length > 0 ? qtyInput : t('itemForm.qtyPlaceholder')}
                </Text>
                {qtyInput.length > 0 ? <Text style={styles.qtySuffix}>{selectedUnit}</Text> : null}
                <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
              </Pressable>
              {qtyError ? (
                <Text style={styles.fieldError} accessibilityLiveRegion="polite">
                  {qtyError}
                </Text>
              ) : null}
            </View>

            <View>
              <Text style={styles.fieldLabel}>{t('itemForm.unitLabel')}</Text>
              <View style={styles.unitWrap}>
                {UNITS.map((unit) => (
                  <Chip
                    key={unit}
                    label={unit}
                    selected={unit === selectedUnit}
                    onPress={() => setSelectedUnit(unit)}
                  />
                ))}
              </View>
            </View>

            <TextField
              label={t('itemForm.noteLabel')}
              placeholder={t('itemForm.notePlaceholder')}
              value={note}
              onChangeText={setNote}
              autoCapitalize="sentences"
              maxLength={200}
              returnKeyType="done"
              onSubmitEditing={() => void handleSave()}
            />
          </ContentContainer>
        </ScrollView>

        <BottomDock>
          <Button
            label={isEdit ? t('itemForm.update') : t('itemForm.save')}
            icon={isEdit ? 'checkmark' : 'add'}
            onPress={() => void handleSave()}
            loading={saving && !isDraft}
          />
        </BottomDock>
      </KeyboardAvoidingView>

      <NumericKeypadModal
        visible={keypadVisible}
        title={t('itemForm.qtyTitle')}
        hint={t('itemForm.qtyHint')}
        initialValue={qtyInput}
        suffix={selectedUnit}
        allowDecimal
        maxDecimals={3}
        onCancel={() => setKeypadVisible(false)}
        onSubmit={handleQtySubmit}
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
  qtyField: {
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
  qtyFieldPressed: {
    backgroundColor: colors.backgroundElevated,
    borderColor: colors.accentBorder,
  },
  qtyFieldError: {
    borderColor: colors.danger,
  },
  qtyValue: {
    flex: 1,
    minWidth: 0,
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  qtyPlaceholder: {
    color: colors.textMuted,
    fontSize: 16,
    fontWeight: '500',
  },
  qtySuffix: {
    color: colors.accent,
    fontSize: 16,
    fontWeight: '700',
  },
  fieldError: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.xs + 2,
  },
  unitWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
