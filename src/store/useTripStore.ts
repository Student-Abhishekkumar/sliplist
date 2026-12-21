import { create } from 'zustand';
import type { Trip, TripStatus } from '../db/models';
import { t } from '../i18n';
import {
  tripRepository,
  type CreateItemInput,
  type CreatePersonInput,
  type CreateTripInput,
  type CreateTripWithPeopleInput,
  type DraftPersonInput,
  type TripDetail,
  type TripSummary,
  type UpdateItemInput,
  type UpdatePersonInput,
  type UpdateTripInput,
} from '../repositories';
import { getErrorMessage, logWarning } from '../utils/errors';

export interface TripStoreState {
  trips: TripSummary[];
  history: TripSummary[];
  activeTrip: TripDetail | null;
  catalogNames: string[];

  tripsLoading: boolean;
  historyLoading: boolean;
  detailLoading: boolean;
  saving: boolean;
  error: string | null;

  clearError: () => void;
  loadTrips: () => Promise<void>;
  loadHistory: (search?: string) => Promise<void>;
  loadTrip: (tripId: string) => Promise<void>;
  clearActiveTrip: () => void;
  loadCatalogNames: () => Promise<void>;

  createTrip: (input: CreateTripInput) => Promise<Trip | null>;
  /** Create a trip with its default person atomically (market slip flow). */
  createMarketSlip: (input: CreateTripInput, personName: string) => Promise<Trip | null>;
  /** Save a brand-new Paste-to-List draft (trip + people + items) atomically. */
  saveNewDraft: (input: CreateTripWithPeopleInput) => Promise<Trip | null>;
  /** Append a Paste-to-List draft's people/items to an existing trip atomically. */
  saveDraftAdditions: (tripId: string, people: DraftPersonInput[]) => Promise<boolean>;
  updateTrip: (tripId: string, input: UpdateTripInput) => Promise<boolean>;
  deleteTrip: (tripId: string) => Promise<boolean>;
  setTripStatus: (tripId: string, status: TripStatus) => Promise<boolean>;

  addPerson: (tripId: string, input: CreatePersonInput) => Promise<boolean>;
  updatePerson: (tripId: string, personId: string, input: UpdatePersonInput) => Promise<boolean>;
  deletePerson: (tripId: string, personId: string) => Promise<boolean>;

  addItem: (tripId: string, personId: string, input: CreateItemInput) => Promise<boolean>;
  updateItem: (tripId: string, itemId: string, input: UpdateItemInput) => Promise<boolean>;
  deleteItem: (tripId: string, itemId: string) => Promise<boolean>;
}

/**
 * Reload the open trip after a mutation so every screen sees fresh people
 * and items. Returns null if the trip no longer exists.
 */
async function fetchDetail(tripId: string): Promise<TripDetail | null> {
  return tripRepository.getTripDetail(tripId);
}

let historyRequestId = 0;

export const useTripStore = create<TripStoreState>()((set) => ({
  trips: [],
  history: [],
  activeTrip: null,
  catalogNames: [],

  tripsLoading: false,
  historyLoading: false,
  detailLoading: false,
  saving: false,
  error: null,

  clearError: () => set({ error: null }),

  loadTrips: async () => {
    set({ tripsLoading: true, error: null });
    try {
      const trips = await tripRepository.listTrips({ status: 'open' });
      set({ trips, tripsLoading: false });
    } catch (error) {
      set({ tripsLoading: false, error: getErrorMessage(error, 'Could not load your trips.') });
    }
  },

  loadHistory: async (search) => {
    const requestId = ++historyRequestId;
    set({ historyLoading: true, error: null });
    try {
      const history = await tripRepository.listHistory(search);
      if (requestId !== historyRequestId) return;
      set({ history, historyLoading: false });
    } catch (error) {
      if (requestId !== historyRequestId) return;
      set({ historyLoading: false, error: getErrorMessage(error, 'Could not load your history.') });
    }
  },

  loadTrip: async (tripId) => {
    set((state) => ({
      detailLoading: true,
      error: null,
      // Avoid flashing the previously opened trip while the new one loads.
      activeTrip: state.activeTrip?.trip.id === tripId ? state.activeTrip : null,
    }));
    try {
      const activeTrip = await fetchDetail(tripId);
      set({
        activeTrip,
        detailLoading: false,
        ...(activeTrip === null ? { error: t('tripDetail.notFoundMessage') } : {}),
      });
    } catch (error) {
      set({ detailLoading: false, error: getErrorMessage(error, 'Could not load this trip.') });
    }
  },

  clearActiveTrip: () => set({ activeTrip: null, detailLoading: false }),

  loadCatalogNames: async () => {
    try {
      const catalogNames = await tripRepository.listCatalogNames();
      set({ catalogNames });
    } catch (error) {
      // Suggestions are a convenience; failing to load them must not block pasting.
      logWarning('loadCatalogNames', error);
    }
  },

  createTrip: async (input) => {
    set({ saving: true, error: null });
    try {
      const trip = await tripRepository.createTrip(input);
      set({ saving: false });
      return trip;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not create the trip.') });
      return null;
    }
  },

  createMarketSlip: async (input, personName) => {
    set({ saving: true, error: null });
    try {
      const trip = await tripRepository.createTripWithPerson(input, {
        name: personName,
        phone: null,
      });
      set({ saving: false });
      return trip;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not create the trip.') });
      return null;
    }
  },

  saveNewDraft: async (input) => {
    set({ saving: true, error: null });
    try {
      const trip = await tripRepository.createTripWithPeople(input);
      const activeTrip = await fetchDetail(trip.id);
      set({ saving: false, activeTrip });
      return trip;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not save the list.') });
      return null;
    }
  },

  saveDraftAdditions: async (tripId, people) => {
    set({ saving: true, error: null });
    try {
      await tripRepository.addPeopleToTrip(tripId, people);
      const activeTrip = await fetchDetail(tripId);
      set({ saving: false, activeTrip });
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not add the list to this trip.') });
      return false;
    }
  },

  updateTrip: async (tripId, input) => {
    set({ saving: true, error: null });
    try {
      await tripRepository.updateTrip(tripId, input);
      const activeTrip = await fetchDetail(tripId);
      set({ activeTrip, saving: false });
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not save the trip.') });
      return false;
    }
  },

  deleteTrip: async (tripId) => {
    set({ saving: true, error: null });
    try {
      await tripRepository.deleteTrip(tripId);
      set((state) => ({
        saving: false,
        trips: state.trips.filter((trip) => trip.id !== tripId),
        history: state.history.filter((trip) => trip.id !== tripId),
        activeTrip: state.activeTrip?.trip.id === tripId ? null : state.activeTrip,
      }));
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not delete the trip.') });
      return false;
    }
  },

  setTripStatus: async (tripId, status) => {
    set({ saving: true, error: null });
    try {
      await tripRepository.updateTrip(tripId, { status });
      const detail = await fetchDetail(tripId);
      set((state) => ({
        saving: false,
        activeTrip: state.activeTrip?.trip.id === tripId ? detail : state.activeTrip,
        // The trip moves between Active and History lists.
        trips:
          status === 'completed'
            ? state.trips.filter((trip) => trip.id !== tripId)
            : state.trips,
        history:
          status === 'open'
            ? state.history.filter((trip) => trip.id !== tripId)
            : state.history,
      }));
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not update the trip.') });
      return false;
    }
  },

  addPerson: async (tripId, input) => {
    set({ saving: true, error: null });
    try {
      await tripRepository.addPerson(tripId, input);
      const activeTrip = await fetchDetail(tripId);
      set({ activeTrip, saving: false });
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not add the person.') });
      return false;
    }
  },

  updatePerson: async (tripId, personId, input) => {
    set({ saving: true, error: null });
    try {
      await tripRepository.updatePerson(personId, input);
      const activeTrip = await fetchDetail(tripId);
      set({ activeTrip, saving: false });
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not save the person.') });
      return false;
    }
  },

  deletePerson: async (tripId, personId) => {
    set({ saving: true, error: null });
    try {
      await tripRepository.deletePerson(personId);
      const activeTrip = await fetchDetail(tripId);
      set({ activeTrip, saving: false });
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not remove the person.') });
      return false;
    }
  },

  addItem: async (tripId, personId, input) => {
    set({ saving: true, error: null });
    try {
      await tripRepository.addItem(personId, input);
      const activeTrip = await fetchDetail(tripId);
      set({ activeTrip, saving: false });
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not add the item.') });
      return false;
    }
  },

  updateItem: async (tripId, itemId, input) => {
    set({ saving: true, error: null });
    try {
      await tripRepository.updateItem(itemId, input);
      const activeTrip = await fetchDetail(tripId);
      set({ activeTrip, saving: false });
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not save the item.') });
      return false;
    }
  },

  deleteItem: async (tripId, itemId) => {
    set({ saving: true, error: null });
    try {
      await tripRepository.deleteItem(itemId);
      const activeTrip = await fetchDetail(tripId);
      set({ activeTrip, saving: false });
      return true;
    } catch (error) {
      set({ saving: false, error: getErrorMessage(error, 'Could not remove the item.') });
      return false;
    }
  },
}));

// Convenience selector used by screens that only need to know if a request is in flight.
export const selectIsBusy = (state: TripStoreState): boolean => state.saving || state.detailLoading;

export type { TripStatus };
export type { TripSummary };
