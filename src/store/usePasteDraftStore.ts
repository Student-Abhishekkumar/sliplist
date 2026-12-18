import { create } from 'zustand';
import type {
  CreateItemInput,
  CreatePersonInput,
  UpdateItemInput,
  UpdatePersonInput,
} from '../repositories';
import { createId } from '../utils/id';
import type { ParseConfidence, ParsedPasteList, UnassignedEntry } from '../utils/pasteParser';
import type { Unit } from '../utils/quantity';
import { cleanName } from '../utils/text';

/**
 * Paste-to-List keeps its editable draft entirely in memory. Nothing reaches
 * SQLite until the user confirms the draft on the review screen.
 */

export interface DraftItem {
  id: string;
  name: string;
  qtyMilli: number;
  unit: Unit;
  note: string | null;
  /** Preserved from the parser so the review screen can point out guesses. */
  confidence?: ParseConfidence;
  suggestion?: string;
  sourceLine?: string;
}

export interface DraftScanPage {
  id: string;
  uri: string;
}

export interface DraftPerson {
  id: string;
  name: string;
  phone: string | null;
  items: DraftItem[];
}

export interface PasteDraft {
  id: string;
  /** Null for a brand-new trip; otherwise the existing trip to append to. */
  targetTripId: string | null;
  targetTripTitle: string;
  title: string;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  people: DraftPerson[];
  /** Lines the parser could not turn into items; never silently dropped. */
  unassigned: UnassignedEntry[];
  /** Original page images for a Scan-to-List draft, shown during review. */
  scanPages?: DraftScanPage[];
  createdAt: string;
}

export interface BuildPasteDraftInput {
  targetTripId?: string | null;
  targetTripTitle?: string;
  title: string;
  date: string;
  parsed: ParsedPasteList;
  scanPages?: readonly DraftScanPage[];
}

/** Convert parser output into an editable, in-memory draft. */
export function buildPasteDraft(input: BuildPasteDraftInput): PasteDraft {
  return {
    id: createId('pdraft'),
    targetTripId: input.targetTripId ?? null,
    targetTripTitle: input.targetTripTitle ?? '',
    title: input.title,
    date: input.date,
    people: input.parsed.people.map((person) => ({
      id: createId('dperson'),
      name: person.name,
      phone: null,
      items: person.items.map((item) => ({
        id: createId('ditem'),
        name: item.name,
        qtyMilli: item.qtyMilli,
        unit: item.unit,
        note: null,
        confidence: item.confidence,
        ...(item.suggestion === undefined ? {} : { suggestion: item.suggestion }),
        sourceLine: item.sourceLine,
      })),
    })),
    unassigned: input.parsed.unassigned.map((entry) => ({ ...entry })),
    ...(input.scanPages && input.scanPages.length > 0
      ? { scanPages: input.scanPages.map((page) => ({ id: page.id, uri: page.uri })) }
      : {}),
    createdAt: new Date().toISOString(),
  };
}

export interface PasteDraftStoreState {
  draft: PasteDraft | null;
  setDraft: (draft: PasteDraft) => void;
  clearDraft: () => void;
  updateDraftTrip: (draftId: string, input: { title?: string; date?: string }) => void;
  addDraftPerson: (draftId: string, input: CreatePersonInput) => string | null;
  updateDraftPerson: (draftId: string, personId: string, input: UpdatePersonInput) => boolean;
  deleteDraftPerson: (draftId: string, personId: string) => void;
  addDraftItem: (draftId: string, personId: string, input: CreateItemInput) => string | null;
  updateDraftItem: (draftId: string, itemId: string, input: UpdateItemInput) => boolean;
  deleteDraftItem: (draftId: string, itemId: string) => void;
}

export const usePasteDraftStore = create<PasteDraftStoreState>()((set, get) => ({
  draft: null,

  setDraft: (draft) => set({ draft }),
  clearDraft: () => set({ draft: null }),

  updateDraftTrip: (draftId, input) => {
    const current = get().draft;
    if (!current || current.id !== draftId) return;
    const title = input.title === undefined ? current.title : cleanName(input.title);
    if (title === '') return;
    const date = input.date === undefined ? current.date : input.date;
    set({ draft: { ...current, title, date } });
  },

  addDraftPerson: (draftId, input) => {
    const current = get().draft;
    if (!current || current.id !== draftId) return null;
    const name = cleanName(input.name);
    if (name === '') return null;
    const person: DraftPerson = {
      id: createId('dperson'),
      name,
      phone: input.phone ?? null,
      items: [],
    };
    set({ draft: { ...current, people: [...current.people, person] } });
    return person.id;
  },

  updateDraftPerson: (draftId, personId, input) => {
    const current = get().draft;
    if (!current || current.id !== draftId) return false;
    const person = current.people.find((entry) => entry.id === personId);
    if (!person) return false;
    const name = input.name === undefined ? person.name : cleanName(input.name);
    if (name === '') return false;
    const phone = input.phone === undefined ? person.phone : input.phone;
    set({
      draft: {
        ...current,
        people: current.people.map((entry) =>
          entry.id === personId ? { ...entry, name, phone } : entry,
        ),
      },
    });
    return true;
  },

  deleteDraftPerson: (draftId, personId) => {
    const current = get().draft;
    if (!current || current.id !== draftId) return;
    set({
      draft: {
        ...current,
        people: current.people.filter((entry) => entry.id !== personId),
      },
    });
  },

  addDraftItem: (draftId, personId, input) => {
    const current = get().draft;
    if (!current || current.id !== draftId) return null;
    if (!current.people.some((entry) => entry.id === personId)) return null;
    const name = cleanName(input.name);
    if (name === '') return null;
    const item: DraftItem = {
      id: createId('ditem'),
      name,
      qtyMilli: input.qtyMilli,
      unit: input.unit,
      note: input.note ?? null,
    };
    set({
      draft: {
        ...current,
        people: current.people.map((person) =>
          person.id === personId ? { ...person, items: [...person.items, item] } : person,
        ),
      },
    });
    return item.id;
  },

  updateDraftItem: (draftId, itemId, input) => {
    const current = get().draft;
    if (!current || current.id !== draftId) return false;
    const owner = current.people.find((person) => person.items.some((item) => item.id === itemId));
    const existing = owner?.items.find((item) => item.id === itemId);
    if (!owner || !existing) return false;
    const name = input.name === undefined ? existing.name : cleanName(input.name);
    if (name === '') return false;
    // Once the user edits an item, its parser guess/suggestion is resolved.
    const {
      confidence: _confidence,
      suggestion: _suggestion,
      sourceLine: _sourceLine,
      ...base
    } = existing;
    const updated: DraftItem = {
      ...base,
      name,
      qtyMilli: input.qtyMilli === undefined ? existing.qtyMilli : input.qtyMilli,
      unit: input.unit === undefined ? existing.unit : input.unit,
      note: input.note === undefined ? existing.note : (input.note ?? null),
    };
    set({
      draft: {
        ...current,
        people: current.people.map((person) =>
          person.id === owner.id
            ? {
                ...person,
                items: person.items.map((item) => (item.id === itemId ? updated : item)),
              }
            : person,
        ),
      },
    });
    return true;
  },

  deleteDraftItem: (draftId, itemId) => {
    const current = get().draft;
    if (!current || current.id !== draftId) return;
    set({
      draft: {
        ...current,
        people: current.people.map((person) => ({
          ...person,
          items: person.items.filter((item) => item.id !== itemId),
        })),
      },
    });
  },
}));
