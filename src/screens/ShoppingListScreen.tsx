import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '../components/Badge';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { IconButton } from '../components/IconButton';
import { ParticipantsModal, type ParticipantCandidate } from '../components/ParticipantsModal';
import { PriceEntryModal } from '../components/PriceEntryModal';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import type { Person } from '../db/models';
import { useLanguage } from '../hooks/useLanguage';
import { t, tCount } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import type { ShoppingItem } from '../repositories';
import { useShoppingStore } from '../store/useShoppingStore';
import { colors, radius, spacing, textStyles } from '../theme';
import { formatPaise } from '../utils/money';
import { formatQtyWithUnit } from '../utils/quantity';

type Props = NativeStackScreenProps<TripsStackParamList, 'ShoppingList'>;

/**
 * Everyone in the trip who requested this item (same normalised name + unit),
 * across every current split line, with their total requested quantity.
 */
function getCandidatesForItem(
  item: ShoppingItem,
  allItems: ShoppingItem[],
  people: Person[],
): ParticipantCandidate[] {
  const qtyByPerson = new Map<string, number>();
  const nameByPerson = new Map<string, string>();

  for (const entry of allItems) {
    if (entry.nameKey !== item.nameKey || entry.unit !== item.unit) continue;
    for (const participant of entry.participants) {
      qtyByPerson.set(
        participant.personId,
        (qtyByPerson.get(participant.personId) ?? 0) + participant.qtyMilli,
      );
      nameByPerson.set(participant.personId, participant.personName);
    }
  }

  const candidates: ParticipantCandidate[] = [];
  const seen = new Set<string>();
  for (const person of people) {
    const qty = qtyByPerson.get(person.id);
    if (qty === undefined) continue;
    candidates.push({ personId: person.id, personName: person.name, qtyMilli: qty });
    seen.add(person.id);
  }
  for (const [personId, qty] of qtyByPerson.entries()) {
    if (seen.has(personId)) continue;
    candidates.push({
      personId,
      personName: nameByPerson.get(personId) ?? '?',
      qtyMilli: qty,
    });
  }
  return candidates;
}

interface ShoppingItemCardProps {
  item: ShoppingItem;
  candidates: ParticipantCandidate[];
  /** Hidden on single-person market slips where there is nothing to share. */
  showParticipants: boolean;
  disabled: boolean;
  onToggle: () => void;
  onPressPrice: () => void;
  onPressParticipants: () => void;
}

function ShoppingItemCard({
  item,
  candidates,
  showParticipants,
  disabled,
  onToggle,
  onPressPrice,
  onPressParticipants,
}: ShoppingItemCardProps) {
  const bought = item.bought;
  const canEditPeople = showParticipants && candidates.length > 1;
  const participantSummary = item.participants
    .map((participant) => `${participant.personName} ${formatQtyWithUnit(participant.qtyMilli, item.unit)}`)
    .join(' · ');

  return (
    <Card style={[styles.itemCard, bought && styles.itemCardBought]}>
      <View style={styles.itemTopRow}>
        <Pressable
          onPress={onToggle}
          disabled={disabled}
          accessibilityRole="checkbox"
          accessibilityLabel={t('shopping.tickLabel', { name: item.name })}
          accessibilityState={{ checked: bought, disabled }}
          hitSlop={4}
          style={({ pressed }) => [
            styles.tickButton,
            bought && styles.tickButtonChecked,
            pressed && !disabled && styles.tickPressed,
            disabled && styles.disabled,
          ]}
        >
          {bought ? <Ionicons name="checkmark" size={22} color={colors.onAccent} /> : null}
        </Pressable>

        <View style={styles.itemInfo}>
          <View style={styles.nameRow}>
            <Text
              style={[styles.itemName, bought && styles.itemNameBought]}
              numberOfLines={1}
            >
              {item.name}
            </Text>
            {item.participants.length > 1 ? (
              <Badge label={tCount('shopping.sharedCount', item.participants.length)} tone="accent" />
            ) : null}
          </View>
          <Text style={styles.itemQty}>{formatQtyWithUnit(item.totalQtyMilli, item.unit)}</Text>
        </View>

        <Pressable
          onPress={onPressPrice}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={t('shopping.priceLabelFor', { name: item.name })}
          style={({ pressed }) => [
            styles.priceButton,
            item.pricePaise > 0 && styles.priceButtonSet,
            pressed && !disabled && styles.priceButtonPressed,
            disabled && styles.disabled,
          ]}
        >
          <Ionicons name="pricetag-outline" size={15} color={colors.accent} />
          <Text style={styles.priceText} numberOfLines={1}>
            {item.pricePaise > 0 ? formatPaise(item.pricePaise) : t('shopping.setPrice')}
          </Text>
        </Pressable>
      </View>

      {showParticipants ? (
        <Pressable
          onPress={canEditPeople ? onPressParticipants : undefined}
          disabled={!canEditPeople || disabled}
          accessibilityRole={canEditPeople ? 'button' : undefined}
          accessibilityLabel={
            canEditPeople ? `${t('shopping.editPeople')}: ${item.name}` : undefined
          }
          style={({ pressed }) => [
            styles.peopleRow,
            canEditPeople && pressed && !disabled && styles.peopleRowPressed,
          ]}
        >
          <Ionicons name="people-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.peopleText} numberOfLines={2}>
            {participantSummary}
          </Text>
          {canEditPeople ? (
            <View style={styles.editPeopleHint}>
              <Text style={styles.editPeopleLabel}>{t('shopping.editPeople')}</Text>
              <Ionicons name="chevron-forward" size={15} color={colors.accent} />
            </View>
          ) : null}
        </Pressable>
      ) : null}
    </Card>
  );
}

/** Shopping mode: merged purchase lines, prices, tick-offs, extras, split preview. */
export function ShoppingListScreen({ navigation, route }: Props) {
  useLanguage();

  const { tripId } = route.params;

  const data = useShoppingStore((state) => state.data);
  const loading = useShoppingStore((state) => state.loading);
  const saving = useShoppingStore((state) => state.saving);
  const error = useShoppingStore((state) => state.error);
  const loadShopping = useShoppingStore((state) => state.loadShopping);
  const updatePrice = useShoppingStore((state) => state.updatePrice);
  const toggleBought = useShoppingStore((state) => state.toggleBought);
  const setParticipants = useShoppingStore((state) => state.setParticipants);
  const clearError = useShoppingStore((state) => state.clearError);

  const [priceItemId, setPriceItemId] = useState<string | null>(null);
  const [participantsItemId, setParticipantsItemId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void loadShopping(tripId);
    }, [loadShopping, tripId]),
  );

  const closePriceModal = useCallback(() => setPriceItemId(null), []);
  const closeParticipantsModal = useCallback(() => setParticipantsItemId(null), []);

  const shopping = data?.trip.id === tripId ? data : null;
  const items = shopping?.items ?? [];
  const people = shopping?.people ?? [];

  const priceItem = priceItemId ? (items.find((item) => item.id === priceItemId) ?? null) : null;
  const participantsItem = participantsItemId
    ? (items.find((item) => item.id === participantsItemId) ?? null)
    : null;
  const participantsCandidates =
    participantsItem && shopping
      ? getCandidatesForItem(participantsItem, items, people)
      : [];

  const handlePriceSubmit = async (pricePaise: number) => {
    if (!priceItemId) return;
    await updatePrice(tripId, priceItemId, pricePaise);
    // Close either way so any error is visible in the banner behind the sheet.
    setPriceItemId(null);
  };

  const handleParticipantsSave = async (personIds: string[]) => {
    if (!participantsItemId) return;
    await setParticipants(tripId, participantsItemId, personIds);
    setParticipantsItemId(null);
  };

  if (!shopping) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={t('shopping.title')} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <View style={styles.centered}>
          {loading || !error ? (
            <ActivityIndicator color={colors.accent} size="large" />
          ) : (
            <View style={styles.stateWrap}>
              <ErrorBanner message={error} onRetry={() => void loadShopping(tripId)} />
              <EmptyState
                icon="receipt-outline"
                title={t('shopping.notFoundTitle')}
                message={t('shopping.notFoundMessage')}
                actionLabel={t('common.back')}
                onAction={() => navigation.goBack()}
              />
            </View>
          )}
        </View>
      </Screen>
    );
  }

  const pickedCount = items.filter((item) => item.bought).length;
  const extrasTotalPaise = shopping.trip.extraChargesPaise;
  const runningTotalPaise =
    items.reduce((sum, item) => sum + item.pricePaise, 0) + extrasTotalPaise;
  const pickedLabel =
    items.length === 0
      ? t('shopping.pickedCountEmpty')
      : t('shopping.pickedCount', { picked: pickedCount, total: items.length });

  return (
    <Screen>
      <ContentContainer>
        <ScreenHeader
          title={t('shopping.title')}
          subtitle={shopping.trip.title}
          onBack={() => navigation.goBack()}
          right={
            <IconButton
              icon="receipt-outline"
              onPress={() => navigation.navigate('SlipPreview', { tripId })}
              accessibilityLabel={t('slip.title')}
              variant="surface"
            />
          }
        />
      </ContentContainer>

      {error ? (
        <ContentContainer style={styles.bannerWrap}>
          <ErrorBanner message={error} onDismiss={clearError} />
        </ContentContainer>
      ) : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          items.length === 0 && styles.listContentEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <ShoppingItemCard
            item={item}
            candidates={getCandidatesForItem(item, items, people)}
            showParticipants={people.length > 1}
            disabled={saving}
            onToggle={() => void toggleBought(tripId, item.id, !item.bought)}
            onPressPrice={() => setPriceItemId(item.id)}
            onPressParticipants={() => setParticipantsItemId(item.id)}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          <EmptyState
            icon="cart-outline"
            title={t('shopping.emptyTitle')}
            message={t('shopping.emptyMessage')}
            actionLabel={t('shopping.emptyAction')}
            onAction={() => navigation.goBack()}
          />
        }
      />

      <BottomDock>
        <View style={styles.summaryRow}>
          <View style={styles.summaryText}>
            <Text style={styles.summaryLabel}>{t('shopping.runningTotal')}</Text>
            <Text style={styles.summaryCaption}>{pickedLabel}</Text>
          </View>
          <Text style={styles.summaryAmount} numberOfLines={1} adjustsFontSizeToFit>
            {formatPaise(runningTotalPaise)}
          </Text>
        </View>
        <View style={styles.dockRow}>
          <Button
            label={t('shopping.extras')}
            variant="secondary"
            icon="pricetags-outline"
            onPress={() => navigation.navigate('ExtraCharges', { tripId })}
            disabled={saving}
            fullWidth={false}
            style={styles.dockButton}
          />
          <Button
            label={t('shopping.splitPreview')}
            variant="secondary"
            icon="git-network-outline"
            onPress={() => navigation.navigate('SplitPreview', { tripId })}
            disabled={saving}
            fullWidth={false}
            style={styles.dockButton}
          />
        </View>
        <Button
          label={t('shopping.printSlip')}
          icon="print-outline"
          onPress={() => navigation.navigate('SlipPreview', { tripId })}
          disabled={saving}
          testID="shopping-print-slip"
        />
      </BottomDock>

      <PriceEntryModal
        visible={Boolean(priceItem)}
        item={priceItem}
        loading={saving}
        onCancel={closePriceModal}
        onSubmit={(pricePaise) => void handlePriceSubmit(pricePaise)}
      />

      <ParticipantsModal
        visible={Boolean(participantsItem)}
        item={participantsItem}
        candidates={participantsCandidates}
        loading={saving}
        onCancel={closeParticipantsModal}
        onSave={(personIds) => void handleParticipantsSave(personIds)}
      />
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
    maxWidth: 680,
    gap: spacing.md,
  },
  bannerWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  listContent: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
  },
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  separator: {
    height: spacing.md,
  },
  itemCard: {
    padding: spacing.md,
    gap: spacing.md,
  },
  itemCardBought: {
    borderColor: colors.borderSubtle,
    backgroundColor: colors.backgroundElevated,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  tickButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.textMuted,
    backgroundColor: colors.backgroundElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickButtonChecked: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  tickPressed: {
    opacity: 0.75,
  },
  itemInfo: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  itemName: {
    ...textStyles.heading,
    flexShrink: 1,
  },
  itemNameBought: {
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  itemQty: {
    ...textStyles.secondary,
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  priceButton: {
    minHeight: 48,
    maxWidth: 148,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderStyle: 'dashed',
    backgroundColor: colors.accentMuted,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  priceButtonSet: {
    borderStyle: 'solid',
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.border,
  },
  priceButtonPressed: {
    opacity: 0.75,
  },
  priceText: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  peopleRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.backgroundElevated,
  },
  peopleRowPressed: {
    backgroundColor: colors.surfaceHigh,
  },
  peopleText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  editPeopleHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  editPeopleLabel: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.45,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  summaryText: {
    flex: 1,
  },
  summaryLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  summaryCaption: {
    ...textStyles.caption,
    marginTop: 2,
  },
  summaryAmount: {
    color: colors.textPrimary,
    fontSize: 24,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  dockRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  dockButton: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
});
