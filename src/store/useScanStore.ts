import { create } from 'zustand';
import { createId } from '../utils/id';
import {
  MAX_SCAN_PAGES,
  type ScanPageSource,
  type ScanPageStatus,
} from '../utils/scan';

/**
 * Scan-to-List keeps the captured pages and their OCR text in memory while the
 * user moves between capture and review. Nothing is written to SQLite until the
 * resulting draft is confirmed on the review screen.
 */

export interface ScanPage {
  id: string;
  uri: string;
  source: ScanPageSource;
  text: string;
  status: ScanPageStatus;
  error: string | null;
}

export interface ScanSession {
  id: string;
  targetTripId: string | null;
  initialTitle: string | null;
  initialDate: string | null;
  pages: ScanPage[];
  createdAt: string;
}

export interface StartScanSessionInput {
  targetTripId?: string | null;
  initialTitle?: string | null;
  initialDate?: string | null;
}

export interface AddScanPageInput {
  uri: string;
  source: ScanPageSource;
}

export interface ScanStoreState {
  session: ScanSession | null;
  startSession: (input?: StartScanSessionInput) => string;
  addPages: (pages: readonly AddScanPageInput[]) => number;
  removePage: (pageId: string) => void;
  markPageDone: (pageId: string, text: string) => void;
  markPageError: (pageId: string, error: string) => void;
  clearSession: () => void;
}

export const useScanStore = create<ScanStoreState>()((set, get) => ({
  session: null,

  startSession: (input) => {
    const session: ScanSession = {
      id: createId('scan'),
      targetTripId: input?.targetTripId ?? null,
      initialTitle: input?.initialTitle ?? null,
      initialDate: input?.initialDate ?? null,
      pages: [],
      createdAt: new Date().toISOString(),
    };
    set({ session });
    return session.id;
  },

  addPages: (input) => {
    const current = get().session;
    if (!current || input.length === 0) return 0;
    const remaining = Math.max(0, MAX_SCAN_PAGES - current.pages.length);
    const accepted = input.slice(0, remaining);
    if (accepted.length === 0) return 0;
    const pages: ScanPage[] = accepted.map((page) => ({
      id: createId('scanpage'),
      uri: page.uri,
      source: page.source,
      text: '',
      status: 'pending',
      error: null,
    }));
    set({ session: { ...current, pages: [...current.pages, ...pages] } });
    return pages.length;
  },

  removePage: (pageId) => {
    const current = get().session;
    if (!current || !current.pages.some((page) => page.id === pageId)) return;
    set({
      session: {
        ...current,
        pages: current.pages.filter((page) => page.id !== pageId),
      },
    });
  },

  markPageDone: (pageId, text) => {
    const current = get().session;
    if (!current || !current.pages.some((page) => page.id === pageId)) return;
    set({
      session: {
        ...current,
        pages: current.pages.map((page) =>
          page.id === pageId ? { ...page, status: 'done', text, error: null } : page,
        ),
      },
    });
  },

  markPageError: (pageId, error) => {
    const current = get().session;
    if (!current || !current.pages.some((page) => page.id === pageId)) return;
    set({
      session: {
        ...current,
        pages: current.pages.map((page) =>
          page.id === pageId
            ? { ...page, status: 'error', text: '', error }
            : page,
        ),
      },
    });
  },

  clearSession: () => set({ session: null }),
}));
