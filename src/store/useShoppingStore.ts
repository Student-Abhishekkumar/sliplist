import { create } from 'zustand';
import { t } from '../i18n';
import {
  tripRepository,
  type CreateExtraInput,
  type CreateItemInput,
  type DraftPersonInput,
  type ShoppingData,
  type UpdateExtraInput,
} from '../repositories';
import { getErrorMessage } from '../utils/errors';
import type { Unit } from '../utils/quantity';

export interface ShoppingStoreState {
  data: ShoppingData | null;
  loading: boolean;
  saving: boolean;
  error: string | null;

  clearError: () => void;
  clearShopping: () => void;
  loadShopping: (tripId: string) => Promise<void>;

  updatePrice: (tripId: string, groupId: string, pricePaise: number) => Promise<boolean>;
  updateGroupQuantity: (
    tripId: string,
    groupId: string,
    qtyMilli: number,
    unit?: Unit,
  ) => Promise<boolean>;
  toggleBought: (tripId: string, groupId: string, bought: boolean) => Promise<boolean>;
  deleteGroup: (tripId: string, groupId: string) => Promise<boolean>;
  setParticipants: (tripId: string, groupId: string, personIds: string[]) => Promise<boolean>;
  /**
   * Quick-add one item while shopping. Uses the given person when present,
   * otherwise creates a default person (e.g. "Me") first.
   */
  addQuickItem: (
    tripId: string,
    personId: string | null,
    input: CreateItemInput,
    defaultPersonName: string,
  ) => Promise<boolean>;
  /**
   * Bulk-add parsed/voice/clipboard people and items to an existing slip in
   * one transaction, then refresh the shopping snapshot.
   */
  addPeopleToTrip: (tripId: string, people: DraftPersonInput[]) => Promise<boolean>;

  addExtra: (tripId: string, input: CreateExtraInput) => Promise<boolean>;
  updateExtra: (tripId: string, extraId: string, input: UpdateExtraInput) => Promise<boolean>;
  deleteExtra: (tripId: string, extraId: string) => Promise<boolean>;
}

/** Reload the shopping snapshot for a trip; null if the trip disappeared. */
async function fetchShopping(tripId: string): Promise<ShoppingData | null> {
  return tripRepository.getShoppingData(tripId);
}

export const useShoppingStore = create<ShoppingStoreState>()((set) => {
  // Mutations are serialized so rapid live price edits, ticks, and bulk adds
  // never race their SQLite writes or overwrite each other's reloaded snapshot.
  let pendingMutations = 0;
  let mutationQueue: Promise<unknown> = Promise.resolve();

  const mutate = (
    tripId: string,
    action: () => Promise<void>,
    fallbackMessage: string,
  ): Promise<boolean> => {
    pendingMutations += 1;
    set({ saving: true, error: null });

    const run = mutationQueue.then(async () => {
      try {
        await action();
        const data = await fetchShopping(tripId);
        set({ data });
        return true;
      } catch (error) {
        set({ error: getErrorMessage(error, fallbackMessage) });
        return false;
      } finally {
        pendingMutations -= 1;
        if (pendingMutations === 0) set({ saving: false });
      }
    });

    mutationQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  return {
    data: null,
    loading: false,
    saving: false,
    error: null,

    clearError: () => set({ error: null }),

    clearShopping: () => set({ data: null, loading: false, error: null }),

    loadShopping: async (tripId) => {
      set((state) => ({
        loading: true,
        error: null,
        // Don't flash a previously opened trip while the new one loads.
        data: state.data?.trip.id === tripId ? state.data : null,
      }));
      try {
        const data = await fetchShopping(tripId);
        set({
          data,
          loading: false,
          ...(data === null ? { error: t('shopping.notFoundMessage') } : {}),
        });
      } catch (error) {
        set({ loading: false, error: getErrorMessage(error, 'Could not load the shopping list.') });
      }
    },

    updatePrice: (tripId, groupId, pricePaise) =>
      mutate(
        tripId,
        () => tripRepository.updateGroupPrice(groupId, pricePaise),
        'Could not save the price.',
      ),

    updateGroupQuantity: (tripId, groupId, qtyMilli, unit) =>
      mutate(
        tripId,
        () => tripRepository.updateGroupQuantity(groupId, qtyMilli, unit),
        'Could not save the quantity.',
      ),

    toggleBought: (tripId, groupId, bought) =>
      mutate(
        tripId,
        () => tripRepository.setGroupBought(groupId, bought),
        'Could not update the item.',
      ),

    deleteGroup: (tripId, groupId) =>
      mutate(
        tripId,
        () => tripRepository.deleteGroup(groupId),
        'Could not remove the item.',
      ),

    setParticipants: (tripId, groupId, personIds) =>
      mutate(
        tripId,
        () => tripRepository.setGroupParticipants(groupId, personIds),
        'Could not save the people.',
      ),

    addQuickItem: (tripId, personId, input, defaultPersonName) =>
      mutate(
        tripId,
        async () => {
          let targetPersonId = personId;
          if (!targetPersonId) {
            const person = await tripRepository.addPerson(tripId, { name: defaultPersonName });
            targetPersonId = person.id;
          }
          await tripRepository.addItem(targetPersonId, input);
        },
        'Could not add the item.',
      ),

    addPeopleToTrip: (tripId, people) =>
      mutate(
        tripId,
        () => tripRepository.addPeopleToTrip(tripId, people),
        'Could not add the list to this slip.',
      ),

    addExtra: (tripId, input) =>
      mutate(tripId, () => tripRepository.addExtra(tripId, input).then(() => undefined), 'Could not add the charge.'),

    updateExtra: (tripId, extraId, input) =>
      mutate(tripId, () => tripRepository.updateExtra(extraId, input), 'Could not save the charge.'),

    deleteExtra: (tripId, extraId) =>
      mutate(tripId, () => tripRepository.deleteExtra(extraId), 'Could not remove the charge.'),
  };
});
