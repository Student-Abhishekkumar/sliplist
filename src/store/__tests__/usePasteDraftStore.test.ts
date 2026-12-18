import type { ParsedPasteList } from '../../utils/pasteParser';
import { buildPasteDraft, usePasteDraftStore } from '../usePasteDraftStore';

const parsed: ParsedPasteList = {
  people: [
    {
      name: 'Rahul',
      items: [
        {
          name: 'Rice',
          qty: 2,
          qtyMilli: 2000,
          unit: 'kg',
          confidence: 'high',
          sourceLine: '2kg rice',
          suggestion: 'Basmati Rice',
        },
        {
          name: 'Milk',
          qty: 1,
          qtyMilli: 1000,
          unit: 'piece',
          confidence: 'low',
          sourceLine: 'milk',
        },
      ],
    },
    {
      name: 'Priya',
      items: [
        {
          name: 'Eggs',
          qty: 1,
          qtyMilli: 1000,
          unit: 'dozen',
          confidence: 'high',
          sourceLine: '1 dozen eggs',
        },
      ],
    },
  ],
  unassigned: [{ text: '???', sourceLine: '???', reason: 'unrecognized' }],
};

function buildDraft() {
  return buildPasteDraft({
    title: 'Pasted list',
    date: '2026-12-18',
    parsed,
  });
}

function getDraft() {
  const draft = usePasteDraftStore.getState().draft;
  if (!draft) throw new Error('Expected an active draft');
  return draft;
}

describe('usePasteDraftStore — buildPasteDraft', () => {
  it('converts parser output into an editable draft with fresh ids and copies', () => {
    const draft = buildPasteDraft({
      targetTripId: 'trip_1',
      targetTripTitle: 'Sunday run',
      title: 'Pasted list',
      date: '2026-12-18',
      parsed,
    });

    expect(draft.id).toMatch(/^pdraft_/);
    expect(draft.targetTripId).toBe('trip_1');
    expect(draft.targetTripTitle).toBe('Sunday run');
    expect(draft.title).toBe('Pasted list');
    expect(draft.date).toBe('2026-12-18');
    expect(Number.isNaN(Date.parse(draft.createdAt))).toBe(false);

    expect(draft.people.map((person) => person.name)).toEqual(['Rahul', 'Priya']);
    const rahul = draft.people[0];
    const priya = draft.people[1];
    expect(rahul?.id).toMatch(/^dperson_/);
    expect(rahul?.phone).toBeNull();
    expect(rahul?.items.map((item) => item.name)).toEqual(['Rice', 'Milk']);
    expect(rahul?.items[0]).toMatchObject({
      name: 'Rice',
      qtyMilli: 2000,
      unit: 'kg',
      note: null,
      confidence: 'high',
      suggestion: 'Basmati Rice',
      sourceLine: '2kg rice',
    });
    expect(rahul?.items[0]?.id).toMatch(/^ditem_/);
    expect(rahul?.items[1]).toMatchObject({
      name: 'Milk',
      qtyMilli: 1000,
      unit: 'piece',
      confidence: 'low',
      sourceLine: 'milk',
    });
    expect(rahul?.items[1]).not.toHaveProperty('suggestion');
    expect(priya?.items[0]).toMatchObject({ name: 'Eggs', unit: 'dozen' });

    const ids = draft.people.flatMap((person) => [
      person.id,
      ...person.items.map((item) => item.id),
    ]);
    expect(new Set(ids).size).toBe(ids.length);

    expect(draft.unassigned).toEqual(parsed.unassigned);
    expect(draft.unassigned[0]).not.toBe(parsed.unassigned[0]);
  });

  it('defaults target fields and handles an empty parse', () => {
    const draft = buildPasteDraft({
      title: 'Empty',
      date: '2026-12-18',
      parsed: { people: [], unassigned: [] },
    });
    expect(draft.targetTripId).toBeNull();
    expect(draft.targetTripTitle).toBe('');
    expect(draft.people).toEqual([]);
    expect(draft.unassigned).toEqual([]);
  });
});

describe('usePasteDraftStore — draft actions', () => {
  beforeEach(() => {
    usePasteDraftStore.setState({ draft: null });
  });

  it('sets and clears the active draft', () => {
    const store = usePasteDraftStore.getState();
    const draft = buildDraft();
    store.setDraft(draft);
    expect(usePasteDraftStore.getState().draft).toBe(draft);
    store.clearDraft();
    expect(usePasteDraftStore.getState().draft).toBeNull();
  });

  it('updates draft trip fields and ignores invalid or mismatched updates', () => {
    const store = usePasteDraftStore.getState();
    const draft = buildDraft();
    store.setDraft(draft);

    store.updateDraftTrip(draft.id, { title: '  New   title ' });
    expect(getDraft()).toMatchObject({ title: 'New title', date: '2026-12-18' });

    store.updateDraftTrip(draft.id, { date: '2026-12-20' });
    expect(getDraft()).toMatchObject({ title: 'New title', date: '2026-12-20' });

    const before = getDraft();
    store.updateDraftTrip(draft.id, { title: '   ' });
    expect(getDraft()).toBe(before);
    store.updateDraftTrip('wrong', { title: 'Hack' });
    expect(getDraft()).toBe(before);

    store.clearDraft();
    store.updateDraftTrip(draft.id, { title: 'After clear' });
    expect(usePasteDraftStore.getState().draft).toBeNull();
  });

  it('adds, updates, and deletes draft people', () => {
    const store = usePasteDraftStore.getState();
    const draft = buildDraft();
    store.setDraft(draft);

    const newId = store.addDraftPerson(draft.id, {
      name: '  Anu  ',
      phone: '9876543210',
    });
    expect(newId).toMatch(/^dperson_/);
    expect(getDraft().people.map((person) => person.name)).toEqual(['Rahul', 'Priya', 'Anu']);
    expect(getDraft().people[2]).toMatchObject({ phone: '9876543210', items: [] });

    expect(store.addDraftPerson(draft.id, { name: '   ' })).toBeNull();
    expect(store.addDraftPerson('wrong', { name: 'X' })).toBeNull();

    const rahul = draft.people[0];
    if (!rahul) throw new Error('Expected Rahul');
    expect(store.updateDraftPerson(draft.id, rahul.id, { name: '  Rahul K  ' })).toBe(true);
    expect(getDraft().people[0]).toMatchObject({ name: 'Rahul K', phone: null });
    expect(store.updateDraftPerson(draft.id, rahul.id, { phone: '9000000001' })).toBe(true);
    expect(getDraft().people[0]).toMatchObject({ name: 'Rahul K', phone: '9000000001' });
    expect(store.updateDraftPerson(draft.id, rahul.id, { name: '  ' })).toBe(false);
    expect(store.updateDraftPerson(draft.id, 'missing', { name: 'X' })).toBe(false);
    expect(store.updateDraftPerson('wrong', rahul.id, { name: 'X' })).toBe(false);

    store.deleteDraftPerson(draft.id, rahul.id);
    expect(getDraft().people.map((person) => person.name)).toEqual(['Priya', 'Anu']);

    const before = getDraft();
    store.deleteDraftPerson('wrong', newId ?? '');
    expect(getDraft()).toBe(before);
  });

  it('adds draft items and rejects invalid targets', () => {
    const store = usePasteDraftStore.getState();
    const draft = buildDraft();
    store.setDraft(draft);
    const rahul = draft.people[0];
    if (!rahul) throw new Error('Expected Rahul');

    const itemId = store.addDraftItem(draft.id, rahul.id, {
      name: '  Sugar ',
      qtyMilli: 500,
      unit: 'g',
      note: 'fine',
    });
    expect(itemId).toMatch(/^ditem_/);
    expect(getDraft().people[0]?.items.map((item) => item.name)).toEqual([
      'Rice',
      'Milk',
      'Sugar',
    ]);
    expect(getDraft().people[0]?.items[2]).toMatchObject({
      name: 'Sugar',
      qtyMilli: 500,
      unit: 'g',
      note: 'fine',
    });

    expect(
      store.addDraftItem(draft.id, rahul.id, { name: 'Tea', qtyMilli: 1, unit: 'piece' }),
    ).toMatch(/^ditem_/);
    expect(getDraft().people[0]?.items[3]?.note).toBeNull();

    expect(
      store.addDraftItem(draft.id, 'missing', { name: 'Tea', qtyMilli: 1, unit: 'piece' }),
    ).toBeNull();
    expect(
      store.addDraftItem(draft.id, rahul.id, { name: '   ', qtyMilli: 1, unit: 'piece' }),
    ).toBeNull();
    expect(
      store.addDraftItem('wrong', rahul.id, { name: 'Tea', qtyMilli: 1, unit: 'piece' }),
    ).toBeNull();
    expect(getDraft().people[0]?.items).toHaveLength(4);
  });

  it('updates a draft item, preserving untouched fields and clearing parser guesses', () => {
    const store = usePasteDraftStore.getState();
    const draft = buildDraft();
    store.setDraft(draft);
    const rice = draft.people[0]?.items[0];
    if (!rice) throw new Error('Expected Rice');

    expect(store.updateDraftItem(draft.id, rice.id, { qtyMilli: 2500 })).toBe(true);
    const updated = getDraft().people[0]?.items[0];
    expect(updated).toMatchObject({
      id: rice.id,
      name: 'Rice',
      qtyMilli: 2500,
      unit: 'kg',
      note: null,
    });
    // Editing resolves the parser's low-confidence badge and catalog hint.
    expect(updated).not.toHaveProperty('confidence');
    expect(updated).not.toHaveProperty('suggestion');
    expect(updated).not.toHaveProperty('sourceLine');

    expect(
      store.updateDraftItem(draft.id, rice.id, {
        name: '  Basmati Rice ',
        unit: 'g',
        note: null,
      }),
    ).toBe(true);
    expect(getDraft().people[0]?.items[0]).toMatchObject({
      name: 'Basmati Rice',
      qtyMilli: 2500,
      unit: 'g',
      note: null,
    });

    const before = getDraft();
    expect(store.updateDraftItem(draft.id, rice.id, { name: '   ' })).toBe(false);
    expect(store.updateDraftItem(draft.id, 'missing', { name: 'X' })).toBe(false);
    expect(store.updateDraftItem('wrong', rice.id, { name: 'X' })).toBe(false);
    expect(getDraft()).toBe(before);
  });

  it('deletes draft items without touching the rest of the draft', () => {
    const store = usePasteDraftStore.getState();
    const draft = buildDraft();
    store.setDraft(draft);
    const rahul = draft.people[0];
    const milk = rahul?.items[1];
    if (!rahul || !milk) throw new Error('Expected Rahul and Milk');

    store.deleteDraftItem(draft.id, milk.id);
    expect(getDraft().people[0]?.items.map((item) => item.name)).toEqual(['Rice']);
    expect(getDraft().people[1]?.items.map((item) => item.name)).toEqual(['Eggs']);

    const before = getDraft();
    store.deleteDraftItem('wrong', milk.id);
    expect(getDraft()).toBe(before);
  });
});

describe('usePasteDraftStore - scanned draft pages', () => {
  beforeEach(() => {
    usePasteDraftStore.setState({ draft: null });
  });

  it('attaches original scan pages to a draft as copied entries', () => {
    const scanPages = [
      { id: 'scanpage_1', uri: 'file:///page-1.jpg' },
      { id: 'scanpage_2', uri: 'file:///page-2.jpg' },
    ];
    const draft = buildPasteDraft({
      title: 'Scanned list',
      date: '2026-12-18',
      parsed,
      scanPages,
    });

    expect(draft.scanPages).toEqual(scanPages);
    expect(draft.scanPages?.[0]).not.toBe(scanPages[0]);
    scanPages[0] = { id: 'changed', uri: 'file:///changed.jpg' };
    expect(draft.scanPages?.[0]).toEqual({
      id: 'scanpage_1',
      uri: 'file:///page-1.jpg',
    });
  });

  it('omits scanPages when none are provided or the list is empty', () => {
    const withoutPages = buildPasteDraft({
      title: 'Pasted list',
      date: '2026-12-18',
      parsed,
    });
    expect(withoutPages).not.toHaveProperty('scanPages');

    const emptyPages = buildPasteDraft({
      title: 'Pasted list',
      date: '2026-12-18',
      parsed,
      scanPages: [],
    });
    expect(emptyPages).not.toHaveProperty('scanPages');
  });

  it('keeps scan pages through draft edits and additions', () => {
    const store = usePasteDraftStore.getState();
    const draft = buildPasteDraft({
      title: 'Scanned list',
      date: '2026-12-18',
      parsed,
      scanPages: [{ id: 'scanpage_1', uri: 'file:///page-1.jpg' }],
    });
    store.setDraft(draft);

    store.updateDraftTrip(draft.id, { title: 'Renamed', date: '2026-12-19' });
    expect(getDraft().scanPages).toEqual([
      { id: 'scanpage_1', uri: 'file:///page-1.jpg' },
    ]);

    store.addDraftPerson(draft.id, { name: 'Anu' });
    const rahul = draft.people[0];
    if (!rahul) throw new Error('Expected Rahul');
    store.addDraftItem(draft.id, rahul.id, {
      name: 'Sugar',
      qtyMilli: 500,
      unit: 'g',
    });
    expect(getDraft().scanPages).toEqual([
      { id: 'scanpage_1', uri: 'file:///page-1.jpg' },
    ]);
  });
});
