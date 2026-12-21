import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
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
import { colors, spacing } from '../theme';
import { isValidPhone } from '../utils/phone';
import { cleanName } from '../utils/text';

type Props = NativeStackScreenProps<TripsStackParamList, 'PersonForm'>;

/**
 * Add or edit a person inside a trip (name required, phone optional).
 * With a `draftId`, reads and writes the in-memory Paste-to-List draft instead.
 */
export function PersonFormScreen({ navigation, route }: Props) {
  useLanguage();

  const { tripId, personId, draftId } = route.params;
  const isDraft = Boolean(draftId);
  const isEdit = Boolean(personId);

  const activeTrip = useTripStore((state) => state.activeTrip);
  const detailLoading = useTripStore((state) => state.detailLoading);
  const saving = useTripStore((state) => state.saving);
  const error = useTripStore((state) => state.error);
  const loadTrip = useTripStore((state) => state.loadTrip);
  const addPerson = useTripStore((state) => state.addPerson);
  const updatePerson = useTripStore((state) => state.updatePerson);
  const clearError = useTripStore((state) => state.clearError);

  const draft = usePasteDraftStore((state) => state.draft);
  const addDraftPerson = usePasteDraftStore((state) => state.addDraftPerson);
  const updateDraftPerson = usePasteDraftStore((state) => state.updateDraftPerson);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(!isEdit);
  const [detailLoaded, setDetailLoaded] = useState(isDraft);
  const submitLockRef = useRef(false);
  const header = useCollapsibleHeader();

  useEffect(() => {
    clearError();
  }, [clearError]);

  const loadedTrip = !isDraft && activeTrip && activeTrip.trip.id === tripId ? activeTrip : null;
  const tripLoaded = loadedTrip !== null;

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

  const draftValid = !isDraft || (draft !== null && draft.id === draftId);
  const activeDraft = isDraft && draft && draft.id === draftId ? draft : null;
  const draftPerson =
    activeDraft && personId
      ? activeDraft.people.find((entry) => entry.id === personId)
      : undefined;
  const dbPerson =
    loadedTrip && personId
      ? loadedTrip.people.find((entry) => entry.id === personId)
      : undefined;
  const person = isDraft ? draftPerson : dbPerson;
  const tripTitle = activeDraft
    ? activeDraft.targetTripTitle || activeDraft.title
    : loadedTrip
      ? loadedTrip.trip.title
      : '';

  // Edit mode: prefill once the person is available (from the draft or SQLite).
  useEffect(() => {
    if (!isEdit || initialized || !personId) return;
    if (isDraft) {
      if (!draftPerson) return;
      setName(draftPerson.name);
      setPhone(draftPerson.phone ?? '');
      setInitialized(true);
      return;
    }
    if (!tripLoaded || !dbPerson) return;
    setName(dbPerson.name);
    setPhone(dbPerson.phone ?? '');
    setInitialized(true);
  }, [isEdit, initialized, personId, isDraft, draftPerson, tripLoaded, dbPerson]);

  const handleSave = useCallback(async () => {
    if (submitLockRef.current) return;
    const cleanedName = cleanName(name);
    const nameValid = cleanedName.length > 0;
    const phoneValid = isValidPhone(phone);

    setNameError(nameValid ? null : t('personForm.nameRequired'));
    setPhoneError(phoneValid ? null : t('personForm.phoneInvalid'));
    if (!nameValid || !phoneValid) return;

    const payload = {
      name: cleanedName,
      phone: phone.trim().length > 0 ? phone.trim() : null,
    };

    submitLockRef.current = true;
    try {
      if (isDraft && draftId) {
        const ok =
          isEdit && personId
            ? updateDraftPerson(draftId, personId, payload)
            : addDraftPerson(draftId, payload) !== null;
        if (ok) navigation.goBack();
        return;
      }

      if (!tripId) return;
      const ok =
        isEdit && personId
          ? await updatePerson(tripId, personId, payload)
          : await addPerson(tripId, payload);
      if (ok) navigation.goBack();
    } finally {
      submitLockRef.current = false;
    }
  }, [
    name,
    phone,
    isDraft,
    draftId,
    isEdit,
    personId,
    tripId,
    updateDraftPerson,
    addDraftPerson,
    updatePerson,
    addPerson,
    navigation,
  ]);

  const formTitle = isEdit ? t('personForm.editTitle') : t('personForm.addTitle');

  if (isDraft && !draftValid) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={formTitle} onBack={() => navigation.goBack()} />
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

  if (!isDraft && (!tripLoaded || !detailLoaded)) {
    const waiting = !detailLoaded || detailLoading || !error;
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={formTitle} onBack={() => navigation.goBack()} />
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

  if (isEdit && !initialized && !person) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={formTitle} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <EmptyState
          icon="person-outline"
          title={t('personForm.notFoundTitle')}
          message={t('personForm.notFoundMessage')}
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
          <ScreenHeader title={formTitle} onBack={() => navigation.goBack()} />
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
        title={formTitle}
        subtitle={tripTitle}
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
              label={t('personForm.nameLabel')}
              placeholder={t('personForm.namePlaceholder')}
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
              onSubmitEditing={() => void handleSave()}
            />

            <TextField
              label={t('personForm.phoneLabel')}
              placeholder={t('personForm.phonePlaceholder')}
              value={phone}
              onChangeText={(value) => {
                setPhone(value);
                if (phoneError) setPhoneError(null);
              }}
              error={phoneError}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              maxLength={24}
              returnKeyType="done"
              onSubmitEditing={() => void handleSave()}
            />
          </ContentContainer>
        </ScrollView>

        <BottomDock>
          <Button
            label={isEdit ? t('personForm.update') : t('personForm.save')}
            icon={isEdit ? 'checkmark' : 'person-add-outline'}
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
});
