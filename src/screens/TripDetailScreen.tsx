import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../components/Badge';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { IconButton } from '../components/IconButton';
import { PasteUnassignedCard } from '../components/PastePreview';
import { PersonCard } from '../components/PersonCard';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import type { Item } from '../db/models';
import { useLanguage } from '../hooks/useLanguage';
import { t, tCount } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import type { PersonWithItems } from '../repositories';
import { usePasteDraftStore, type DraftPerson } from '../store/usePasteDraftStore';
import { selectIsBusy, useTripStore } from '../store/useTripStore';
import { colors, notebook, spacing, textStyles } from '../theme';
import { formatDisplayDate, titleIncludesDate } from '../utils/date';

type Props = NativeStackScreenProps<TripsStackParamList, 'TripDetail'>;

/** Adapt an in-memory draft person to the card's display shape (no persistence). */
function draftPersonToCard(tripId: string, person: DraftPerson): PersonWithItems {
  return {
    id: person.id,
    tripId,
    name: person.name,
    phone: person.phone,
    sortOrder: 0,
    createdAt: '',
    items: person.items.map((item, index) => ({
      id: item.id,
      personId: person.id,
      groupId: '',
      name: item.name,
      qtyMilli: item.qtyMilli,
      unit: item.unit,
      note: item.note,
      sortOrder: index,
      createdAt: '',
    })),
  };
}

/**
 * People and their item boxes for one trip, with bottom actions in thumb reach.
 * With a `draftId` it reviews a Paste-to-List draft in memory; nothing is saved
 * until the user taps "Save list".
 */
export function TripDetailScreen({ navigation, route }: Props) {
  useLanguage();

  const draftId = route.params?.draftId;
  const tripId = route.params?.tripId;
  const isDraft = Boolean(draftId);

  const activeTrip = useTripStore((state) => state.activeTrip);
  const detailLoading = useTripStore((state) => state.detailLoading);
  const saving = useTripStore((state) => state.saving);
  const busy = useTripStore(selectIsBusy);
  const error = useTripStore((state) => state.error);
  const loadTrip = useTripStore((state) => state.loadTrip);
  const saveNewDraft = useTripStore((state) => state.saveNewDraft);
  const saveDraftAdditions = useTripStore((state) => state.saveDraftAdditions);
  const setTripStatus = useTripStore((state) => state.setTripStatus);
  const deletePerson = useTripStore((state) => state.deletePerson);
  const deleteItem = useTripStore((state) => state.deleteItem);
  const clearError = useTripStore((state) => state.clearError);

  const draft = usePasteDraftStore((state) => state.draft);
  const clearDraft = usePasteDraftStore((state) => state.clearDraft);
  const deleteDraftPerson = usePasteDraftStore((state) => state.deleteDraftPerson);
  const deleteDraftItem = usePasteDraftStore((state) => state.deleteDraftItem);

  const skipDiscardRef = useRef(false);
  const header = useCollapsibleHeader();

  useFocusEffect(
    useCallback(() => {
      clearError();
      if (!isDraft && tripId) void loadTrip(tripId);
    }, [clearError, isDraft, tripId, loadTrip]),
  );

  // Draft review: intercept back (header, hardware button, swipe) and confirm
  // before throwing away the in-memory draft.
  useEffect(() => {
    if (!isDraft) return;
    return navigation.addListener('beforeRemove', (event) => {
      if (skipDiscardRef.current) return;
      const current = usePasteDraftStore.getState().draft;
      if (!current || current.id !== draftId) return;
      event.preventDefault();
      Alert.alert(t('paste.discardTitle'), t('paste.discardMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('paste.discard'),
          style: 'destructive',
          onPress: () => {
            skipDiscardRef.current = true;
            clearDraft();
            navigation.dispatch(event.data.action);
          },
        },
      ]);
    });
  }, [isDraft, draftId, navigation, clearDraft]);

  if (isDraft) {
    if (!draftId || !draft || draft.id !== draftId) {
      return (
        <Screen>
          <ContentContainer>
            <ScreenHeader
              title={t('tripDetail.title')}
              onBack={() => navigation.goBack()}
            />
          </ContentContainer>
          <EmptyState
            icon="document-text-outline"
            title={t('paste.draftNotFoundTitle')}
            message={t('paste.draftNotFoundMessage')}
            actionLabel={t('common.back')}
            onAction={() => navigation.goBack()}
            style={styles.centered}
          />
        </Screen>
      );
    }

    const totalDraftItems = draft.people.reduce((sum, person) => sum + person.items.length, 0);
    const lowConfidenceCount = draft.people.reduce(
      (sum, person) =>
        sum + person.items.filter((item) => item.confidence === 'low').length,
      0,
    );
    const statsLine = `${tCount('trips.peopleCount', draft.people.length)} · ${tCount(
      'trips.itemCount',
      totalDraftItems,
    )}`;
    const draftRef = draft.targetTripId ?? draft.id;

    const handleAddDraftPerson = () => {
      navigation.navigate('PersonForm', { draftId });
    };

    const confirmDeleteDraftPerson = (person: DraftPerson) => {
      Alert.alert(
        t('tripDetail.deletePersonTitle', { name: person.name }),
        t('paste.deletePersonMessage'),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('common.delete'),
            style: 'destructive',
            onPress: () => deleteDraftPerson(draftId, person.id),
          },
        ],
      );
    };

    const confirmDeleteDraftItem = (person: DraftPerson, item: Item) => {
      Alert.alert(
        t('tripDetail.deleteItemTitle'),
        t('tripDetail.deleteItemMessage', { name: item.name, person: person.name }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('common.delete'),
            style: 'destructive',
            onPress: () => deleteDraftItem(draftId, item.id),
          },
        ],
      );
    };

    const handleConfirmDraft = async () => {
      if (totalDraftItems === 0 || saving) return;
      const people = draft.people.map((person) => ({
        name: person.name,
        phone: person.phone,
        items: person.items.map((item) => ({
          name: item.name,
          qtyMilli: item.qtyMilli,
          unit: item.unit,
          note: item.note,
        })),
      }));

      let savedTripId: string;
      if (draft.targetTripId) {
        const ok = await saveDraftAdditions(draft.targetTripId, people);
        if (!ok) return;
        savedTripId = draft.targetTripId;
      } else {
        const created = await saveNewDraft({
          title: draft.title,
          date: draft.date,
          people,
        });
        if (!created) return;
        savedTripId = created.id;
      }

      skipDiscardRef.current = true;
      clearDraft();
      navigation.reset({
        index: 1,
        routes: [
          { name: 'TripList' },
          { name: 'TripDetail', params: { tripId: savedTripId } },
        ],
      });
    };

    return (
      <Screen>
        <CollapsibleHeader
          control={header}
          title={draft.title}
          subtitle={
            titleIncludesDate(draft.title, draft.date)
              ? undefined
              : formatDisplayDate(draft.date)
          }
          onBack={() => navigation.goBack()}
          right={
            draft.targetTripId ? undefined : (
              <IconButton
                icon="pencil-outline"
                onPress={() => navigation.navigate('TripForm', { draftId })}
                accessibilityLabel={t('paste.editTripTitle')}
                variant="surface"
              />
            )
          }
        />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          onScroll={header.onScroll}
          scrollEventThrottle={16}
        >
          <ContentContainer style={styles.content}>
            <View style={styles.metaRow}>
              <Badge label={t('paste.reviewBadge')} tone="warning" />
              <Text style={styles.statsText}>{statsLine}</Text>
            </View>

            {error ? <ErrorBanner message={error} onDismiss={clearError} /> : null}

            <Card style={styles.reviewCard}>
              <View style={styles.reviewRow}>
                <Ionicons name="eye-outline" size={20} color={colors.accent} />
                <Text style={styles.reviewText}>
                  {draft.targetTripId
                    ? t('paste.existingReviewBanner', {
                        title: draft.targetTripTitle || draft.title,
                      })
                    : t('paste.reviewBanner')}
                </Text>
              </View>
              {lowConfidenceCount > 0 ? (
                <View style={styles.reviewRow}>
                  <Ionicons name="alert-circle-outline" size={20} color={colors.warning} />
                  <Text style={[styles.reviewText, styles.reviewWarning]}>
                    {tCount('paste.lowConfidenceReview', lowConfidenceCount)}
                  </Text>
                </View>
              ) : null}
            </Card>

            {draft.scanPages && draft.scanPages.length > 0 ? (
              <Card style={styles.scanPagesCard}>
                <View style={styles.scanPagesHeader}>
                  <Ionicons name="images-outline" size={20} color={colors.accent} />
                  <Text style={styles.scanPagesTitle}>{t('scan.sourceHeading')}</Text>
                </View>
                <Text style={styles.scanPagesHint}>{t('scan.sourcePagesHint')}</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.scanPagesRow}
                >
                  {draft.scanPages.map((page, index) => (
                    <View key={page.id} style={styles.scanPage}>
                      <Image
                        source={{ uri: page.uri }}
                        style={styles.scanPageImage}
                        resizeMode="cover"
                        accessibilityLabel={t('scan.pageImageLabel', {
                          number: index + 1,
                        })}
                      />
                      <Text style={styles.scanPageLabel}>
                        {t('scan.pageLabel', { number: index + 1 })}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              </Card>
            ) : null}

            {draft.unassigned.length > 0 ? (
              <PasteUnassignedCard
                entries={draft.unassigned}
                heading={tCount('paste.unassignedLeftOut', draft.unassigned.length)}
                hint={t('paste.unassignedHint')}
              />
            ) : null}

            <Text style={styles.sectionLabel}>{t('tripDetail.peopleHeading')}</Text>

            {draft.people.length === 0 ? (
              <EmptyState
                icon="people-outline"
                title={t('paste.draftEmptyTitle')}
                message={t('paste.draftEmptyMessage')}
                actionLabel={t('paste.draftEmptyAction')}
                onAction={handleAddDraftPerson}
                style={styles.peopleEmpty}
              />
            ) : (
              <View style={styles.peopleList}>
                {draft.people.map((person) => (
                  <PersonCard
                    key={person.id}
                    person={draftPersonToCard(draftRef, person)}
                    onAddItem={() =>
                      navigation.navigate('ItemForm', {
                        draftId,
                        personId: person.id,
                      })
                    }
                    onEditPerson={() =>
                      navigation.navigate('PersonForm', {
                        draftId,
                        personId: person.id,
                      })
                    }
                    onDeletePerson={() => confirmDeleteDraftPerson(person)}
                    onEditItem={(item) =>
                      navigation.navigate('ItemForm', {
                        draftId,
                        personId: person.id,
                        itemId: item.id,
                      })
                    }
                    onDeleteItem={(item) => confirmDeleteDraftItem(person, item)}
                  />
                ))}
              </View>
            )}
          </ContentContainer>
        </ScrollView>

        <BottomDock>
          <View style={styles.footerRow}>
            <Button
              label={t('tripDetail.addPerson')}
              variant="secondary"
              icon="person-add-outline"
              onPress={handleAddDraftPerson}
              disabled={saving}
              fullWidth={false}
              style={styles.footerHalf}
            />
            <Button
              label={t('paste.confirm')}
              icon="checkmark-done-outline"
              onPress={() => void handleConfirmDraft()}
              disabled={totalDraftItems === 0}
              loading={saving}
              fullWidth={false}
              style={styles.footerHalf}
              testID="draft-confirm"
            />
          </View>
        </BottomDock>
      </Screen>
    );
  }

  if (!tripId) return null;

  const trip = activeTrip?.trip.id === tripId ? activeTrip : null;

  if (!trip) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader
            title={t('tripDetail.title')}
            onBack={() => navigation.goBack()}
          />
        </ContentContainer>
        <View style={styles.centered}>
          {detailLoading || !error ? (
            <ActivityIndicator color={colors.accent} size="large" />
          ) : (
            <View style={styles.stateWrap}>
              <ErrorBanner message={error} onRetry={() => void loadTrip(tripId)} />
              <EmptyState
                icon="receipt-outline"
                title={t('tripDetail.notFoundTitle')}
                message={t('tripDetail.notFoundMessage')}
                actionLabel={t('trips.title')}
                actionIcon="home-outline"
                onAction={() => navigation.popToTop()}
              />
            </View>
          )}
        </View>
      </Screen>
    );
  }

  const totalItems = trip.people.reduce((sum, person) => sum + person.items.length, 0);
  const isOpen = trip.trip.status === 'open';
  const statsLine = `${tCount('trips.peopleCount', trip.people.length)} · ${tCount(
    'trips.itemCount',
    totalItems,
  )}`;

  const handleEditTrip = () => {
    navigation.navigate('TripForm', { tripId });
  };

  const handleAddPerson = () => {
    navigation.navigate('PersonForm', { tripId });
  };

  const handleToggleStatus = () => {
    const nextStatus = isOpen ? 'completed' : 'open';
    Alert.alert(
      isOpen ? t('tripDetail.completeQuestionTitle') : t('tripDetail.reopenQuestionTitle'),
      isOpen ? t('tripDetail.completeQuestionMessage') : t('tripDetail.reopenQuestionMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: isOpen ? t('tripDetail.complete') : t('tripDetail.reopen'),
          onPress: () => {
            void setTripStatus(tripId, nextStatus);
          },
        },
      ],
    );
  };

  const confirmDeletePerson = (person: PersonWithItems) => {
    Alert.alert(
      t('tripDetail.deletePersonTitle', { name: person.name }),
      t('tripDetail.deletePersonMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void deletePerson(tripId, person.id);
          },
        },
      ],
    );
  };

  const confirmDeleteItem = (person: PersonWithItems, item: Item) => {
    Alert.alert(
      t('tripDetail.deleteItemTitle'),
      t('tripDetail.deleteItemMessage', { name: item.name, person: person.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void deleteItem(tripId, item.id);
          },
        },
      ],
    );
  };

  return (
    <Screen>
      <CollapsibleHeader
        control={header}
        title={trip.trip.title}
        subtitle={
          titleIncludesDate(trip.trip.title, trip.trip.date)
            ? undefined
            : formatDisplayDate(trip.trip.date)
        }
        onBack={() => navigation.goBack()}
        right={
          <IconButton
            icon="pencil-outline"
            onPress={handleEditTrip}
            accessibilityLabel={t('tripForm.editTitle')}
            variant="surface"
          />
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={header.onScroll}
        scrollEventThrottle={16}
      >
        <ContentContainer style={styles.content}>
          <View style={styles.metaRow}>
            <Badge
              label={isOpen ? t('trips.statusOpen') : t('trips.statusCompleted')}
              tone={isOpen ? 'accent' : 'neutral'}
            />
            <Text style={styles.statsText}>{statsLine}</Text>
          </View>

          {error ? <ErrorBanner message={error} onDismiss={clearError} /> : null}

          <Text style={styles.sectionLabel}>{t('tripDetail.peopleHeading')}</Text>

          {trip.people.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title={t('tripDetail.emptyTitle')}
              message={t('tripDetail.emptyMessage')}
              actionLabel={t('tripDetail.emptyAction')}
              onAction={handleAddPerson}
              style={styles.peopleEmpty}
            />
          ) : (
            <View style={styles.peopleList}>
              {trip.people.map((person) => (
                <PersonCard
                  key={person.id}
                  person={person}
                  onAddItem={() =>
                    navigation.navigate('ItemForm', { tripId, personId: person.id })
                  }
                  onEditPerson={() =>
                    navigation.navigate('PersonForm', { tripId, personId: person.id })
                  }
                  onDeletePerson={() => confirmDeletePerson(person)}
                  onEditItem={(item) =>
                    navigation.navigate('ItemForm', {
                      tripId,
                      personId: person.id,
                      itemId: item.id,
                    })
                  }
                  onDeleteItem={(item) => confirmDeleteItem(person, item)}
                />
              ))}
            </View>
          )}
        </ContentContainer>
      </ScrollView>

      <BottomDock>
        <View style={styles.footerRow}>
          <Button
            label={isOpen ? t('tripDetail.complete') : t('tripDetail.reopen')}
            variant="secondary"
            icon={isOpen ? 'checkmark-done-outline' : 'refresh-outline'}
            onPress={handleToggleStatus}
            disabled={busy}
            fullWidth={false}
            style={styles.footerHalf}
          />
          <Button
            label={t('tripDetail.addPerson')}
            variant="secondary"
            icon="person-add-outline"
            onPress={handleAddPerson}
            disabled={busy}
            fullWidth={false}
            style={styles.footerHalf}
          />
        </View>
        <Button
          label={t('paste.entry')}
          variant="secondary"
          icon="clipboard-outline"
          onPress={() => navigation.navigate('PasteList', { tripId })}
          disabled={busy}
          testID="trip-detail-paste"
        />
        <Button
          label={t('scan.entry')}
          variant="secondary"
          icon="scan-outline"
          onPress={() => navigation.navigate('ScanList', { tripId })}
          disabled={busy}
          testID="trip-detail-scan"
        />
        <Button
          label={t('tripDetail.shoppingMode')}
          icon="cart-outline"
          onPress={() => navigation.navigate('ShoppingList', { tripId })}
          disabled={busy}
        />
      </BottomDock>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  stateWrap: {
    width: '100%',
    maxWidth: 760,
    gap: spacing.md,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    gap: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statsText: {
    ...textStyles.secondary,
  },
  reviewCard: {
    gap: spacing.sm,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  reviewText: {
    flex: 1,
    minWidth: 0,
    ...textStyles.secondary,
    color: colors.textSecondary,
  },
  reviewWarning: {
    color: colors.warning,
  },
  scanPagesCard: {
    gap: spacing.sm,
  },
  scanPagesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  scanPagesTitle: {
    ...textStyles.bodyStrong,
    flex: 1,
  },
  scanPagesHint: {
    ...textStyles.secondary,
    color: colors.textSecondary,
  },
  scanPagesRow: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  scanPage: {
    width: 92,
    alignItems: 'center',
    gap: spacing.xs,
  },
  scanPageImage: {
    width: 92,
    height: 120,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundElevated,
  },
  scanPageLabel: {
    ...textStyles.caption,
    color: colors.textSecondary,
  },
  sectionLabel: {
    ...textStyles.label,
    maxWidth: '100%',
    color: colors.accent,
    fontWeight: '700',
    alignSelf: 'flex-start',
    backgroundColor: notebook.highlight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  peopleList: {
    gap: spacing.md,
  },
  peopleEmpty: {
    paddingVertical: spacing.xl,
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  footerHalf: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
});
