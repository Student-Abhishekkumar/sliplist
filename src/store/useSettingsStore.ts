import { create } from 'zustand';
import type { RoundOffMode } from '../db/models';
import { isRoundOffMode } from '../db/models';
import { DEFAULT_LANGUAGE, setLanguage, type Language } from '../i18n';
import { logWarning } from '../utils/errors';
import { getSettingsStorage } from '../utils/keyValueStore';
import {
  parseSlipProfile,
  serializeSlipProfile,
  type SlipProfile,
} from '../utils/slipProfile';

const KEYS = {
  upiId: 'upi_id',
  language: 'language',
  roundOffDefault: 'round_off_default',
  appLockEnabled: 'app_lock_enabled',
  lastBackupAt: 'last_backup_at',
  slipProfile: 'slip_profile',
  onlineScanEnabled: 'online_scan_enabled',
  scanProxyUrl: 'scan_proxy_url',
} as const;

export interface SettingsState {
  hydrated: boolean;
  upiId: string;
  language: Language;
  roundOffDefault: RoundOffMode;
  appLockEnabled: boolean;
  lastBackupAt: string | null;
  slipProfile: SlipProfile;
  /** Reserved for Scan-to-List (v2 step 5): allow OCR via the configured proxy. */
  onlineScanEnabled: boolean;
  scanProxyUrl: string;

  hydrate: () => void;
  setUpiId: (value: string) => void;
  setAppLanguage: (value: Language) => void;
  setRoundOffDefault: (value: RoundOffMode) => void;
  setAppLockEnabled: (value: boolean) => void;
  setLastBackupAt: (value: string | null) => void;
  updateSlipProfile: (patch: Partial<SlipProfile>) => void;
  setOnlineScanEnabled: (value: boolean) => void;
  setScanProxyUrl: (value: string) => void;
}

function persistString(key: string, value: string): void {
  try {
    getSettingsStorage()?.set(key, value);
  } catch (error) {
    logWarning(`Could not persist setting "${key}"`, error);
  }
}

function persistBoolean(key: string, value: boolean): void {
  try {
    getSettingsStorage()?.set(key, value);
  } catch (error) {
    logWarning(`Could not persist setting "${key}"`, error);
  }
}

function persistRemove(key: string): void {
  try {
    getSettingsStorage()?.remove(key);
  } catch (error) {
    logWarning(`Could not clear setting "${key}"`, error);
  }
}

/**
 * Settings live in MMKV so they load synchronously and never touch the
 * relational database. Missing native MMKV (e.g. Expo Go) falls back to
 * in-memory defaults for the session.
 */
export const useSettingsStore = create<SettingsState>()((set, get) => ({
  hydrated: false,
  upiId: '',
  language: DEFAULT_LANGUAGE,
  roundOffDefault: 'none',
  appLockEnabled: false,
  lastBackupAt: null,
  slipProfile: parseSlipProfile(null),
  onlineScanEnabled: false,
  scanProxyUrl: '',

  hydrate: () => {
    try {
      const storage = getSettingsStorage();
      if (!storage) {
        set({ hydrated: true });
        return;
      }

      const storedLanguage = storage.getString(KEYS.language);
      const language: Language = storedLanguage === 'hi' ? 'hi' : 'en';
      const storedRoundOff = storage.getString(KEYS.roundOffDefault);
      const roundOffDefault: RoundOffMode =
        storedRoundOff && isRoundOffMode(storedRoundOff) ? storedRoundOff : 'none';
      const lastBackupAt = storage.getString(KEYS.lastBackupAt) ?? null;

      const storedProfile = parseSlipProfile(storage.getString(KEYS.slipProfile));
      // Older builds stored only the UPI ID in its own key; keep it in sync.
      const storedUpiId = storage.getString(KEYS.upiId);
      const upiId = storedUpiId ?? storedProfile.upiId;
      const slipProfile: SlipProfile = { ...storedProfile, upiId };

      setLanguage(language);
      set({
        hydrated: true,
        upiId,
        language,
        roundOffDefault,
        appLockEnabled: storage.getBoolean(KEYS.appLockEnabled) ?? false,
        lastBackupAt,
        slipProfile,
        onlineScanEnabled: storage.getBoolean(KEYS.onlineScanEnabled) ?? false,
        scanProxyUrl: storage.getString(KEYS.scanProxyUrl) ?? '',
      });
    } catch (error) {
      logWarning('Could not read settings', error);
      set({ hydrated: true });
    }
  },

  setUpiId: (value) => {
    const slipProfile = { ...get().slipProfile, upiId: value };
    set({ upiId: value, slipProfile });
    persistString(KEYS.upiId, value);
    persistString(KEYS.slipProfile, serializeSlipProfile(slipProfile));
  },

  setAppLanguage: (value) => {
    set({ language: value });
    setLanguage(value);
    persistString(KEYS.language, value);
  },

  setRoundOffDefault: (value) => {
    set({ roundOffDefault: value });
    persistString(KEYS.roundOffDefault, value);
  },

  setAppLockEnabled: (value) => {
    set({ appLockEnabled: value });
    persistBoolean(KEYS.appLockEnabled, value);
  },

  setLastBackupAt: (value) => {
    set({ lastBackupAt: value });
    if (value === null) persistRemove(KEYS.lastBackupAt);
    else persistString(KEYS.lastBackupAt, value);
  },

  updateSlipProfile: (patch) => {
    const next = parseSlipProfile(serializeSlipProfile({ ...get().slipProfile, ...patch }));
    set({ slipProfile: next, upiId: next.upiId });
    persistString(KEYS.slipProfile, serializeSlipProfile(next));
    persistString(KEYS.upiId, next.upiId);
  },

  setOnlineScanEnabled: (value) => {
    set({ onlineScanEnabled: value });
    persistBoolean(KEYS.onlineScanEnabled, value);
  },

  setScanProxyUrl: (value) => {
    set({ scanProxyUrl: value });
    persistString(KEYS.scanProxyUrl, value);
  },
}));
