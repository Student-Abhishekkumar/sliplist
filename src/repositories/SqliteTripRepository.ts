import type * as SQLite from 'expo-sqlite';
import { getDatabase } from '../db/database';
import {
  isPaymentMode,
  isRoundOffMode,
  isTripStatus,
  type Item,
  type PaymentMode,
  type Person,
  type RoundOffMode,
  type Slip,
  type SlipCounter,
  type SlipHideFlags,
  type Trip,
  type TripExtra,
  type TripStatus,
} from '../db/models';
import { formatDisplayDate, isValidIsoDate } from '../utils/date';
import { createId } from '../utils/id';
import { MAX_PRICE_PAISE } from '../utils/money';
import { normalizePhone, isValidPhone } from '../utils/phone';
import { isUnit, type Unit } from '../utils/quantity';
import { formatSlipNo, normalizeHideFlags, normalizeSlipPrefix } from '../utils/slipProfile';
import { cleanName, normalizeName } from '../utils/text';
import type {
  CreateExtraInput,
  CreateItemInput,
  CreatePersonInput,
  CreateTripInput,
  CreateTripWithPeopleInput,
  DraftPersonInput,
  EnsureSlipInput,
  PersonWithItems,
  ShoppingData,
  ShoppingItem,
  ShoppingParticipant,
  SlipDefaultsInput,
  TripDetail,
  TripRepository,
  TripSummary,
  UpdateExtraInput,
  UpdateItemInput,
  UpdatePersonInput,
  UpdateSlipInput,
  UpdateTripInput,
} from './types';

type Db = SQLite.SQLiteDatabase;

interface TripRow {
  id: string;
  title: string;
  date: string;
  extra_charges_paise: number;
  round_off_mode: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface PersonRow {
  id: string;
  trip_id: string;
  name: string;
  phone: string | null;
  sort_order: number;
  created_at: string;
}

interface ItemRow {
  id: string;
  person_id: string;
  group_id: string;
  name: string;
  qty_milli: number;
  unit: string;
  note: string | null;
  sort_order: number;
  created_at: string;
}

interface GroupRow {
  id: string;
  trip_id: string;
  name: string;
  name_key: string;
  unit: string;
  price_paise: number;
  bought: number;
  created_at: string;
  updated_at: string;
}

interface ExtraRow {
  id: string;
  trip_id: string;
  label: string;
  amount_paise: number;
  sort_order: number;
  created_at: string;
}

interface SlipRow {
  id: string;
  trip_id: string;
  slip_no: string;
  date_time: string;
  trip_title: string;
  shop_name: string;
  shop_address: string;
  shop_phone: string;
  buyer_name: string;
  buyer_phone: string;
  payment_mode: string;
  gstin: string;
  gstin_visible: number;
  note: string;
  logo_uri: string | null;
  hide_flags: string;
  created_at: string;
  updated_at: string;
}

interface SlipCounterRow {
  id: number;
  prefix: string;
  next_number: number;
  updated_at: string;
}

interface TripSummaryRow extends TripRow {
  people_count: number;
  item_count: number;
  picked_count: number;
  group_count: number;
  total_paise: number;
}

interface ItemWithTripRow extends ItemRow {
  trip_id: string;
}

const SUMMARY_SELECT = `
  SELECT
    t.*,
    (SELECT COUNT(*) FROM people p WHERE p.trip_id = t.id) AS people_count,
    (SELECT COUNT(*) FROM items i JOIN people p2 ON p2.id = i.person_id WHERE p2.trip_id = t.id) AS item_count,
    (SELECT COUNT(*) FROM purchase_groups g WHERE g.trip_id = t.id AND g.bought = 1) AS picked_count,
    (SELECT COUNT(*) FROM purchase_groups g WHERE g.trip_id = t.id) AS group_count,
    (
      COALESCE((SELECT SUM(g.price_paise) FROM purchase_groups g WHERE g.trip_id = t.id), 0)
      + t.extra_charges_paise
    ) AS total_paise
  FROM trips t
`;

function toRoundOffMode(value: string): RoundOffMode {
  return isRoundOffMode(value) ? value : 'none';
}

function toTripStatus(value: string): TripStatus {
  return isTripStatus(value) ? value : 'open';
}

function toUnit(value: string): Unit {
  // Units are validated on write; default keeps old rows readable if the list changes.
  return isUnit(value) ? value : 'piece';
}

function mapTrip(row: TripRow): Trip {
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    extraChargesPaise: row.extra_charges_paise,
    roundOffMode: toRoundOffMode(row.round_off_mode),
    status: toTripStatus(row.status),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPerson(row: PersonRow): Person {
  return {
    id: row.id,
    tripId: row.trip_id,
    name: row.name,
    phone: row.phone,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  };
}

function mapItem(row: ItemRow): Item {
  return {
    id: row.id,
    personId: row.person_id,
    groupId: row.group_id,
    name: row.name,
    qtyMilli: row.qty_milli,
    unit: toUnit(row.unit),
    note: row.note,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  };
}

function mapSummary(row: TripSummaryRow, peopleNames: string[]): TripSummary {
  return {
    ...mapTrip(row),
    peopleCount: row.people_count,
    itemCount: row.item_count,
    peopleNames,
    pickedCount: row.picked_count,
    groupCount: row.group_count,
    totalPaise: row.total_paise,
  };
}

function mapExtra(row: ExtraRow): TripExtra {
  return {
    id: row.id,
    tripId: row.trip_id,
    label: row.label,
    amountPaise: row.amount_paise,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  };
}

function parseStoredHideFlags(raw: string): SlipHideFlags {
  try {
    return normalizeHideFlags(JSON.parse(raw));
  } catch {
    return normalizeHideFlags(null);
  }
}

function toPaymentMode(value: string): PaymentMode {
  return isPaymentMode(value) ? value : 'cash';
}

function mapSlip(row: SlipRow): Slip {
  return {
    id: row.id,
    tripId: row.trip_id,
    slipNo: row.slip_no,
    dateTime: row.date_time,
    tripTitle: row.trip_title,
    shopName: row.shop_name,
    shopAddress: row.shop_address,
    shopPhone: row.shop_phone,
    buyerName: row.buyer_name,
    buyerPhone: row.buyer_phone,
    paymentMode: toPaymentMode(row.payment_mode),
    gstin: row.gstin,
    gstinVisible: row.gstin_visible === 1,
    note: row.note,
    logoUri: row.logo_uri,
    hideFlags: parseStoredHideFlags(row.hide_flags),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function cleanSlipText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

function cleanSlipGstin(value: string): string {
  return cleanSlipText(value, 20).toUpperCase();
}

function cleanSlipLogoUri(value: string | null): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed.slice(0, 1024);
}

function validateSlipTitle(value: string): string {
  const cleaned = cleanName(value);
  if (cleaned.length === 0) throw new Error('Enter a title for this slip.');
  if (cleaned.length > 80) throw new Error('Titles must be 80 characters or fewer.');
  return cleaned;
}

function validateSlipDateTime(value: string): string {
  const time = Date.parse(value);
  if (Number.isNaN(time)) throw new Error('Pick a valid date and time.');
  return new Date(time).toISOString();
}

function validatePaymentMode(value: string): PaymentMode {
  if (!isPaymentMode(value)) throw new Error('Choose a valid payment mode.');
  return value;
}

function sanitizeSlipDefaults(defaults: SlipDefaultsInput): {
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  buyerName: string;
  buyerPhone: string;
  paymentMode: PaymentMode;
  gstin: string;
  gstinVisible: boolean;
  note: string;
  logoUri: string | null;
  hideFlags: SlipHideFlags;
} {
  return {
    shopName: cleanSlipText(defaults?.shopName ?? '', 120),
    shopAddress: cleanSlipText(defaults?.shopAddress ?? '', 240),
    shopPhone: cleanSlipText(defaults?.shopPhone ?? '', 40),
    buyerName: cleanSlipText(defaults?.buyerName ?? '', 120),
    buyerPhone: cleanSlipText(defaults?.buyerPhone ?? '', 40),
    paymentMode: isPaymentMode(defaults?.paymentMode ?? '') ? defaults.paymentMode : 'cash',
    gstin: cleanSlipGstin(defaults?.gstin ?? ''),
    gstinVisible: defaults?.gstinVisible === true,
    note: cleanSlipText(defaults?.note ?? '', 300),
    logoUri: cleanSlipLogoUri(defaults?.logoUri ?? null),
    hideFlags: normalizeHideFlags(defaults?.hideFlags),
  };
}

function requireName(value: string, message: string): string {
  const cleaned = cleanName(value);
  if (cleaned.length === 0) throw new Error(message);
  if (cleaned.length > 80) throw new Error('Names must be 80 characters or fewer.');
  return cleaned;
}

function validateQty(qtyMilli: number): number {
  if (!Number.isInteger(qtyMilli) || qtyMilli <= 0) {
    throw new Error('Quantity must be greater than zero.');
  }
  return qtyMilli;
}

/**
 * Scale a group's per-row quantities proportionally so they sum exactly to
 * [newTotalMilli] (largest-remainder allocation in integer thousandths).
 * Every row keeps at least 1 milli when the new total allows it; if the new
 * total is smaller than the row count, the first row keeps the whole total
 * and the rest scale to 0 (callers delete zeroed rows). Pure and exported
 * for unit tests.
 */
export function scaleGroupQuantities(
  currentQtys: readonly number[],
  newTotalMilli: number,
): number[] {
  const count = currentQtys.length;
  if (count === 0) return [];
  const total = currentQtys.reduce((sum, qty) => sum + BigInt(Math.trunc(qty)), 0n);
  const target = BigInt(Math.trunc(newTotalMilli));
  if (total <= 0n || target <= 0n) return currentQtys.map(() => 0);

  if (target < BigInt(count)) {
    return currentQtys.map((_, index) => (index === 0 ? Number(target) : 0));
  }

  const floors: bigint[] = [];
  const remainders: Array<{ index: number; remainder: bigint }> = [];
  let allocated = 0n;
  currentQtys.forEach((qty, index) => {
    const numerator = BigInt(Math.trunc(qty)) * target;
    const base = numerator / total;
    floors.push(base);
    remainders.push({ index, remainder: numerator % total });
    allocated += base;
  });
  remainders.sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  );
  let leftover = target - allocated;
  for (const { index } of remainders) {
    if (leftover <= 0n) break;
    floors[index] = (floors[index] ?? 0n) + 1n;
    leftover -= 1n;
  }

  const scaled = floors.map((value) => Number(value));
  // A very small share can floor to 0; move 1 milli from the largest row.
  for (let index = 0; index < scaled.length; index += 1) {
    if ((scaled[index] ?? 0) > 0) continue;
    let largest = 0;
    for (let cursor = 1; cursor < scaled.length; cursor += 1) {
      if ((scaled[cursor] ?? 0) > (scaled[largest] ?? 0)) largest = cursor;
    }
    if ((scaled[largest] ?? 0) <= 1) break;
    scaled[largest] = (scaled[largest] ?? 0) - 1;
    scaled[index] = 1;
  }
  return scaled;
}

function cleanNote(note: string | null | undefined): string | null {
  if (note === null || note === undefined) return null;
  const trimmed = note.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function validatePhoneInput(value: string | null | undefined): string | null {
  const normalized = normalizePhone(value);
  if (normalized === null) return null;
  if (!isValidPhone(normalized)) {
    throw new Error('Enter a valid phone number with 7–15 digits.');
  }
  return normalized;
}

function validateTripFields(title: string, date: string): { title: string; date: string } {
  const cleanedTitle = requireName(title, 'Enter a trip name.');
  if (!isValidIsoDate(date)) throw new Error('Pick a valid date.');
  return { title: cleanedTitle, date };
}

function validateExtraAmount(amountPaise: number): number {
  if (
    !Number.isSafeInteger(amountPaise) ||
    amountPaise === 0 ||
    Math.abs(amountPaise) > MAX_PRICE_PAISE
  ) {
    throw new Error('Enter an amount greater than zero.');
  }
  return amountPaise;
}

/** Keep the denormalised extras total on `trips` in sync with `trip_extras`. */
async function recalcTripExtras(txn: Db, tripId: string, now: string): Promise<void> {
  const row = await txn.getFirstAsync<{ total: number | null }>(
    'SELECT SUM(amount_paise) AS total FROM trip_extras WHERE trip_id = ?',
    tripId,
  );
  await txn.runAsync(
    'UPDATE trips SET extra_charges_paise = ?, updated_at = ? WHERE id = ?',
    row?.total ?? 0,
    now,
    tripId,
  );
}

/** Find the purchase group an item with this name+unit belongs to, or create it. */
async function getOrCreateGroup(
  txn: Db,
  tripId: string,
  name: string,
  unit: Unit,
): Promise<GroupRow> {
  const nameKey = normalizeName(name);
  const existing = await txn.getFirstAsync<GroupRow>(
    `SELECT * FROM purchase_groups WHERE trip_id = ? AND name_key = ? AND unit = ? LIMIT 1`,
    tripId,
    nameKey,
    unit,
  );
  if (existing) return existing;

  const now = new Date().toISOString();
  const row: GroupRow = {
    id: createId('grp'),
    trip_id: tripId,
    name,
    name_key: nameKey,
    unit,
    price_paise: 0,
    bought: 0,
    created_at: now,
    updated_at: now,
  };
  await txn.runAsync(
    `INSERT INTO purchase_groups
      (id, trip_id, name, name_key, unit, price_paise, bought, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    row.id,
    row.trip_id,
    row.name,
    row.name_key,
    row.unit,
    row.price_paise,
    row.bought,
    row.created_at,
    row.updated_at,
  );
  return row;
}

async function cleanupGroupIfEmpty(txn: Db, groupId: string): Promise<void> {
  const countRow = await txn.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM items WHERE group_id = ?',
    groupId,
  );
  if ((countRow?.count ?? 0) === 0) {
    await txn.runAsync('DELETE FROM purchase_groups WHERE id = ?', groupId);
  }
}

async function cleanupEmptyGroupsForTrip(txn: Db, tripId: string): Promise<void> {
  await txn.runAsync(
    `DELETE FROM purchase_groups
     WHERE trip_id = ?
       AND NOT EXISTS (SELECT 1 FROM items i WHERE i.group_id = purchase_groups.id)`,
    tripId,
  );
}

interface ValidatedPersonFields {
  name: string;
  phone: string | null;
}

interface ValidatedItemFields {
  name: string;
  qtyMilli: number;
  unit: Unit;
  note: string | null;
}

interface ValidatedBatchPerson extends ValidatedPersonFields {
  items: ValidatedItemFields[];
}

interface MergedBatchPerson extends ValidatedPersonFields {
  items: ValidatedItemFields[];
}

function validatePersonFields(input: CreatePersonInput): ValidatedPersonFields {
  return {
    name: requireName(input.name, 'Enter a name.'),
    phone: validatePhoneInput(input.phone),
  };
}

function validateItemFields(input: CreateItemInput): ValidatedItemFields {
  const name = requireName(input.name, 'Enter an item name.');
  const qtyMilli = validateQty(input.qtyMilli);
  if (!isUnit(input.unit)) throw new Error('Choose a valid unit.');
  return { name, qtyMilli, unit: input.unit, note: cleanNote(input.note) };
}

function validateBatchPeople(people: readonly DraftPersonInput[]): ValidatedBatchPerson[] {
  if (!Array.isArray(people)) throw new Error('Add at least one person.');
  let totalItems = 0;
  const validated = people.map((person) => {
    if (!person || typeof person !== 'object') throw new Error('Enter a name.');
    const fields = validatePersonFields(person);
    if (!Array.isArray(person.items)) throw new Error('Add at least one item.');
    const items = person.items.map((item: CreateItemInput) => {
      if (!item || typeof item !== 'object') throw new Error('Enter an item name.');
      return validateItemFields(item);
    });
    totalItems += items.length;
    return { ...fields, items };
  });
  if (totalItems === 0) throw new Error('Add at least one item.');
  return validated;
}

/** Merge duplicate person names case-insensitively, keeping first spelling/phone. */
function mergeBatchPeople(people: readonly ValidatedBatchPerson[]): MergedBatchPerson[] {
  const byKey = new Map<string, MergedBatchPerson>();
  const merged: MergedBatchPerson[] = [];
  for (const person of people) {
    const key = normalizeName(person.name);
    const existing = byKey.get(key);
    if (existing) {
      existing.items.push(...person.items);
      if (existing.phone === null && person.phone !== null) existing.phone = person.phone;
      continue;
    }
    const entry: MergedBatchPerson = {
      name: person.name,
      phone: person.phone,
      items: [...person.items],
    };
    byKey.set(key, entry);
    merged.push(entry);
  }
  return merged;
}

async function insertPersonInTransaction(
  txn: Db,
  tripId: string,
  person: ValidatedPersonFields,
  now: string,
): Promise<Person> {
  const orderRow = await txn.getFirstAsync<{ next_order: number }>(
    'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM people WHERE trip_id = ?',
    tripId,
  );
  const row: PersonRow = {
    id: createId('person'),
    trip_id: tripId,
    name: person.name,
    phone: person.phone,
    sort_order: orderRow?.next_order ?? 0,
    created_at: now,
  };
  await txn.runAsync(
    `INSERT INTO people (id, trip_id, name, phone, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    row.id,
    row.trip_id,
    row.name,
    row.phone,
    row.sort_order,
    row.created_at,
  );
  return mapPerson(row);
}

async function insertItemInTransaction(
  txn: Db,
  tripId: string,
  personId: string,
  item: ValidatedItemFields,
  now: string,
): Promise<Item> {
  const group = await getOrCreateGroup(txn, tripId, item.name, item.unit);
  const orderRow = await txn.getFirstAsync<{ next_order: number }>(
    'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM items WHERE person_id = ?',
    personId,
  );
  const row: ItemRow = {
    id: createId('item'),
    person_id: personId,
    group_id: group.id,
    name: item.name,
    qty_milli: item.qtyMilli,
    unit: item.unit,
    note: item.note,
    sort_order: orderRow?.next_order ?? 0,
    created_at: now,
  };
  await txn.runAsync(
    `INSERT INTO items
      (id, person_id, group_id, name, qty_milli, unit, note, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    row.id,
    row.person_id,
    row.group_id,
    row.name,
    row.qty_milli,
    row.unit,
    row.note,
    row.sort_order,
    row.created_at,
  );
  return mapItem(row);
}

export class SqliteTripRepository implements TripRepository {
  private async getSummaries(status: TripStatus): Promise<Array<TripSummary & { itemNames: string[] }>> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<TripSummaryRow>(
      `${SUMMARY_SELECT} WHERE t.status = ? ORDER BY t.date DESC, t.created_at DESC`,
      status,
    );

    const peopleRows = await db.getAllAsync<{ trip_id: string; name: string }>(
      'SELECT trip_id, name FROM people ORDER BY trip_id ASC, sort_order ASC, created_at ASC',
    );
    const namesByTrip = new Map<string, string[]>();
    for (const row of peopleRows) {
      const list = namesByTrip.get(row.trip_id) ?? [];
      list.push(row.name);
      namesByTrip.set(row.trip_id, list);
    }

    const itemRows = await db.getAllAsync<{ trip_id: string; name: string }>(
      `SELECT p.trip_id AS trip_id, i.name AS name
       FROM items i JOIN people p ON p.id = i.person_id
       ORDER BY p.trip_id ASC, i.name ASC`,
    );
    const itemsByTrip = new Map<string, string[]>();
    for (const row of itemRows) {
      const list = itemsByTrip.get(row.trip_id) ?? [];
      list.push(row.name);
      itemsByTrip.set(row.trip_id, list);
    }

    return rows.map((row) => ({
      ...mapSummary(row, namesByTrip.get(row.id) ?? []),
      itemNames: itemsByTrip.get(row.id) ?? [],
    }));
  }

  async listTrips(filter?: { status?: TripStatus }): Promise<TripSummary[]> {
    if (!filter?.status) {
      const [open, completed] = await Promise.all([
        this.getSummaries('open'),
        this.getSummaries('completed'),
      ]);
      return [...open, ...completed]
        .sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)))
        .map(({ itemNames: _itemNames, ...summary }) => summary);
    }
    const summaries = await this.getSummaries(filter.status);
    return summaries.map(({ itemNames: _itemNames, ...summary }) => summary);
  }

  async listHistory(search?: string): Promise<TripSummary[]> {
    const summaries = await this.getSummaries('completed');
    const query = (search ?? '').trim().toLowerCase();
    const tokens = query.length === 0 ? [] : query.split(/\s+/).filter(Boolean);

    return summaries
      .filter((summary) => {
        if (tokens.length === 0) return true;
        const haystack = [
          summary.title,
          summary.date,
          formatDisplayDate(summary.date),
          ...summary.peopleNames,
          ...summary.itemNames,
        ]
          .join(' ')
          .toLowerCase();
        return tokens.every((token) => haystack.includes(token));
      })
      .map(({ itemNames: _itemNames, ...summary }) => summary);
  }

  async getTrip(id: string): Promise<Trip | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<TripRow>('SELECT * FROM trips WHERE id = ?', id);
    return row ? mapTrip(row) : null;
  }

  async getTripDetail(id: string): Promise<TripDetail | null> {
    const db = await getDatabase();
    const tripRow = await db.getFirstAsync<TripRow>('SELECT * FROM trips WHERE id = ?', id);
    if (!tripRow) return null;

    const peopleRows = await db.getAllAsync<PersonRow>(
      'SELECT * FROM people WHERE trip_id = ? ORDER BY sort_order ASC, created_at ASC',
      id,
    );
    const itemRows = await db.getAllAsync<ItemRow>(
      `SELECT i.*
       FROM items i JOIN people p ON p.id = i.person_id
       WHERE p.trip_id = ?
       ORDER BY i.sort_order ASC, i.created_at ASC`,
      id,
    );

    const itemsByPerson = new Map<string, Item[]>();
    for (const row of itemRows) {
      const list = itemsByPerson.get(row.person_id) ?? [];
      list.push(mapItem(row));
      itemsByPerson.set(row.person_id, list);
    }

    const people: PersonWithItems[] = peopleRows.map((row) => ({
      ...mapPerson(row),
      items: itemsByPerson.get(row.id) ?? [],
    }));

    return { trip: mapTrip(tripRow), people };
  }

  async createTrip(input: CreateTripInput): Promise<Trip> {
    const db = await getDatabase();
    const { title, date } = validateTripFields(input.title, input.date);
    const roundOffMode = input.roundOffMode ?? 'none';
    if (!isRoundOffMode(roundOffMode)) throw new Error('Invalid round-off setting.');

    const now = new Date().toISOString();
    const row: TripRow = {
      id: createId('trip'),
      title,
      date,
      extra_charges_paise: 0,
      round_off_mode: roundOffMode,
      status: 'open',
      created_at: now,
      updated_at: now,
    };
    await db.runAsync(
      `INSERT INTO trips
        (id, title, date, extra_charges_paise, round_off_mode, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id,
      row.title,
      row.date,
      row.extra_charges_paise,
      row.round_off_mode,
      row.status,
      row.created_at,
      row.updated_at,
    );
    return mapTrip(row);
  }

  async createTripWithPerson(input: CreateTripInput, person: CreatePersonInput): Promise<Trip> {
    const db = await getDatabase();
    const { title, date } = validateTripFields(input.title, input.date);
    const roundOffMode = input.roundOffMode ?? 'none';
    if (!isRoundOffMode(roundOffMode)) throw new Error('Invalid round-off setting.');
    const personFields = validatePersonFields(person);

    const now = new Date().toISOString();
    const tripRow: TripRow = {
      id: createId('trip'),
      title,
      date,
      extra_charges_paise: 0,
      round_off_mode: roundOffMode,
      status: 'open',
      created_at: now,
      updated_at: now,
    };
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.runAsync(
        `INSERT INTO trips
          (id, title, date, extra_charges_paise, round_off_mode, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        tripRow.id,
        tripRow.title,
        tripRow.date,
        tripRow.extra_charges_paise,
        tripRow.round_off_mode,
        tripRow.status,
        tripRow.created_at,
        tripRow.updated_at,
      );
      await insertPersonInTransaction(txn, tripRow.id, personFields, now);
    });
    return mapTrip(tripRow);
  }

  async updateTrip(id: string, input: UpdateTripInput): Promise<void> {
    const db = await getDatabase();
    const current = await db.getFirstAsync<TripRow>('SELECT * FROM trips WHERE id = ?', id);
    if (!current) throw new Error('That trip could not be found.');

    const nextTitle = input.title === undefined ? current.title : input.title;
    const nextDate = input.date === undefined ? current.date : input.date;
    const { title, date } = validateTripFields(nextTitle, nextDate);

    const nextRoundOff = input.roundOffMode ?? toRoundOffMode(current.round_off_mode);
    if (!isRoundOffMode(nextRoundOff)) throw new Error('Invalid round-off setting.');

    const nextStatus = input.status ?? toTripStatus(current.status);
    if (!isTripStatus(nextStatus)) throw new Error('Invalid trip status.');

    await db.runAsync(
      `UPDATE trips
       SET title = ?, date = ?, round_off_mode = ?, status = ?, updated_at = ?
       WHERE id = ?`,
      title,
      date,
      nextRoundOff,
      nextStatus,
      new Date().toISOString(),
      id,
    );
  }

  async deleteTrip(id: string): Promise<void> {
    const db = await getDatabase();
    // People, items, groups, extras, and payments cascade via foreign keys.
    await db.runAsync('DELETE FROM trips WHERE id = ?', id);
  }

  async addPerson(tripId: string, input: CreatePersonInput): Promise<Person> {
    const db = await getDatabase();
    const name = requireName(input.name, 'Enter a name.');
    const phone = validatePhoneInput(input.phone);

    let created!: Person;
    await db.withExclusiveTransactionAsync(async (txn) => {
      const trip = await txn.getFirstAsync<{ id: string }>('SELECT id FROM trips WHERE id = ?', tripId);
      if (!trip) throw new Error('That trip could not be found.');

      const orderRow = await txn.getFirstAsync<{ next_order: number }>(
        'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM people WHERE trip_id = ?',
        tripId,
      );
      const row: PersonRow = {
        id: createId('person'),
        trip_id: tripId,
        name,
        phone,
        sort_order: orderRow?.next_order ?? 0,
        created_at: new Date().toISOString(),
      };
      await txn.runAsync(
        `INSERT INTO people (id, trip_id, name, phone, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        row.id,
        row.trip_id,
        row.name,
        row.phone,
        row.sort_order,
        row.created_at,
      );
      created = mapPerson(row);
    });
    return created;
  }

  async updatePerson(personId: string, input: UpdatePersonInput): Promise<void> {
    const db = await getDatabase();
    const current = await db.getFirstAsync<PersonRow>('SELECT * FROM people WHERE id = ?', personId);
    if (!current) throw new Error('That person could not be found.');

    const name = requireName(input.name === undefined ? current.name : input.name, 'Enter a name.');
    const phone = input.phone === undefined ? current.phone : validatePhoneInput(input.phone);
    await db.runAsync('UPDATE people SET name = ?, phone = ? WHERE id = ?', name, phone, personId);
  }

  async deletePerson(personId: string): Promise<void> {
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      const row = await txn.getFirstAsync<{ trip_id: string }>(
        'SELECT trip_id FROM people WHERE id = ?',
        personId,
      );
      if (!row) throw new Error('That person could not be found.');
      await txn.runAsync('DELETE FROM people WHERE id = ?', personId);
      await cleanupEmptyGroupsForTrip(txn, row.trip_id);
    });
  }

  async addItem(personId: string, input: CreateItemInput): Promise<Item> {
    const db = await getDatabase();
    const name = requireName(input.name, 'Enter an item name.');
    const qtyMilli = validateQty(input.qtyMilli);
    if (!isUnit(input.unit)) throw new Error('Choose a valid unit.');
    const note = cleanNote(input.note);

    let created!: Item;
    await db.withExclusiveTransactionAsync(async (txn) => {
      const person = await txn.getFirstAsync<{ trip_id: string }>(
        'SELECT trip_id FROM people WHERE id = ?',
        personId,
      );
      if (!person) throw new Error('That person could not be found.');

      const group = await getOrCreateGroup(txn, person.trip_id, name, input.unit);
      const orderRow = await txn.getFirstAsync<{ next_order: number }>(
        'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM items WHERE person_id = ?',
        personId,
      );
      const row: ItemRow = {
        id: createId('item'),
        person_id: personId,
        group_id: group.id,
        name,
        qty_milli: qtyMilli,
        unit: input.unit,
        note,
        sort_order: orderRow?.next_order ?? 0,
        created_at: new Date().toISOString(),
      };
      await txn.runAsync(
        `INSERT INTO items
          (id, person_id, group_id, name, qty_milli, unit, note, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row.id,
        row.person_id,
        row.group_id,
        row.name,
        row.qty_milli,
        row.unit,
        row.note,
        row.sort_order,
        row.created_at,
      );
      created = mapItem(row);
    });
    return created;
  }

  async updateItem(itemId: string, input: UpdateItemInput): Promise<void> {
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      const current = await txn.getFirstAsync<ItemWithTripRow>(
        `SELECT i.*, p.trip_id AS trip_id
         FROM items i JOIN people p ON p.id = i.person_id
         WHERE i.id = ?`,
        itemId,
      );
      if (!current) throw new Error('That item could not be found.');

      const nextName = requireName(input.name === undefined ? current.name : input.name, 'Enter an item name.');
      const nextQty = validateQty(input.qtyMilli === undefined ? current.qty_milli : input.qtyMilli);
      const nextUnit = input.unit === undefined ? toUnit(current.unit) : input.unit;
      if (!isUnit(nextUnit)) throw new Error('Choose a valid unit.');
      const nextNote = input.note === undefined ? current.note : cleanNote(input.note);
      const now = new Date().toISOString();

      const nameChanged = normalizeName(nextName) !== normalizeName(current.name) || nextUnit !== current.unit;
      let groupId = current.group_id;

      if (nameChanged) {
        // Auto-merge rule: move the item to an existing matching group in this trip,
        // or start a fresh group and remove the old one if it became empty.
        const targetGroup = await getOrCreateGroup(txn, current.trip_id, nextName, nextUnit);
        groupId = targetGroup.id;
        await txn.runAsync(
          `UPDATE items SET group_id = ?, name = ?, qty_milli = ?, unit = ?, note = ? WHERE id = ?`,
          groupId,
          nextName,
          nextQty,
          nextUnit,
          nextNote,
          itemId,
        );
        if (current.group_id !== groupId) {
          await cleanupGroupIfEmpty(txn, current.group_id);
        }
      } else {
        await txn.runAsync(
          'UPDATE items SET name = ?, qty_milli = ?, unit = ?, note = ? WHERE id = ?',
          nextName,
          nextQty,
          nextUnit,
          nextNote,
          itemId,
        );
        if (nextName !== current.name) {
          await txn.runAsync(
            'UPDATE purchase_groups SET name = ?, updated_at = ? WHERE id = ?',
            nextName,
            now,
            current.group_id,
          );
        }
      }
    });
  }

  async deleteItem(itemId: string): Promise<void> {
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      const row = await txn.getFirstAsync<{ group_id: string }>(
        'SELECT group_id FROM items WHERE id = ?',
        itemId,
      );
      if (!row) throw new Error('That item could not be found.');
      await txn.runAsync('DELETE FROM items WHERE id = ?', itemId);
      await cleanupGroupIfEmpty(txn, row.group_id);
    });
  }

  async getItem(itemId: string): Promise<Item | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<ItemRow>('SELECT * FROM items WHERE id = ?', itemId);
    return row ? mapItem(row) : null;
  }

  async listCatalogNames(): Promise<string[]> {
    const db = await getDatabase();
    const catalogRows = await db.getAllAsync<{ name: string; usage_count: number }>(
      'SELECT name, usage_count FROM item_catalog ORDER BY usage_count DESC, name ASC',
    );
    const itemRows = await db.getAllAsync<{ name: string }>(
      'SELECT name FROM items ORDER BY name ASC',
    );
    const seen = new Set<string>();
    const names: string[] = [];
    const addName = (raw: string) => {
      const cleaned = cleanName(raw);
      const key = normalizeName(cleaned);
      if (cleaned === '' || key === '' || seen.has(key)) return;
      seen.add(key);
      names.push(cleaned);
    };
    for (const row of catalogRows) addName(row.name);
    for (const row of itemRows) addName(row.name);
    return names;
  }

  async createTripWithPeople(input: CreateTripWithPeopleInput): Promise<Trip> {
    const db = await getDatabase();
    const { title, date } = validateTripFields(input.title, input.date);
    const roundOffMode = input.roundOffMode ?? 'none';
    if (!isRoundOffMode(roundOffMode)) throw new Error('Invalid round-off setting.');
    const merged = mergeBatchPeople(validateBatchPeople(input.people));

    const now = new Date().toISOString();
    const tripRow: TripRow = {
      id: createId('trip'),
      title,
      date,
      extra_charges_paise: 0,
      round_off_mode: roundOffMode,
      status: 'open',
      created_at: now,
      updated_at: now,
    };

    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.runAsync(
        `INSERT INTO trips
          (id, title, date, extra_charges_paise, round_off_mode, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        tripRow.id,
        tripRow.title,
        tripRow.date,
        tripRow.extra_charges_paise,
        tripRow.round_off_mode,
        tripRow.status,
        tripRow.created_at,
        tripRow.updated_at,
      );
      for (const person of merged) {
        const inserted = await insertPersonInTransaction(txn, tripRow.id, person, now);
        for (const item of person.items) {
          await insertItemInTransaction(txn, tripRow.id, inserted.id, item, now);
        }
      }
    });

    return mapTrip(tripRow);
  }

  async addPeopleToTrip(tripId: string, people: DraftPersonInput[]): Promise<void> {
    const db = await getDatabase();
    const merged = mergeBatchPeople(validateBatchPeople(people));

    await db.withExclusiveTransactionAsync(async (txn) => {
      const trip = await txn.getFirstAsync<{ id: string }>(
        'SELECT id FROM trips WHERE id = ?',
        tripId,
      );
      if (!trip) throw new Error('That trip could not be found.');

      const existingRows = await txn.getAllAsync<PersonRow>(
        'SELECT * FROM people WHERE trip_id = ? ORDER BY sort_order ASC, created_at ASC',
        tripId,
      );
      const peopleByKey = new Map<string, PersonRow>();
      for (const row of existingRows) {
        const key = normalizeName(row.name);
        if (!peopleByKey.has(key)) peopleByKey.set(key, row);
      }

      const now = new Date().toISOString();
      for (const person of merged) {
        const key = normalizeName(person.name);
        let target = peopleByKey.get(key);
        if (!target) {
          const inserted = await insertPersonInTransaction(txn, tripId, person, now);
          target = {
            id: inserted.id,
            trip_id: inserted.tripId,
            name: inserted.name,
            phone: inserted.phone,
            sort_order: inserted.sortOrder,
            created_at: inserted.createdAt,
          };
          peopleByKey.set(key, target);
        } else if (target.phone === null && person.phone !== null) {
          await txn.runAsync('UPDATE people SET phone = ? WHERE id = ?', person.phone, target.id);
        }
        for (const item of person.items) {
          await insertItemInTransaction(txn, tripId, target.id, item, now);
        }
      }
    });
  }

  async getShoppingData(tripId: string): Promise<ShoppingData | null> {
    const db = await getDatabase();
    const tripRow = await db.getFirstAsync<TripRow>('SELECT * FROM trips WHERE id = ?', tripId);
    if (!tripRow) return null;

    const peopleRows = await db.getAllAsync<PersonRow>(
      'SELECT * FROM people WHERE trip_id = ? ORDER BY sort_order ASC, created_at ASC',
      tripId,
    );
    const groupRows = await db.getAllAsync<GroupRow>(
      'SELECT * FROM purchase_groups WHERE trip_id = ? ORDER BY rowid ASC',
      tripId,
    );
    const itemRows = await db.getAllAsync<ItemRow>(
      `SELECT i.*
       FROM items i JOIN purchase_groups g ON g.id = i.group_id
       WHERE g.trip_id = ?
       ORDER BY i.sort_order ASC, i.created_at ASC`,
      tripId,
    );
    const extraRows = await db.getAllAsync<ExtraRow>(
      'SELECT * FROM trip_extras WHERE trip_id = ? ORDER BY sort_order ASC, created_at ASC, rowid ASC',
      tripId,
    );

    const people = peopleRows.map(mapPerson);
    const personName = new Map(people.map((person) => [person.id, person.name]));
    const personOrder = new Map(people.map((person, index) => [person.id, index]));

    const itemsByGroup = new Map<string, ItemRow[]>();
    for (const row of itemRows) {
      const list = itemsByGroup.get(row.group_id) ?? [];
      list.push(row);
      itemsByGroup.set(row.group_id, list);
    }

    const items: ShoppingItem[] = [];
    for (const group of groupRows) {
      const rows = itemsByGroup.get(group.id) ?? [];
      if (rows.length === 0) continue;

      const byPerson = new Map<string, { qtyMilli: number; itemIds: string[] }>();
      let totalQtyMilli = 0;
      for (const row of rows) {
        const entry = byPerson.get(row.person_id) ?? { qtyMilli: 0, itemIds: [] };
        entry.qtyMilli += row.qty_milli;
        entry.itemIds.push(row.id);
        byPerson.set(row.person_id, entry);
        totalQtyMilli += row.qty_milli;
      }

      const participants: ShoppingParticipant[] = Array.from(byPerson.entries()).map(
        ([personId, entry]) => ({
          personId,
          personName: personName.get(personId) ?? '?',
          qtyMilli: entry.qtyMilli,
          itemIds: entry.itemIds,
        }),
      );
      participants.sort(
        (a, b) =>
          (personOrder.get(a.personId) ?? Number.MAX_SAFE_INTEGER) -
          (personOrder.get(b.personId) ?? Number.MAX_SAFE_INTEGER),
      );

      items.push({
        id: group.id,
        tripId: group.trip_id,
        name: group.name,
        nameKey: group.name_key,
        unit: toUnit(group.unit),
        pricePaise: group.price_paise,
        bought: group.bought === 1,
        totalQtyMilli,
        participants,
        createdAt: group.created_at,
        updatedAt: group.updated_at,
      });
    }

    return {
      trip: mapTrip(tripRow),
      items,
      extras: extraRows.map(mapExtra),
      people,
    };
  }

  async updateGroupPrice(groupId: string, pricePaise: number): Promise<void> {
    const db = await getDatabase();
    if (!Number.isSafeInteger(pricePaise) || pricePaise < 0 || pricePaise > MAX_PRICE_PAISE) {
      throw new Error('Enter a valid price.');
    }
    const group = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM purchase_groups WHERE id = ?',
      groupId,
    );
    if (!group) throw new Error('That item could not be found.');
    await db.runAsync(
      'UPDATE purchase_groups SET price_paise = ?, updated_at = ? WHERE id = ?',
      pricePaise,
      new Date().toISOString(),
      groupId,
    );
  }

  async updateGroupQuantity(groupId: string, qtyMilli: number, unit?: Unit): Promise<void> {
    const nextTotal = validateQty(qtyMilli);
    if (unit !== undefined && !isUnit(unit)) throw new Error('Choose a valid unit.');
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      const group = await txn.getFirstAsync<GroupRow>(
        'SELECT * FROM purchase_groups WHERE id = ?',
        groupId,
      );
      if (!group) throw new Error('That item could not be found.');
      const rows = await txn.getAllAsync<ItemRow>(
        `SELECT * FROM items WHERE group_id = ?
         ORDER BY sort_order ASC, created_at ASC`,
        groupId,
      );
      if (rows.length === 0) throw new Error('That item could not be found.');

      const nextUnit = unit === undefined ? toUnit(group.unit) : unit;
      const unitChanged = nextUnit !== group.unit;
      const now = new Date().toISOString();
      const scaled = scaleGroupQuantities(
        rows.map((row) => row.qty_milli),
        nextTotal,
      );

      if (unitChanged) {
        // Auto-merge rule (same as updateItem): if the trip already has a
        // line with this name + new unit, move every row into it and drop
        // the old group; otherwise just relabel the group and its rows.
        const target = await txn.getFirstAsync<GroupRow>(
          `SELECT * FROM purchase_groups
           WHERE trip_id = ? AND name_key = ? AND unit = ? AND id != ?
           ORDER BY rowid ASC LIMIT 1`,
          group.trip_id,
          group.name_key,
          nextUnit,
          groupId,
        );
        const targetId = target?.id ?? groupId;

        if (target) {
          const nextPrice = target.price_paise === 0 ? group.price_paise : target.price_paise;
          const nextBought = target.bought || group.bought;
          await txn.runAsync(
            'UPDATE purchase_groups SET price_paise = ?, bought = ?, updated_at = ? WHERE id = ?',
            nextPrice,
            nextBought,
            now,
            target.id,
          );
        } else {
          await txn.runAsync(
            'UPDATE purchase_groups SET unit = ?, updated_at = ? WHERE id = ?',
            nextUnit,
            now,
            groupId,
          );
        }

        for (let index = 0; index < rows.length; index += 1) {
          const row = rows[index] as ItemRow;
          const nextQty = scaled[index] ?? 0;
          if (nextQty <= 0) {
            await txn.runAsync('DELETE FROM items WHERE id = ?', row.id);
          } else {
            await txn.runAsync(
              'UPDATE items SET group_id = ?, qty_milli = ?, unit = ? WHERE id = ?',
              targetId,
              nextQty,
              nextUnit,
              row.id,
            );
          }
        }
        if (target) await cleanupGroupIfEmpty(txn, groupId);
      } else {
        for (let index = 0; index < rows.length; index += 1) {
          const row = rows[index] as ItemRow;
          const nextQty = scaled[index] ?? 0;
          if (nextQty <= 0) {
            await txn.runAsync('DELETE FROM items WHERE id = ?', row.id);
          } else if (nextQty !== row.qty_milli) {
            await txn.runAsync('UPDATE items SET qty_milli = ? WHERE id = ?', nextQty, row.id);
          }
        }
        await txn.runAsync(
          'UPDATE purchase_groups SET updated_at = ? WHERE id = ?',
          now,
          groupId,
        );
      }
    });
  }

  async setGroupBought(groupId: string, bought: boolean): Promise<void> {
    const db = await getDatabase();
    const group = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM purchase_groups WHERE id = ?',
      groupId,
    );
    if (!group) throw new Error('That item could not be found.');
    await db.runAsync(
      'UPDATE purchase_groups SET bought = ?, updated_at = ? WHERE id = ?',
      bought ? 1 : 0,
      new Date().toISOString(),
      groupId,
    );
  }

  async deleteGroup(groupId: string): Promise<void> {
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      const group = await txn.getFirstAsync<{ id: string }>(
        'SELECT id FROM purchase_groups WHERE id = ?',
        groupId,
      );
      if (!group) throw new Error('That item could not be found.');
      await txn.runAsync('DELETE FROM items WHERE group_id = ?', groupId);
      await txn.runAsync('DELETE FROM purchase_groups WHERE id = ?', groupId);
    });
  }

  async setGroupParticipants(groupId: string, personIds: string[]): Promise<void> {
    const db = await getDatabase();
    const selectedIds = Array.from(new Set(personIds));
    if (selectedIds.length === 0) throw new Error('Choose at least one person.');

    await db.withExclusiveTransactionAsync(async (txn) => {
      const target = await txn.getFirstAsync<GroupRow>(
        'SELECT * FROM purchase_groups WHERE id = ?',
        groupId,
      );
      if (!target) throw new Error('That item could not be found.');

      // All groups in this trip representing the same item name + unit, plus
      // every request row that lives in them.
      const sameGroups = await txn.getAllAsync<GroupRow>(
        `SELECT * FROM purchase_groups
         WHERE trip_id = ? AND name_key = ? AND unit = ?
         ORDER BY rowid ASC`,
        target.trip_id,
        target.name_key,
        target.unit,
      );
      const sameGroupIds = sameGroups.map((group) => group.id);
      const placeholders = sameGroupIds.map(() => '?').join(', ');
      const requestRows = await txn.getAllAsync<{ id: string; person_id: string; group_id: string }>(
        `SELECT id, person_id, group_id FROM items WHERE group_id IN (${placeholders})`,
        ...sameGroupIds,
      );

      const requesters = new Set(requestRows.map((row) => row.person_id));
      for (const personId of selectedIds) {
        if (!requesters.has(personId)) {
          throw new Error('Selected people must have requested this item.');
        }
      }
      const selected = new Set(selectedIds);

      const inTarget = new Set<string>();
      for (const row of requestRows) {
        if (row.group_id === groupId) inTarget.add(row.person_id);
      }

      const now = new Date().toISOString();

      // Anyone unselected who currently sits in this group gets their own
      // separate unpriced line.
      for (const personId of inTarget) {
        if (selected.has(personId)) continue;
        const newGroupId = createId('grp');
        await txn.runAsync(
          `INSERT INTO purchase_groups
            (id, trip_id, name, name_key, unit, price_paise, bought, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)`,
          newGroupId,
          target.trip_id,
          target.name,
          target.name_key,
          target.unit,
          now,
          now,
        );
        await txn.runAsync(
          'UPDATE items SET group_id = ? WHERE group_id = ? AND person_id = ?',
          newGroupId,
          groupId,
          personId,
        );
      }

      // Every selected person who is not in the target yet (they had their
      // own split of the same item) moves all of their rows into the target.
      for (const personId of selectedIds) {
        if (inTarget.has(personId)) continue;
        await txn.runAsync(
          `UPDATE items SET group_id = ? WHERE person_id = ? AND group_id IN (${placeholders})`,
          groupId,
          personId,
          ...sameGroupIds,
        );
      }

      // Remove any other same-item group that became empty, but never drop a
      // group that carries a price the user entered for a separate split.
      for (const group of sameGroups) {
        if (group.id === groupId) continue;
        const remaining = await txn.getFirstAsync<{ count: number }>(
          'SELECT COUNT(*) AS count FROM items WHERE group_id = ?',
          group.id,
        );
        if ((remaining?.count ?? 0) > 0) continue;
        if (group.price_paise > 0) {
          throw new Error('Cannot merge: another split of this item already has a price.');
        }
        await txn.runAsync('DELETE FROM purchase_groups WHERE id = ?', group.id);
      }

      await txn.runAsync(
        'UPDATE purchase_groups SET updated_at = ? WHERE id = ?',
        now,
        groupId,
      );
    });
  }

  async addExtra(tripId: string, input: CreateExtraInput): Promise<TripExtra> {
    const db = await getDatabase();
    const label = requireName(input.label, 'Enter a label.');
    const amountPaise = validateExtraAmount(input.amountPaise);

    let created!: TripExtra;
    await db.withExclusiveTransactionAsync(async (txn) => {
      const trip = await txn.getFirstAsync<{ id: string }>(
        'SELECT id FROM trips WHERE id = ?',
        tripId,
      );
      if (!trip) throw new Error('That trip could not be found.');

      const orderRow = await txn.getFirstAsync<{ next_order: number }>(
        'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM trip_extras WHERE trip_id = ?',
        tripId,
      );
      const now = new Date().toISOString();
      const row: ExtraRow = {
        id: createId('extra'),
        trip_id: tripId,
        label,
        amount_paise: amountPaise,
        sort_order: orderRow?.next_order ?? 0,
        created_at: now,
      };
      await txn.runAsync(
        `INSERT INTO trip_extras (id, trip_id, label, amount_paise, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        row.id,
        row.trip_id,
        row.label,
        row.amount_paise,
        row.sort_order,
        row.created_at,
      );
      await recalcTripExtras(txn, tripId, now);
      created = mapExtra(row);
    });
    return created;
  }

  async updateExtra(extraId: string, input: UpdateExtraInput): Promise<void> {
    if (input.label === undefined && input.amountPaise === undefined) return;
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      const current = await txn.getFirstAsync<ExtraRow>(
        'SELECT * FROM trip_extras WHERE id = ?',
        extraId,
      );
      if (!current) throw new Error('That charge could not be found.');

      const label = input.label === undefined ? current.label : requireName(input.label, 'Enter a label.');
      const amountPaise =
        input.amountPaise === undefined ? current.amount_paise : validateExtraAmount(input.amountPaise);

      await txn.runAsync(
        'UPDATE trip_extras SET label = ?, amount_paise = ? WHERE id = ?',
        label,
        amountPaise,
        extraId,
      );
      await recalcTripExtras(txn, current.trip_id, new Date().toISOString());
    });
  }

  async deleteExtra(extraId: string): Promise<void> {
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      const current = await txn.getFirstAsync<ExtraRow>(
        'SELECT * FROM trip_extras WHERE id = ?',
        extraId,
      );
      if (!current) throw new Error('That charge could not be found.');
      await txn.runAsync('DELETE FROM trip_extras WHERE id = ?', extraId);
      await recalcTripExtras(txn, current.trip_id, new Date().toISOString());
    });
  }

  async getSlip(tripId: string): Promise<Slip | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<SlipRow>('SELECT * FROM slips WHERE trip_id = ?', tripId);
    return row ? mapSlip(row) : null;
  }

  async ensureSlip(tripId: string, input: EnsureSlipInput): Promise<Slip> {
    const db = await getDatabase();
    let created!: Slip;

    await db.withExclusiveTransactionAsync(async (txn) => {
      const trip = await txn.getFirstAsync<TripRow>('SELECT * FROM trips WHERE id = ?', tripId);
      if (!trip) throw new Error('That trip could not be found.');

      const existing = await txn.getFirstAsync<SlipRow>(
        'SELECT * FROM slips WHERE trip_id = ?',
        tripId,
      );
      if (existing) {
        created = mapSlip(existing);
        return;
      }

      const counter = await txn.getFirstAsync<SlipCounterRow>(
        'SELECT * FROM slip_counters WHERE id = 1',
      );
      const nextNumber =
        counter && Number.isSafeInteger(counter.next_number) && counter.next_number >= 1
          ? counter.next_number
          : 1;
      const prefix = normalizeSlipPrefix(
        input.prefix.trim().length > 0 ? input.prefix : (counter?.prefix ?? ''),
      );
      const now = validateSlipDateTime(input.now ?? new Date().toISOString());
      const defaults = sanitizeSlipDefaults(input.defaults);
      const row: SlipRow = {
        id: createId('slip'),
        trip_id: tripId,
        slip_no: formatSlipNo(prefix, nextNumber),
        date_time: now,
        trip_title: trip.title,
        shop_name: defaults.shopName,
        shop_address: defaults.shopAddress,
        shop_phone: defaults.shopPhone,
        buyer_name: defaults.buyerName,
        buyer_phone: defaults.buyerPhone,
        payment_mode: defaults.paymentMode,
        gstin: defaults.gstin,
        gstin_visible: defaults.gstinVisible ? 1 : 0,
        note: defaults.note,
        logo_uri: defaults.logoUri,
        hide_flags: JSON.stringify(defaults.hideFlags),
        created_at: now,
        updated_at: now,
      };

      await txn.runAsync(
        `INSERT INTO slip_counters (id, prefix, next_number, updated_at)
         VALUES (1, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           prefix = excluded.prefix,
           next_number = excluded.next_number,
           updated_at = excluded.updated_at`,
        prefix,
        nextNumber + 1,
        now,
      );
      await txn.runAsync(
        `INSERT INTO slips
          (id, trip_id, slip_no, date_time, trip_title, shop_name, shop_address, shop_phone,
           buyer_name, buyer_phone, payment_mode, gstin, gstin_visible, note, logo_uri,
           hide_flags, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row.id,
        row.trip_id,
        row.slip_no,
        row.date_time,
        row.trip_title,
        row.shop_name,
        row.shop_address,
        row.shop_phone,
        row.buyer_name,
        row.buyer_phone,
        row.payment_mode,
        row.gstin,
        row.gstin_visible,
        row.note,
        row.logo_uri,
        row.hide_flags,
        row.created_at,
        row.updated_at,
      );
      created = mapSlip(row);
    });

    return created;
  }

  async updateSlip(tripId: string, input: UpdateSlipInput): Promise<Slip> {
    const db = await getDatabase();
    const current = await db.getFirstAsync<SlipRow>(
      'SELECT * FROM slips WHERE trip_id = ?',
      tripId,
    );
    if (!current) throw new Error('That slip could not be found.');

    const nextRow: SlipRow = {
      ...current,
      trip_title:
        input.tripTitle === undefined ? current.trip_title : validateSlipTitle(input.tripTitle),
      date_time:
        input.dateTime === undefined ? current.date_time : validateSlipDateTime(input.dateTime),
      shop_name:
        input.shopName === undefined ? current.shop_name : cleanSlipText(input.shopName, 120),
      shop_address:
        input.shopAddress === undefined
          ? current.shop_address
          : cleanSlipText(input.shopAddress, 240),
      shop_phone:
        input.shopPhone === undefined ? current.shop_phone : cleanSlipText(input.shopPhone, 40),
      buyer_name:
        input.buyerName === undefined ? current.buyer_name : cleanSlipText(input.buyerName, 120),
      buyer_phone:
        input.buyerPhone === undefined ? current.buyer_phone : cleanSlipText(input.buyerPhone, 40),
      payment_mode:
        input.paymentMode === undefined
          ? current.payment_mode
          : validatePaymentMode(input.paymentMode),
      gstin: input.gstin === undefined ? current.gstin : cleanSlipGstin(input.gstin),
      gstin_visible:
        input.gstinVisible === undefined ? current.gstin_visible : input.gstinVisible ? 1 : 0,
      note: input.note === undefined ? current.note : cleanSlipText(input.note, 300),
      logo_uri: input.logoUri === undefined ? current.logo_uri : cleanSlipLogoUri(input.logoUri),
      hide_flags:
        input.hideFlags === undefined
          ? current.hide_flags
          : JSON.stringify(normalizeHideFlags(input.hideFlags)),
      updated_at: new Date().toISOString(),
    };

    await db.runAsync(
      `UPDATE slips
       SET date_time = ?, trip_title = ?, shop_name = ?, shop_address = ?, shop_phone = ?,
           buyer_name = ?, buyer_phone = ?, payment_mode = ?, gstin = ?, gstin_visible = ?,
           note = ?, logo_uri = ?, hide_flags = ?, updated_at = ?
       WHERE trip_id = ?`,
      nextRow.date_time,
      nextRow.trip_title,
      nextRow.shop_name,
      nextRow.shop_address,
      nextRow.shop_phone,
      nextRow.buyer_name,
      nextRow.buyer_phone,
      nextRow.payment_mode,
      nextRow.gstin,
      nextRow.gstin_visible,
      nextRow.note,
      nextRow.logo_uri,
      nextRow.hide_flags,
      nextRow.updated_at,
      tripId,
    );

    return mapSlip(nextRow);
  }

  async getSlipCounter(): Promise<SlipCounter | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<SlipCounterRow>(
      'SELECT * FROM slip_counters WHERE id = 1',
    );
    if (!row) return null;
    return {
      prefix: normalizeSlipPrefix(row.prefix),
      nextNumber:
        Number.isSafeInteger(row.next_number) && row.next_number >= 1 ? row.next_number : 1,
    };
  }

  async resetSlipCounter(prefix: string): Promise<SlipCounter> {
    const db = await getDatabase();
    const normalized = normalizeSlipPrefix(prefix);
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO slip_counters (id, prefix, next_number, updated_at)
       VALUES (1, ?, 1, ?)
       ON CONFLICT(id) DO UPDATE SET
         prefix = excluded.prefix,
         next_number = 1,
         updated_at = excluded.updated_at`,
      normalized,
      now,
    );
    return { prefix: normalized, nextNumber: 1 };
  }
}
