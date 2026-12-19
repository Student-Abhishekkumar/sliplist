const mockRows = new Map<string, string>();
const mockOpenDatabaseSync = jest.fn();

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: (...args: unknown[]) => mockOpenDatabaseSync(...args),
}));

function makeFakeDb() {
  return {
    execSync: jest.fn(),
    getFirstSync: jest.fn((_sql: string, key: string) => {
      const value = mockRows.get(key);
      return value === undefined ? null : { value };
    }),
    runSync: jest.fn((sql: string, key: string, value?: string) => {
      if (sql.startsWith('INSERT')) {
        mockRows.set(key, value ?? '');
      } else if (sql.startsWith('DELETE')) {
        mockRows.delete(key);
      }
    }),
  };
}

describe('keyValueStore', () => {
  beforeEach(() => {
    jest.resetModules();
    mockRows.clear();
    mockOpenDatabaseSync.mockReset();
  });

  it('opens the settings DB once and persists string/boolean values', () => {
    const fakeDb = makeFakeDb();
    mockOpenDatabaseSync.mockReturnValue(fakeDb);

    const { getSettingsStorage } = require('../keyValueStore') as typeof import('../keyValueStore');
    const storage = getSettingsStorage();
    expect(storage).not.toBeNull();
    expect(mockOpenDatabaseSync).toHaveBeenCalledTimes(1);
    expect(mockOpenDatabaseSync).toHaveBeenCalledWith('sliplist-settings.db');
    expect(fakeDb.execSync).toHaveBeenCalledWith(
      expect.stringContaining('CREATE TABLE IF NOT EXISTS settings'),
    );

    expect(storage!.getString('missing')).toBeUndefined();

    storage!.set('language', 'hi');
    expect(storage!.getString('language')).toBe('hi');

    storage!.set('app_lock_enabled', true);
    expect(storage!.getBoolean('app_lock_enabled')).toBe(true);
    expect(storage!.getString('app_lock_enabled')).toBe('true');

    storage!.set('app_lock_enabled', false);
    expect(storage!.getBoolean('app_lock_enabled')).toBe(false);

    storage!.remove('app_lock_enabled');
    expect(storage!.getBoolean('app_lock_enabled')).toBeUndefined();
    expect(storage!.getString('language')).toBe('hi');

    // Cached instance: no second native open.
    expect(getSettingsStorage()).toBe(storage);
    expect(mockOpenDatabaseSync).toHaveBeenCalledTimes(1);
  });

  it('returns null instead of crashing when SQLite cannot open', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockOpenDatabaseSync.mockImplementation(() => {
      throw new Error('native module unavailable');
    });

    const { getSettingsStorage } = require('../keyValueStore') as typeof import('../keyValueStore');
    expect(getSettingsStorage()).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
