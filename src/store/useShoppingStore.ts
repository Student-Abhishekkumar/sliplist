import { create } from 'zustand';
import {
  tripRepository,
  type CreateExtraInput,
  type ShoppingData,
  type UpdateExtraInput,
} from '../repositories';
import { getErrorMessage } from '../utils/errors';

export interface ShoppingStoreState {
  data: ShoppingData | null;
  loading: boolean;
  saving: boolean;
  error: string | null;

  clearError: () => void;
  clearShopping: () => void;
  loadShopping: (tripId: string) => Promise<void>;

  updatePrice: (tripId: string, groupId: string, pricePaise: number) => Promise<boolean>;
  toggleBought: (tripId: string, groupId: string, bought: boolean) => Promise<boolean>;
  setParticipants: (tripId: string, groupId: string, personIds: string[]) => Promise<boolean>;

  addExtra: (tripId: string, input: CreateExtraInput) => Promise<boolean>;
  updateExtra: (tripId: string, extraId: string, input: UpdateExtraInput) => Promise<boolean>;
  deleteExtra: (tripId: string, extraId: string) => Promise<boolean>;
}

/** Reload the shopping snapshot for a trip; null if the trip disappeared. */
async function fetchShopping(tripId: string): Promise<ShoppingData | null> {
  return tripRepository.getShoppingData(tripId);
}

export const useShoppingStore = create<ShoppingStoreState>()((set) => {
  // Shared helper for mutations: toggle saving, run the write, reload data.
  const mutate = async (
    tripId: string,
    action: () => Promise<void>,
    fallbackMessage: string,
  ): Promise<boolean> => {
    set({ saving: true, error: null });
    try {
      await action();
      const data = await fetchShopping(tripId);
      set({ data, saving: false });
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, fallbackMessage) });
      return false;
    }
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
        set({ data, loading: false });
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

    toggleBought: (tripId, groupId, bought) =>
      mutate(
        tripId,
        () => tripRepository.setGroupBought(groupId, bought),
        'Could not update the item.',
      ),

    setParticipants: (tripId, groupId, personIds) =>
      mutate(
        tripId,
        () => tripRepository.setGroupParticipants(groupId, personIds),
        'Could not save the people.',
      ),

    addExtra: (tripId, input) =>
      mutate(tripId, () => tripRepository.addExtra(tripId, input).then(() => undefined), 'Could not add the charge.'),

    updateExtra: (tripId, extraId, input) =>
      mutate(tripId, () => tripRepository.updateExtra(extraId, input), 'Could not save the charge.'),

    deleteExtra: (tripId, extraId) =>
      mutate(tripId, () => tripRepository.deleteExtra(extraId), 'Could not remove the charge.'),
  };
});
