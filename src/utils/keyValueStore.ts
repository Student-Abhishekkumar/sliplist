import type { MMKV } from 'react-native-mmkv';
import { logWarning } from './errors';

let instance: MMKV | null = null;
let unavailable = false;

/**
 * Lazily create the MMKV instance used for settings only (the database lives
 * in expo-sqlite). Loading lazily means the app can still boot in a client
 * without the native MMKV module — settings just won't persist there.
 */
export function getSettingsStorage(): MMKV | null {
  if (instance) return instance;
  if (unavailable) return null;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
    instance = createMMKV({ id: 'sliplist-settings' });
    return instance;
  } catch (error) {
    unavailable = true;
    logWarning('MMKV unavailable — settings will not persist in this build.', error);
    return null;
  }
}
