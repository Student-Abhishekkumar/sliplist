import { useSyncExternalStore } from 'react';
import { getLanguage, subscribeToLanguage, type Language } from '../i18n';

/**
 * Re-renders a component when the active language changes. Screens call this
 * so Phase 6 can switch English <-> Hindi without restarting the app.
 */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribeToLanguage, getLanguage, getLanguage);
}
