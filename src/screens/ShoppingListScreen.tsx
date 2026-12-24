import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Badge } from '../components/Badge';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { IconButton, type IoniconName } from '../components/IconButton';
import { NumericKeypadModal } from '../components/NumericKeypadModal';
import { ParticipantsModal, type ParticipantCandidate } from '../components/ParticipantsModal';
import { PriceEntryModal } from '../components/PriceEntryModal';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { SwipeRow } from '../components/SwipeRow';
import { VoiceListModal } from '../components/VoiceListModal';
import type { Person } from '../db/models';
import { useLanguage } from '../hooks/useLanguage';
import { t, tCount } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import type { DraftPersonInput, ShoppingItem } from '../repositories';
import { useShoppingStore } from '../store/useShoppingStore';
import { useTripStore } from '../store/useTripStore';
import { colors, layout, radius, shadows, spacing, states, textStyles } from '../theme';
import { formatDisplayDate, titleIncludesDate } from '../utils/date';
import { logWarning } from '../utils/errors';
import { formatPaise, paiseToInput, parseRupeesToPaise } from '../utils/money';
import { parsePastedList, type ParsedPasteList } from '../utils/pasteParser';
import { formatQtyMilli, formatQtyWithUnit, parseQtyToMilli } from '../utils/quantity';
import { cleanName } from '../utils/text';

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

const PRICE_SAVE_DELAY_MS = 450;

/** Blank means ₹0; anything else must be a valid rupee amount. */
function parsePriceText(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return 0;
  return parseRupeesToPaise(trimmed);
}

/** Convert a parsed list into repository batch input, dropping empty people/items. */
function parsedToDraftPeople(parsed: ParsedPasteList): DraftPersonInput[] {
  return parsed.people
    .map((person) => ({
      name: person.name,
      items: person.items
        .filter((item) => cleanName(item.name).length > 0)
        .map((item) => ({
          name: item.name,
          qtyMilli: item.qtyMilli,
          unit: item.unit,
          note: null,
        })),
    }))
    .filter((person) => person.items.length > 0);
}

function countDraftItems(people: DraftPersonInput[]): number {
  return people.reduce((sum, person) => sum + person.items.length, 0);
}

interface PriceFieldProps {
  item: ShoppingItem;
  disabled: boolean;
  onCommit: (pricePaise: number) => Promise<boolean>;
  onOpenKeypad: () => void;
}

/**
 * Inline price box beside the item name. Valid typed prices are saved live
 * (debounced) so the typed value, the running total, and the saved price stay
 * in sync without needing Done or blur. Writes are serialized per field and
 * the latest typed value always wins; unparseable text is flagged and reverted
 * on blur. The keypad button opens the full price sheet for per-unit rates.
 */
function PriceField({ item, disabled, onCommit, onOpenKeypad }: PriceFieldProps) {
  const [text, setText] = useState(() => paiseToInput(item.pricePaise));
  const [focused, setFocused] = useState(false);
  const [invalid, setInvalid] = useState(false);

  const textRef = useRef(text);
  const focusedRef = useRef(false);
  const savedPriceRef = useRef(item.pricePaise);
  const lastRequestedRef = useRef(item.pricePaise);
  const ownPricesRef = useRef<Set<number>>(new Set());
  const inFlightRef = useRef(false);
  const queuedPriceRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  const applyText = (value: string) => {
    textRef.current = value;
    setText(value);
  };

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const drain = async (firstPrice: number) => {
    inFlightRef.current = true;
    let next: number | null = firstPrice;
    while (next !== null) {
      const requested = next;
      next = null;
      queuedPriceRef.current = null;
      lastRequestedRef.current = requested;
      ownPricesRef.current.add(requested);

      let ok = false;
      try {
        ok = await onCommitRef.current(requested);
      } catch (error) {
        logWarning('price.save', error);
        ok = false;
      }

      if (ok) {
        savedPriceRef.current = requested;
        if (
          mountedRef.current &&
          requested === lastRequestedRef.current &&
          parsePriceText(textRef.current) === requested
        ) {
          setInvalid(false);
        }
      } else {
        ownPricesRef.current.delete(requested);
        if (requested === lastRequestedRef.current) {
          // Keep the typed text visible; the error banner explains the failure.
          // Reset so a blur or retry can save it again.
          lastRequestedRef.current = savedPriceRef.current;
          if (mountedRef.current) setInvalid(true);
        }
      }

      const queued = queuedPriceRef.current;
      queuedPriceRef.current = null;
      next = queued;
    }
    inFlightRef.current = false;
  };

  const enqueueCommit = (price: number) => {
    clearTimer();
    lastRequestedRef.current = price;
    if (inFlightRef.current) {
      queuedPriceRef.current = price;
      return;
    }
    void drain(price);
  };

  // Sync external price changes (e.g. saved from the keypad sheet). Values
  // this field itself requested (including superseded in-flight saves) never
  // overwrite what is typed.
  useEffect(() => {
    const own = ownPricesRef.current.delete(item.pricePaise);
    const changed = item.pricePaise !== savedPriceRef.current;
    savedPriceRef.current = item.pricePaise;
    if (!changed || own) return;
    lastRequestedRef.current = item.pricePaise;
    if (!focusedRef.current) {
      textRef.current = paiseToInput(item.pricePaise);
      setText(textRef.current);
      setInvalid(false);
    }
  }, [item.pricePaise]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
      // Flush a valid pending value when the field leaves the screen, unless
      // the item itself was deleted (never save a price to a removed line).
      const stillExists =
        useShoppingStore.getState().data?.items.some((entry) => entry.id === item.id) ?? true;
      if (!stillExists) return;
      const parsed = parsePriceText(textRef.current);
      if (parsed === null || parsed === savedPriceRef.current) return;
      if (parsed === lastRequestedRef.current && queuedPriceRef.current === null) return;
      enqueueCommit(parsed);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (value: string) => {
    applyText(value);
    const parsed = parsePriceText(value);
    if (parsed === null) {
      clearTimer();
      setInvalid(true);
      return;
    }
    setInvalid(false);
    clearTimer();
    if (parsed === savedPriceRef.current && parsed === lastRequestedRef.current) {
      return;
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (parsed === savedPriceRef.current && parsed === lastRequestedRef.current) return;
      enqueueCommit(parsed);
    }, PRICE_SAVE_DELAY_MS);
  };

  const handleFocus = () => {
    focusedRef.current = true;
    setFocused(true);
  };

  const handleBlur = () => {
    focusedRef.current = false;
    setFocused(false);
    clearTimer();
    const parsed = parsePriceText(textRef.current);
    if (parsed === null) {
      applyText(paiseToInput(savedPriceRef.current));
      setInvalid(false);
      return;
    }
    applyText(paiseToInput(parsed));
    setInvalid(false);
    if (parsed !== savedPriceRef.current && parsed !== lastRequestedRef.current) {
      enqueueCommit(parsed);
    }
  };

  const handleSubmitEditing = () => {
    clearTimer();
    const parsed = parsePriceText(textRef.current);
    if (parsed === null) {
      setInvalid(true);
      return;
    }
    applyText(paiseToInput(parsed));
    setInvalid(false);
    if (parsed !== savedPriceRef.current && parsed !== lastRequestedRef.current) {
      enqueueCommit(parsed);
    }
  };

  return (
    <View
      style={[
        styles.priceBox,
        focused && styles.priceBoxFocused,
        invalid && styles.priceBoxInvalid,
      ]}
    >
      <Text style={styles.priceRupee}>₹</Text>
      <TextInput
        value={text}
        onChangeText={handleChange}
        editable={!disabled}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onSubmitEditing={handleSubmitEditing}
        placeholder={t('shopping.pricePlaceholder')}
        placeholderTextColor={colors.textMuted}
        keyboardType="decimal-pad"
        returnKeyType="done"
        blurOnSubmit={false}
        selectTextOnFocus
        style={[styles.priceInput, disabled && styles.disabled]}
        accessibilityLabel={t('shopping.priceInputLabel', { name: item.name })}
      />
      <Pressable
        onPress={onOpenKeypad}
        disabled={disabled}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={t('shopping.priceMore', { name: item.name })}
        style={({ pressed }) => [
          styles.priceMoreButton,
          pressed && !disabled && styles.priceButtonPressed,
          disabled && styles.disabled,
        ]}
      >
        <Ionicons name="keypad-outline" size={18} color={colors.accent} />
      </Pressable>
    </View>
  );
}

interface ActionNotice {
  tone: 'success' | 'error' | 'info';
  message: string;
}

interface ToolButtonProps {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  testID: string;
  loading?: boolean;
}

/** Compact labelled secondary action for the workspace's list-import toolbar. */
function ToolButton({ icon, label, onPress, testID, loading = false }: ToolButtonProps) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: loading, busy: loading }}
      testID={testID}
      style={({ pressed }) => [
        styles.toolButton,
        pressed && !loading && styles.toolButtonPressed,
        focused && !loading && styles.toolButtonFocused,
        loading && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.structure} />
      ) : (
        <Ionicons name={icon} size={20} color={colors.structure} />
      )}
      <Text style={styles.toolButtonLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Tinted quantity pills per item (deterministic by id, matched light palette). */
const QTY_TINTS = [
  { bg: '#E0F2FE', border: '#7DD3FC', text: '#0369A1' },
  { bg: '#FEF3C7', border: '#FCD34D', text: '#92400E' },
  { bg: '#DCFCE7', border: '#86EFAC', text: '#166534' },
  { bg: '#FFEDD5', border: '#FDBA74', text: '#9A3412' },
] as const;

function qtyTint(id: string): (typeof QTY_TINTS)[number] {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash += id.charCodeAt(i);
  return QTY_TINTS[hash % QTY_TINTS.length]!;
}

interface ShoppingItemCardProps {
  item: ShoppingItem;
  candidates: ParticipantCandidate[];
  /** Hidden on single-person market slips where there is nothing to share. */
  showParticipants: boolean;
  disabled: boolean;
  onToggle: () => void;
  onPriceCommit: (pricePaise: number) => Promise<boolean>;
  onOpenPriceKeypad: () => void;
  onEditItem?: () => void;
  onEditQty?: () => void;
  onDelete: () => void;
  onPressParticipants: () => void;
}

function ShoppingItemCard({
  item,
  candidates,
  showParticipants,
  disabled,
  onToggle,
  onPriceCommit,
  onOpenPriceKeypad,
  onEditItem,
  onEditQty,
  onDelete,
  onPressParticipants,
}: ShoppingItemCardProps) {
  const bought = item.bought;
  const canEditPeople = showParticipants && candidates.length > 1;
  const participantSummary = item.participants
    .map((participant) => `${participant.personName} ${formatQtyWithUnit(participant.qtyMilli, item.unit)}`)
    .join(' · ');

  return (
    <SwipeRow
      disabled={disabled}
      onSwipeRight={onToggle}
      rightLabel={bought ? t('shopping.undo') : t('common.done')}
      rightIcon={bought ? 'arrow-undo-outline' : 'checkmark'}
      onSwipeLeft={onDelete}
      leftLabel={t('common.delete')}
    >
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
            <Pressable
              onPress={onEditItem}
              disabled={!onEditItem || disabled}
              accessibilityRole={onEditItem ? 'button' : undefined}
              accessibilityLabel={
                onEditItem ? t('shopping.editItemLabel', { name: item.name }) : undefined
              }
              style={styles.namePress}
            >
              <Text
                style={[styles.itemName, bought && styles.itemNameBought]}
                numberOfLines={2}
              >
                {item.name}
              </Text>
            </Pressable>
            {item.participants.length > 1 ? (
              <Badge label={tCount('shopping.sharedCount', item.participants.length)} tone="accent" />
            ) : null}
          </View>
          {onEditQty ? (
            <Pressable
              onPress={onEditQty}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={t('shopping.editQtyLabel', { name: item.name })}
              accessibilityState={{ disabled }}
              hitSlop={4}
              style={({ pressed }) => [
                styles.qtyPress,
                styles.qtyPill,
                { backgroundColor: qtyTint(item.id).bg, borderColor: qtyTint(item.id).border },
                pressed && !disabled && styles.qtyPressed,
              ]}
            >
              <Text style={[styles.itemQty, { color: qtyTint(item.id).text }]}>{formatQtyWithUnit(item.totalQtyMilli, item.unit)}</Text>
              <Ionicons name="pencil-outline" size={13} color={qtyTint(item.id).text} />
            </Pressable>
          ) : (
            <View
              style={[
                styles.qtyPill,
                { backgroundColor: qtyTint(item.id).bg, borderColor: qtyTint(item.id).border },
              ]}
            >
              <Text style={[styles.itemQty, { color: qtyTint(item.id).text }]}>{formatQtyWithUnit(item.totalQtyMilli, item.unit)}</Text>
            </View>
          )}
        </View>

        <PriceField
          item={item}
          disabled={disabled}
          onCommit={onPriceCommit}
          onOpenKeypad={onOpenPriceKeypad}
        />
      </View>

      <View style={styles.itemFooter}>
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
            <Ionicons name="people-outline" size={16} color={colors.structure} />
            <Text style={styles.peopleText} numberOfLines={2}>
              {participantSummary}
            </Text>
            {canEditPeople ? (
              <View style={styles.editPeopleHint}>
                <Text style={styles.editPeopleLabel}>{t('shopping.editPeople')}</Text>
                <Ionicons name="chevron-forward" size={15} color={colors.structure} />
              </View>
            ) : null}
          </Pressable>
        ) : null}
        <Pressable
          onPress={onDelete}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={t('shopping.deleteItem', { name: item.name })}
          accessibilityState={{ disabled }}
          hitSlop={4}
          style={({ pressed }) => [
            styles.deleteButton,
            pressed && !disabled && styles.deleteButtonPressed,
            disabled && styles.disabled,
          ]}
        >
          <Ionicons name="trash-outline" size={17} color={colors.danger} />
          <Text style={styles.deleteButtonLabel}>{t('shopping.deleteAction')}</Text>
        </Pressable>
      </View>
    </Card>
    </SwipeRow>
  );
}

/**
 * Market slip workspace: add items, tick them off, put the price beside each
 * one, view totals, and print the slip — all on one screen.
 */
export function ShoppingListScreen({ navigation, route }: Props) {
  useLanguage();

  const { tripId } = route.params;

  const data = useShoppingStore((state) => state.data);
  const loading = useShoppingStore((state) => state.loading);
  const saving = useShoppingStore((state) => state.saving);
  const error = useShoppingStore((state) => state.error);
  const loadShopping = useShoppingStore((state) => state.loadShopping);
  const updatePrice = useShoppingStore((state) => state.updatePrice);
  const updateGroupQuantity = useShoppingStore((state) => state.updateGroupQuantity);
  const toggleBought = useShoppingStore((state) => state.toggleBought);
  const deleteGroup = useShoppingStore((state) => state.deleteGroup);
  const setParticipants = useShoppingStore((state) => state.setParticipants);
  const addQuickItem = useShoppingStore((state) => state.addQuickItem);
  const addPeopleToTrip = useShoppingStore((state) => state.addPeopleToTrip);
  const clearError = useShoppingStore((state) => state.clearError);
  const catalogNames = useTripStore((state) => state.catalogNames);
  const loadCatalogNames = useTripStore((state) => state.loadCatalogNames);

  const [priceItemId, setPriceItemId] = useState<string | null>(null);
  const [qtyItemId, setQtyItemId] = useState<string | null>(null);
  const [participantsItemId, setParticipantsItemId] = useState<string | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState<ActionNotice | null>(null);
  const addInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keyboardFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const header = useCollapsibleHeader();

  useFocusEffect(
    useCallback(() => {
      void loadShopping(tripId);
      void loadCatalogNames();
    }, [loadShopping, loadCatalogNames, tripId]),
  );

  useEffect(
    () => () => {
      if (noticeTimerRef.current !== null) clearTimeout(noticeTimerRef.current);
      if (keyboardFocusTimerRef.current !== null) clearTimeout(keyboardFocusTimerRef.current);
    },
    [],
  );

  const closePriceModal = useCallback(() => setPriceItemId(null), []);
  const closeQtyModal = useCallback(() => setQtyItemId(null), []);
  const closeParticipantsModal = useCallback(() => setParticipantsItemId(null), []);

  const showActionNotice = useCallback((notice: ActionNotice) => {
    if (noticeTimerRef.current !== null) clearTimeout(noticeTimerRef.current);
    setActionNotice(notice);
    noticeTimerRef.current = setTimeout(() => {
      noticeTimerRef.current = null;
      setActionNotice(null);
    }, 6000);
  }, []);

  const shopping = data?.trip.id === tripId ? data : null;
  const items = shopping?.items ?? [];
  const people = shopping?.people ?? [];
  const knownPeople = useMemo(() => people.map((person) => person.name), [people]);

  const priceItem = priceItemId ? (items.find((item) => item.id === priceItemId) ?? null) : null;
  const qtyItem = qtyItemId ? (items.find((item) => item.id === qtyItemId) ?? null) : null;
  const participantsItem = participantsItemId
    ? (items.find((item) => item.id === participantsItemId) ?? null)
    : null;
  const participantsCandidates =
    participantsItem && shopping
      ? getCandidatesForItem(participantsItem, items, people)
      : [];

  const handlePriceSubmit = async (itemId: string, pricePaise: number) => {
    await updatePrice(tripId, itemId, pricePaise);
    // Close either way so any error is visible in the banner behind the sheet.
    setPriceItemId(null);
  };

  const handleQtySubmit = async (value: string) => {
    const item = qtyItem;
    setQtyItemId(null);
    if (!item) return;
    const milli = parseQtyToMilli(value);
    if (milli === null) return;
    // milli === 0 reaches the repository, whose error banner says why not.
    const ok = await updateGroupQuantity(tripId, item.id, milli);
    if (ok) {
      showActionNotice({
        tone: 'success',
        message: t('shopping.qtyUpdated', { name: item.name }),
      });
    }
  };

  const handleParticipantsSave = async (personIds: string[]) => {
    if (!participantsItemId) return;
    await setParticipants(tripId, participantsItemId, personIds);
    setParticipantsItemId(null);
  };

  const confirmDeleteItem = (item: ShoppingItem) => {
    Alert.alert(
      t('shopping.deleteItemTitle'),
      t('shopping.deleteItemMessage', { name: item.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void deleteGroup(tripId, item.id).then((ok) => {
              if (ok) {
                showActionNotice({
                  tone: 'success',
                  message: t('shopping.itemDeleted', { name: item.name }),
                });
              }
            });
          },
        },
      ],
    );
  };

  const handleQuickAdd = async () => {
    const cleaned = cleanName(newItemName);
    if (!cleaned) {
      setAddError(t('shopping.addRequired'));
      return;
    }
    if (adding) return;
    setAdding(true);
    setAddError(null);
    // Parse natural text with the same parser as paste/voice/scan, so
    // "Aster 2 piece" adds Aster × 2 piece and "2 kg rice" adds 2 kg rice —
    // instead of always adding the literal text as 1 piece.
    const parsed = parsePastedList(cleaned, {
      catalog: catalogNames,
      knownPeople,
      defaultPersonName: people[0]?.name ?? t('paste.me'),
    });
    const draftPeople = parsedToDraftPeople(parsed);
    const canUseParsed = parsed.unassigned.length === 0 && countDraftItems(draftPeople) > 0;
    const ok = canUseParsed
      ? await addPeopleToTrip(tripId, draftPeople)
      : await addQuickItem(
          tripId,
          people[0]?.id ?? null,
          { name: cleaned, qtyMilli: 1000, unit: 'piece', note: null },
          t('paste.me'),
        );
    setAdding(false);
    if (ok) {
      setNewItemName('');
      addInputRef.current?.focus();
    }
  };

  const handlePaste = async () => {
    if (pasting) return;
    setPasting(true);
    try {
      const clip = (await Clipboard.getStringAsync()) ?? '';
      if (clip.trim() === '') {
        showActionNotice({ tone: 'error', message: t('shopping.clipboardEmpty') });
        return;
      }
      const parsed = parsePastedList(clip, {
        catalog: catalogNames,
        knownPeople,
        defaultPersonName: t('paste.me'),
      });
      const draftPeople = parsedToDraftPeople(parsed);
      const itemCount = countDraftItems(draftPeople);

      // Clean parse: add straight to the open slip. Anything ambiguous,
      // unrecognised, or empty goes to the Paste screen for review.
      if (itemCount > 0 && parsed.unassigned.length === 0) {
        const ok = await addPeopleToTrip(tripId, draftPeople);
        if (ok) {
          showActionNotice({
            tone: 'success',
            message: tCount('shopping.pasteAdded', itemCount),
          });
        }
        return;
      }

      navigation.navigate('PasteList', { tripId, initialText: clip });
    } catch (error) {
      logWarning('shopping.paste', error);
      showActionNotice({ tone: 'error', message: t('shopping.clipboardError') });
    } finally {
      setPasting(false);
    }
  };

  const handleScan = () => {
    navigation.navigate('ScanList', { tripId });
  };

  const handleVoiceAdd = async (
    parsed: ParsedPasteList,
    normalizedText: string,
  ): Promise<boolean> => {
    // Mirror the Paste flow: if any spoken line was unclear, send the
    // transcript to the Paste review screen so nothing is silently dropped.
    if (parsed.unassigned.length > 0) {
      setVoiceOpen(false);
      navigation.navigate('PasteList', { tripId, initialText: normalizedText });
      return true;
    }
    const draftPeople = parsedToDraftPeople(parsed);
    const itemCount = countDraftItems(draftPeople);
    if (itemCount === 0) return false;
    const ok = await addPeopleToTrip(tripId, draftPeople);
    if (ok) {
      setVoiceOpen(false);
      showActionNotice({
        tone: 'success',
        message: tCount('shopping.voiceAdded', itemCount),
      });
    }
    return ok;
  };

  const handleUseKeyboardMic = () => {
    setVoiceOpen(false);
    showActionNotice({ tone: 'info', message: t('shopping.keyboardMicHint') });
    if (keyboardFocusTimerRef.current !== null) clearTimeout(keyboardFocusTimerRef.current);
    keyboardFocusTimerRef.current = setTimeout(() => {
      keyboardFocusTimerRef.current = null;
      addInputRef.current?.focus();
    }, 320);
  };

  const autoFocusedRef = useRef(false);
  useEffect(() => {
    if (!shopping || items.length > 0 || autoFocusedRef.current) return;
    // On an empty slip, put the cursor in the add box so typing starts right away.
    const timer = setTimeout(() => {
      autoFocusedRef.current = true;
      addInputRef.current?.focus();
    }, 250);
    return () => clearTimeout(timer);
  }, [shopping, items.length]);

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
      <CollapsibleHeader
        control={header}
        title={shopping.trip.title}
        subtitle={
          titleIncludesDate(shopping.trip.title, shopping.trip.date)
            ? undefined
            : formatDisplayDate(shopping.trip.date)
        }
        onBack={() => navigation.goBack()}
        right={
          <>
            <IconButton
              icon="people-outline"
              onPress={() => navigation.navigate('TripDetail', { tripId })}
              accessibilityLabel={t('shopping.openDetails')}
              variant="surface"
            />
            <IconButton
              icon="pencil-outline"
              onPress={() => navigation.navigate('TripForm', { tripId })}
              accessibilityLabel={t('tripForm.editTitle')}
              variant="surface"
            />
          </>
        }
      />

      <ContentContainer style={styles.quickAddWrap}>
        <View style={styles.addBox}>
          <View style={styles.quickAddRow}>
            <View style={styles.quickAddInputWrap}>
              <Ionicons name="add-circle-outline" size={20} color={colors.structure} />
              <TextInput
                ref={addInputRef}
                value={newItemName}
                onChangeText={(value) => {
                  setNewItemName(value);
                  if (addError) setAddError(null);
                }}
                placeholder={t('shopping.addPlaceholder')}
                placeholderTextColor={colors.textMuted}
                style={styles.quickAddInput}
                selectionColor={colors.accent}
                cursorColor={colors.accent}
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={80}
                returnKeyType="done"
                blurOnSubmit={false}
                onSubmitEditing={() => void handleQuickAdd()}
                accessibilityLabel={t('shopping.addLabel')}
                accessibilityHint={t('shopping.addHint')}
              />
            </View>
            <Pressable
              onPress={() => setToolsOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityLabel={t('shopping.toolsToggle')}
              accessibilityState={{ expanded: toolsOpen }}
              hitSlop={4}
              testID="shopping-tools-toggle"
              style={({ pressed }) => [
                styles.toolsToggle,
                toolsOpen && styles.toolsToggleOpen,
                pressed && styles.toolsTogglePressed,
              ]}
            >
              <Ionicons
                name={toolsOpen ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={toolsOpen ? colors.onAccent : colors.structure}
              />
            </Pressable>
            <Button
              label={t('shopping.addButton')}
              icon="add"
              onPress={() => void handleQuickAdd()}
              loading={adding}
              disabled={adding}
              fullWidth={false}
              style={styles.quickAddButton}
              testID="shopping-quick-add"
            />
          </View>

          {toolsOpen ? (
            <View style={styles.toolsStrip}>
              <ToolButton
                icon="clipboard-outline"
                label={t('shopping.pasteAction')}
                onPress={() => void handlePaste()}
                loading={pasting}
                testID="shopping-paste"
              />
              <View style={styles.toolDivider} />
              <ToolButton
                icon="scan-outline"
                label={t('shopping.scanAction')}
                onPress={handleScan}
                testID="shopping-scan"
              />
              <View style={styles.toolDivider} />
              <ToolButton
                icon="mic-outline"
                label={t('shopping.voiceAction')}
                onPress={() => setVoiceOpen(true)}
                testID="shopping-voice"
              />
            </View>
          ) : null}
        </View>

        {addError ? (
          <Text style={styles.addError} accessibilityLiveRegion="polite">
            {addError}
          </Text>
        ) : null}

        <Text style={styles.swipeHint}>{t('shopping.swipeHint')}</Text>

        {actionNotice ? (
          <View
            style={[
              styles.actionNotice,
              actionNotice.tone === 'success' && styles.actionNoticeSuccess,
              actionNotice.tone === 'error' && styles.actionNoticeError,
            ]}
            accessibilityLiveRegion="polite"
          >
            <Ionicons
              name={
                actionNotice.tone === 'success'
                  ? 'checkmark-circle-outline'
                  : actionNotice.tone === 'error'
                    ? 'warning-outline'
                    : 'information-circle-outline'
              }
              size={18}
              color={
                actionNotice.tone === 'success'
                  ? colors.success
                  : actionNotice.tone === 'error'
                    ? colors.danger
                    : colors.textSecondary
              }
            />
            <Text
              style={[
                styles.actionNoticeText,
                actionNotice.tone === 'success' && styles.actionNoticeTextSuccess,
                actionNotice.tone === 'error' && styles.actionNoticeTextError,
              ]}
            >
              {actionNotice.message}
            </Text>
          </View>
        ) : null}
      </ContentContainer>

      {error ? (
        <ContentContainer style={styles.bannerWrap}>
          <ErrorBanner message={error} onDismiss={clearError} />
        </ContentContainer>
      ) : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.listContent,
          items.length === 0 && styles.listContentEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={header.onScroll}
        scrollEventThrottle={32}
        initialNumToRender={8}
        maxToRenderPerBatch={5}
        updateCellsBatchingPeriod={50}
        windowSize={7}
        renderItem={({ item }) => {
          const itemIds = item.participants.flatMap((participant) => participant.itemIds);
          const firstParticipant = item.participants[0];
          const singleItem =
            itemIds.length === 1 && firstParticipant && firstParticipant.itemIds.length === 1
              ? { itemId: itemIds[0], personId: firstParticipant.personId }
              : null;
          return (
            <ShoppingItemCard
              item={item}
              candidates={getCandidatesForItem(item, items, people)}
              showParticipants={people.length > 1}
              disabled={saving}
              onToggle={() => void toggleBought(tripId, item.id, !item.bought)}
              onPriceCommit={(pricePaise) => updatePrice(tripId, item.id, pricePaise)}
              onOpenPriceKeypad={() => setPriceItemId(item.id)}
              onEditQty={() => setQtyItemId(item.id)}
              onEditItem={
                singleItem
                  ? () =>
                      navigation.navigate('ItemForm', {
                        tripId,
                        personId: singleItem.personId,
                        itemId: singleItem.itemId,
                      })
                  : undefined
              }
              onDelete={() => confirmDeleteItem(item)}
              onPressParticipants={() => setParticipantsItemId(item.id)}
            />
          );
        }}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          <EmptyState
            icon="cart-outline"
            title={t('shopping.emptyTitle')}
            message={t('shopping.emptyMessage')}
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
        onSubmit={(pricePaise) => {
          if (priceItem) void handlePriceSubmit(priceItem.id, pricePaise);
        }}
      />

      <NumericKeypadModal
        visible={Boolean(qtyItem)}
        title={t('itemForm.qtyTitle')}
        hint={t('itemForm.qtyHint')}
        initialValue={qtyItem ? formatQtyMilli(qtyItem.totalQtyMilli) : ''}
        suffix={qtyItem?.unit}
        allowDecimal
        maxDecimals={3}
        previewText={
          qtyItem && qtyItem.participants.length > 1 ? t('shopping.qtySharedHint') : null
        }
        loading={saving}
        onCancel={closeQtyModal}
        onSubmit={(value) => void handleQtySubmit(value)}
      />

      <ParticipantsModal
        visible={Boolean(participantsItem)}
        item={participantsItem}
        candidates={participantsCandidates}
        loading={saving}
        onCancel={closeParticipantsModal}
        onSave={(personIds) => void handleParticipantsSave(personIds)}
      />

      <VoiceListModal
        visible={voiceOpen}
        knownPeople={knownPeople}
        defaultPersonName={t('paste.me')}
        onCancel={() => setVoiceOpen(false)}
        onAdd={handleVoiceAdd}
        onUseKeyboard={handleUseKeyboardMic}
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
    maxWidth: layout.maxContentWidth,
    gap: spacing.md,
  },
  quickAddWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
  },
  addBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  quickAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
  },
  quickAddInputWrap: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.xs + 2,
  },
  quickAddInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    color: colors.textPrimary,
    fontSize: 16,
    paddingVertical: spacing.sm,
  },
  quickAddButton: {
    paddingHorizontal: spacing.md,
  },
  toolsToggle: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.structureMuted,
    borderWidth: 1.5,
    borderColor: colors.structureBorder,
  },
  toolsToggleOpen: {
    backgroundColor: colors.structure,
    borderColor: colors.structure,
  },
  toolsTogglePressed: {
    opacity: states.pressedOpacity,
    transform: [{ scale: states.pressedScale }],
  },
  addError: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
    marginLeft: spacing.xs,
    marginTop: 2,
  },
  swipeHint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    marginLeft: spacing.xs,
    marginTop: 2,
  },
  toolsStrip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.surfaceHigh,
    borderBottomLeftRadius: radius.lg - 1,
    borderBottomRightRadius: radius.lg - 1,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  toolDivider: {
    width: 1,
    backgroundColor: colors.divider,
    marginVertical: spacing.sm,
  },
  toolButton: {
    flex: 1,
    minHeight: 44,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 1,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
  },
  toolButtonPressed: {
    backgroundColor: colors.surfacePressed,
    opacity: states.pressedOpacity,
  },
  toolButtonFocused: {
    outlineWidth: states.focusRingWidth,
    outlineColor: states.focusRingColor,
    outlineStyle: 'solid',
    outlineOffset: -2,
  },
  toolButtonLabel: {
    flexShrink: 1,
    minWidth: 0,
    color: colors.structure,
    fontSize: 13,
    fontWeight: '700',
  },
  actionNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  actionNoticeSuccess: {
    backgroundColor: colors.successMuted,
    borderColor: colors.successBorder,
  },
  actionNoticeError: {
    backgroundColor: colors.dangerMuted,
    borderColor: colors.dangerBorder,
  },
  actionNoticeText: {
    flex: 1,
    minWidth: 0,
    ...textStyles.secondary,
    color: colors.textSecondary,
  },
  actionNoticeTextSuccess: {
    color: colors.success,
  },
  actionNoticeTextError: {
    color: colors.danger,
  },
  bannerWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  listContent: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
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
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
  },
  itemCardBought: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceHigh,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  tickButton: {
    flexShrink: 0,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.structureBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickButtonChecked: {
    backgroundColor: colors.accent,
    borderColor: colors.accentPressed,
  },
  tickPressed: {
    opacity: states.pressedOpacity,
    transform: [{ scale: states.pressedScale }],
  },
  itemInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  namePress: {
    flexShrink: 1,
    minWidth: 0,
  },
  itemName: {
    ...textStyles.heading,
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
  qtyPill: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  qtyPress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  qtyPressed: {
    opacity: states.pressedOpacity,
  },
  priceBox: {
    flexShrink: 0,
    minHeight: 44,
    width: 112,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
    paddingLeft: spacing.xs + 2,
    paddingRight: 0,
  },
  priceBoxFocused: {
    borderColor: colors.accent,
    backgroundColor: colors.surface,
  },
  priceBoxInvalid: {
    borderColor: colors.danger,
  },
  priceRupee: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: '700',
  },
  priceInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    paddingHorizontal: 3,
    paddingVertical: 0,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  priceMoreButton: {
    width: 28,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceButtonPressed: {
    opacity: states.pressedOpacity,
  },
  itemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  peopleRow: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surfaceHigh,
  },
  peopleRowPressed: {
    backgroundColor: colors.surfacePressed,
    opacity: states.pressedOpacity,
  },
  peopleText: {
    flex: 1,
    minWidth: 0,
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  editPeopleHint: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  editPeopleLabel: {
    color: colors.structure,
    fontSize: 13,
    fontWeight: '700',
  },
  deleteButton: {
    flexShrink: 0,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.transparent,
    backgroundColor: colors.transparent,
  },
  deleteButtonPressed: {
    backgroundColor: colors.dangerMuted,
    opacity: states.pressedOpacity,
  },
  deleteButtonLabel: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '700',
  },
  disabled: {
    opacity: states.disabledOpacity,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  summaryText: {
    flex: 1,
    minWidth: 0,
  },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  summaryCaption: {
    ...textStyles.caption,
    marginTop: 2,
  },
  summaryAmount: {
    minWidth: 0,
    maxWidth: '55%',
    color: colors.textPrimary,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    letterSpacing: -0.3,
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
