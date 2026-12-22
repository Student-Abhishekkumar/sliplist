import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { DateField } from '../components/DateField';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { TextField } from '../components/TextField';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { usePasteDraftStore } from '../store/usePasteDraftStore';
import { useTripStore } from '../store/useTripStore';
import { colors, spacing, textStyles } from '../theme';
import { isValidIsoDate, todayIso } from '../utils/date';
import { cleanName } from '../utils/text';

type Props = NativeStackScreenProps<TripsStackParamList, 'TripForm'>;

/**
 * Create or edit a trip's name and date. Edit mode also exposes delete.
 * With a `draftId` it edits the in-memory Paste-to-List draft instead of SQLite.
 */
export function TripFormScreen({ navigation, route }: Props) {
  useLanguage();

  const tripId = route.params?.tripId;
  const draftId = route.params?.draftId;
  const isDraft = Boolean(draftId);
  const isEdit = Boolean(tripId) && !isDraft;
  const isExistingMode = isEdit || isDraft;

  const activeTrip = useTripStore((state) => state.activeTrip);
  const detailLoading = useTripStore((state) => state.detailLoading);
  const saving = useTripStore((state) => state.saving);
  const error = useTripStore((state) => state.error);
  const loadTrip = useTripStore((state) => state.loadTrip);
  const createMarketSlip = useTripStore((state) => state.createMarketSlip);
  const updateTrip = useTripStore((state) => state.updateTrip);
  const deleteTrip = useTripStore((state) => state.deleteTrip);
  const clearError = useTripStore((state) => state.clearError);

  const draft = usePasteDraftStore((state) => state.draft);
  const updateDraftTrip = usePasteDraftStore((state) => state.updateDraftTrip);

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayIso());
  const [titleError, setTitleError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);

  const [initialized, setInitialized] = useState(!isExistingMode);
  const [requested, setRequested] = useState(false);
  const requestedRef = useRef(false);
  const submitLockRef = useRef(false);
  const header = useCollapsibleHeader();

  useEffect(() => {
    clearError();
  }, [clearError]);

  // Saved trip edit mode: make sure the trip is loaded if we arrived without it.
  useEffect(() => {
    if (!isEdit || !tripId || requestedRef.current) return;
    requestedRef.current = true;
    setRequested(true);
    if (activeTrip?.trip.id !== tripId) {
      void loadTrip(tripId);
    }
  }, [isEdit, tripId, activeTrip, loadTrip]);

  // Saved trip edit mode: prefill the form exactly once.
  useEffect(() => {
    if (!isEdit || initialized || !tripId) return;
    if (activeTrip?.trip.id !== tripId) return;
    setTitle(activeTrip.trip.title);
    setDate(activeTrip.trip.date);
    setInitialized(true);
  }, [isEdit, initialized, tripId, activeTrip]);

  // Draft mode: prefill from the in-memory draft once.
  useEffect(() => {
    if (!isDraft || initialized) return;
    if (!draft || draft.id !== draftId) return;
    setTitle(draft.targetTripId ? draft.targetTripTitle || draft.title : draft.title);
    setDate(draft.date);
    setInitialized(true);
  }, [isDraft, initialized, draft, draftId]);

  const handleSave = useCallback(async () => {
    if (submitLockRef.current) return;
    const cleanedTitle = cleanName(title);
    const titleValid = cleanedTitle.length > 0;
    const dateValid = isValidIsoDate(date);

    setTitleError(titleValid ? null : t('tripForm.titleRequired'));
    setDateError(dateValid ? null : t('tripForm.dateInvalid'));
    if (!titleValid || !dateValid) return;

    submitLockRef.current = true;
    try {
      if (isDraft && draftId) {
        if (!draft || draft.id !== draftId) return;
        updateDraftTrip(draftId, { title: cleanedTitle, date });
        navigation.goBack();
        return;
      }

      if (isEdit && tripId) {
        const ok = await updateTrip(tripId, { title: cleanedTitle, date });
        if (ok) navigation.goBack();
        return;
      }

      const trip = await createMarketSlip({ title: cleanedTitle, date }, t('paste.me'));
      if (trip) {
        navigation.replace('TripDetail', { tripId: trip.id });
      }
    } finally {
      submitLockRef.current = false;
    }
  }, [
    title,
    date,
    isDraft,
    draftId,
    draft,
    updateDraftTrip,
    isEdit,
    tripId,
    updateTrip,
    createMarketSlip,
    navigation,
  ]);

  const handleDelete = useCallback(() => {
    if (!tripId || isDraft) return;
    Alert.alert(t('tripForm.deleteConfirmTitle'), t('tripForm.deleteConfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('tripForm.delete'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const ok = await deleteTrip(tripId);
            if (ok) navigation.popToTop();
          })();
        },
      },
    ]);
  }, [tripId, isDraft, deleteTrip, navigation]);

  const handlePasteList = useCallback(() => {
    const cleanedTitle = cleanName(title);
    const validDate = isValidIsoDate(date) ? date : todayIso();
    navigation.navigate('PasteList', {
      initialDate: validDate,
      ...(cleanedTitle.length > 0 ? { initialTitle: cleanedTitle } : {}),
    });
  }, [title, date, navigation]);

  const handleScanList = useCallback(() => {
    const cleanedTitle = cleanName(title);
    const validDate = isValidIsoDate(date) ? date : todayIso();
    navigation.navigate('ScanList', {
      initialDate: validDate,
      ...(cleanedTitle.length > 0 ? { initialTitle: cleanedTitle } : {}),
    });
  }, [title, date, navigation]);

  const headerTitle = isDraft
    ? t('paste.editTripTitle')
    : isEdit
      ? t('tripForm.editTitle')
      : t('tripForm.newTitle');

  if (isDraft) {
    if (!draft || draft.id !== draftId) {
      return (
        <Screen>
          <ContentContainer>
            <ScreenHeader title={headerTitle} onBack={() => navigation.goBack()} />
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
    if (!initialized) {
      return (
        <Screen>
          <ContentContainer>
            <ScreenHeader title={headerTitle} onBack={() => navigation.goBack()} />
          </ContentContainer>
          <View style={styles.centered}>
            <ActivityIndicator color={colors.accent} size="large" />
          </View>
        </Screen>
      );
    }
  } else if (isEdit && !initialized) {
    const waiting = detailLoading || !requested;
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={headerTitle} onBack={() => navigation.goBack()} />
        </ContentContainer>
        {waiting ? (
          <View style={styles.centered}>
            <ActivityIndicator color={colors.accent} size="large" />
          </View>
        ) : (
          <View style={styles.stateWrap}>
            {error ? (
              <ErrorBanner
                message={error}
                onRetry={tripId ? () => void loadTrip(tripId) : undefined}
              />
            ) : null}
            <EmptyState
              icon="receipt-outline"
              title={t('tripDetail.notFoundTitle')}
              message={t('tripDetail.notFoundMessage')}
              actionLabel={t('trips.title')}
              actionIcon="home-outline"
              onAction={() => navigation.popToTop()}
              style={styles.centered}
            />
          </View>
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <CollapsibleHeader
        control={header}
        title={headerTitle}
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
            {error ? (
              <ErrorBanner message={error} onDismiss={clearError} />
            ) : null}

            <TextField
              label={t('tripForm.titleLabel')}
              placeholder={t('tripForm.titlePlaceholder')}
              value={title}
              onChangeText={(value) => {
                setTitle(value);
                if (titleError) setTitleError(null);
              }}
              error={titleError}
              autoFocus={!isExistingMode}
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={80}
              returnKeyType="done"
              onSubmitEditing={() => void handleSave()}
            />

            <DateField
              label={t('tripForm.dateLabel')}
              value={date}
              onChange={(iso) => {
                setDate(iso);
                if (dateError) setDateError(null);
              }}
              error={dateError}
            />

            {!isExistingMode ? (
              <View style={styles.pasteBlock}>
                <Button
                  label={t('paste.entry')}
                  variant="secondary"
                  icon="clipboard-outline"
                  onPress={handlePasteList}
                  disabled={saving}
                  testID="trip-paste-entry"
                />
                <Text style={styles.pasteHint}>{t('paste.entryHint')}</Text>
                <Button
                  label={t('scan.entry')}
                  variant="secondary"
                  icon="scan-outline"
                  onPress={handleScanList}
                  disabled={saving}
                  testID="trip-scan-entry"
                />
                <Text style={styles.pasteHint}>{t('scan.entryHint')}</Text>
              </View>
            ) : null}

            {isEdit && !isDraft ? (
              <Button
                label={t('tripForm.delete')}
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
            label={isExistingMode ? t('tripForm.update') : t('tripForm.save')}
            icon={isExistingMode ? 'checkmark' : 'add'}
            onPress={() => void handleSave()}
            loading={saving && !isDraft}
          />
        </BottomDock>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  form: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.xl,
  },
  pasteBlock: {
    gap: spacing.sm,
  },
  pasteHint: {
    ...textStyles.secondary,
    color: colors.textMuted,
  },
  deleteButton: {
    marginTop: spacing.xxl,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateWrap: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
});
