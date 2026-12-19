import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { logWarning } from './errors';

/** Small synchronous key-value contract used by the settings store. */
export interface SettingsStorage {
  getString(key: string): string | undefined;
  getBoolean(key: string): boolean | undefined;
  set(key: string, value: string | boolean): void;
  remove(key: string): void;
}

let instance: SettingsStorage | null = null;
let unavailable = false;

function createSqliteStorage(db: SQLiteDatabase): SettingsStorage {
  const readString = (key: string): string | undefined => {
    const row = db.getFirstSync<{ value: string }>(
      'SELECT value FROM settings WHERE key = ?',
      key,
    );
    return row?.value;
  };

  return {
    getString: readString,
    getBoolean: (key) => {
      const value = readString(key);
      if (value === 'true') return true;
      if (value === 'false') return false;
      return undefined;
    },
    set: (key, value) => {
      const stored = typeof value === 'boolean' ? (value ? 'true' : 'false') : value;
      db.runSync(
        'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
        key,
        stored,
      );
    },
    remove: (key) => {
      db.runSync('DELETE FROM settings WHERE key = ?', key);
    },
  };
}

/**
 * Lazily open a tiny SQLite key-value database for settings. expo-sqlite is
 * available in Expo Go and development builds, so settings persist everywhere
 * without requiring a separate native key-value module.
 */
export function getSettingsStorage(): SettingsStorage | null {
  if (instance) return instance;
  if (unavailable) return null;

  try {
    const db = openDatabaseSync('sliplist-settings.db');
    db.execSync(
      'PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);',
    );
    instance = createSqliteStorage(db);
    return instance;
  } catch (error) {
    unavailable = true;
    logWarning('Settings storage unavailable — settings will not persist in this build.', error);
    return null;
  }
}
