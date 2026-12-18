import { create } from 'zustand';
import type { Slip, SlipCounter } from '../db/models';
import {
  tripRepository,
  type SlipDefaultsInput,
  type UpdateSlipInput,
} from '../repositories';
import { getErrorMessage, logWarning } from '../utils/errors';
import { t } from '../i18n';
import { DEFAULT_SLIP_PROFILE, type SlipProfile } from '../utils/slipProfile';
import { useSettingsStore } from './useSettingsStore';

export interface SlipStoreState {
  /** Slip for the currently opened trip, or null before it loads. */
  slip: Slip | null;
  slipTripId: string | null;
  loadingSlip: boolean;
  savingSlip: boolean;
  slipError: string | null;

  counter: SlipCounter | null;
  counterLoaded: boolean;
  counterSaving: boolean;
  counterError: string | null;

  loadSlipForTrip: (tripId: string) => Promise<Slip | null>;
  saveSlip: (tripId: string, input: UpdateSlipInput) => Promise<Slip | null>;
  clearSlip: () => void;
  clearSlipError: () => void;

  loadSlipCounter: () => Promise<void>;
  resetSlipCounter: (prefix: string) => Promise<SlipCounter | null>;
  clearCounterError: () => void;
}

function defaultsFromProfile(profile: SlipProfile): SlipDefaultsInput {
  return {
    shopName: profile.shopName,
    shopAddress: profile.shopAddress,
    shopPhone: profile.shopPhone,
    buyerName: profile.buyerName,
    buyerPhone: profile.buyerPhone,
    paymentMode: profile.paymentMode,
    gstin: profile.gstin,
    gstinVisible: profile.gstinVisible,
    note: profile.note,
    logoUri: profile.logoUri,
    hideFlags: { ...profile.hideFlags },
  };
}

export const useSlipStore = create<SlipStoreState>()((set, get) => ({
  slip: null,
  slipTripId: null,
  loadingSlip: false,
  savingSlip: false,
  slipError: null,

  counter: null,
  counterLoaded: false,
  counterSaving: false,
  counterError: null,

  loadSlipForTrip: async (tripId) => {
    set((state) => ({
      loadingSlip: true,
      slipError: null,
      slipTripId: tripId,
      // Don't flash a previously opened trip's slip while loading.
      slip: state.slipTripId === tripId ? state.slip : null,
    }));
    try {
      let slip = await tripRepository.getSlip(tripId);
      if (!slip) {
        const profile = useSettingsStore.getState().slipProfile ?? DEFAULT_SLIP_PROFILE;
        slip = await tripRepository.ensureSlip(tripId, {
          prefix: profile.slipPrefix,
          defaults: defaultsFromProfile(profile),
        });
      }
      set({ slip, slipTripId: tripId, loadingSlip: false });
      return slip;
    } catch (error) {
      set({
        loadingSlip: false,
        slipError: getErrorMessage(error, t('slip.loadError')),
      });
      return null;
    }
  },

  saveSlip: async (tripId, input) => {
    set({ savingSlip: true, slipError: null });
    try {
      const updated = await tripRepository.updateSlip(tripId, input);
      set((state) => ({
        savingSlip: false,
        slip: state.slipTripId === tripId ? updated : state.slip,
      }));
      return updated;
    } catch (error) {
      set({
        savingSlip: false,
        slipError: getErrorMessage(error, t('slip.saveError')),
      });
      return null;
    }
  },

  clearSlip: () =>
    set({
      slip: null,
      slipTripId: null,
      loadingSlip: false,
      savingSlip: false,
      slipError: null,
    }),

  clearSlipError: () => set({ slipError: null }),

  loadSlipCounter: async () => {
    set({ counterError: null });
    try {
      const counter = await tripRepository.getSlipCounter();
      set({ counter, counterLoaded: true });
    } catch (error) {
      logWarning('slip.counter', error);
      set({ counterLoaded: true, counterError: t('slip.counterLoadError') });
    }
  },

  resetSlipCounter: async (prefix) => {
    set({ counterSaving: true, counterError: null });
    try {
      const counter = await tripRepository.resetSlipCounter(prefix);
      set({ counter, counterLoaded: true, counterSaving: false });
      return counter;
    } catch (error) {
      set({
        counterSaving: false,
        counterError: getErrorMessage(error, t('slip.counterError')),
      });
      return null;
    }
  },

  clearCounterError: () => set({ counterError: null }),
}));

/** Convenience for non-render code paths (e.g. a screen's unmount flush). */
export function saveSlipNow(tripId: string, input: UpdateSlipInput): Promise<Slip | null> {
  return useSlipStore.getState().saveSlip(tripId, input);
}

export function getActiveSlip(tripId: string): Slip | null {
  const state = getSlipStoreSnapshot();
  return state.slipTripId === tripId ? state.slip : null;
}

function getSlipStoreSnapshot(): SlipStoreState {
  return useSlipStore.getState();
}
