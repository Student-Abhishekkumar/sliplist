import { create } from 'zustand';
import type { RoundOffMode } from '../db/models';
import { isRoundOffMode } from '../db/models';
import { DEFAULT_LANGUAGE, setLanguage, type Language } from '../i18n';
import { logWarning } from '../utils/errors';
import { getSettingsStorage } from '../utils/keyValueStore';

const KEYS = {
  upiId: 'upi_id',
  language: 'language',
  roundOffDefault: 'round_off_default',
  appLockEnabled: 'app_lock_enabled',
  lastBackupAt: 'last_backup_at',
} as const;

export interface SettingsState {
  hydrated: boolean;
  upiId: string;
  language: Language;
  roundOffDefault: RoundOffMode;
  appLockEnabled: boolean;
  lastBackupAt: string | null;

  hydrate: () => void;
  setUpiId: (value: string) => void;
  setAppLanguage: (value: Language) => void;
  setRoundOffDefault: (value: RoundOffMode) => void;
  setAppLockEnabled: (value: boolean) => void;
  setLastBackupAt: (value: string | null) => void;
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
export const useSettingsStore = create<SettingsState>()((set) => ({
  hydrated: false,
  upiId: '',
  language: DEFAULT_LANGUAGE,
  roundOffDefault: 'none',
  appLockEnabled: false,
  lastBackupAt: null,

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

      setLanguage(language);
      set({
        hydrated: true,
        upiId: storage.getString(KEYS.upiId) ?? '',
        language,
        roundOffDefault,
        appLockEnabled: storage.getBoolean(KEYS.appLockEnabled) ?? false,
        lastBackupAt,
      });
    } catch (error) {
      logWarning('Could not read settings', error);
      set({ hydrated: true });
    }
  },

  setUpiId: (value) => {
    set({ upiId: value });
    persistString(KEYS.upiId, value);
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
}));
