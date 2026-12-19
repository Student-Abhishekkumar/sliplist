import { useCallback, useEffect, useState } from 'react';
import { getDatabase } from '../db/database';
import { t } from '../i18n';
import { useSettingsStore } from '../store/useSettingsStore';
import { getErrorMessage, logWarning } from '../utils/errors';

export type BootstrapStatus = 'loading' | 'ready' | 'error';

export interface BootstrapResult {
  status: BootstrapStatus;
  /** Technical detail shown under the friendly error message. */
  detail: string | null;
  retry: () => void;
}

/**
 * Opens and migrates SQLite, then hydrates settings from the local
 * key-value store before any screen renders. Database failure shows a retry screen instead of crashing.
 */
export function useBootstrap(): BootstrapResult {
  const [status, setStatus] = useState<BootstrapStatus>('loading');
  const [detail, setDetail] = useState<string | null>(null);
  const hydrateSettings = useSettingsStore((state) => state.hydrate);

  const boot = useCallback(async () => {
    setStatus('loading');
    setDetail(null);
    try {
      await getDatabase();
      hydrateSettings();
      setStatus('ready');
    } catch (error) {
      logWarning('Database bootstrap failed', error);
      setDetail(getErrorMessage(error, t('bootstrap.errorMessage')));
      setStatus('error');
    }
  }, [hydrateSettings]);

  useEffect(() => {
    void boot();
  }, [boot]);

  const retry = useCallback(() => {
    void boot();
  }, [boot]);

  return { status, detail, retry };
}
