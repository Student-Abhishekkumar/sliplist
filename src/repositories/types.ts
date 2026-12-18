import type { Item, Person, RoundOffMode, Trip, TripExtra, TripStatus } from '../db/models';
import type { Unit } from '../utils/quantity';

export interface TripSummary extends Trip {
  peopleCount: number;
  itemCount: number;
  peopleNames: string[];
}

export interface PersonWithItems extends Person {
  items: Item[];
}

export interface TripDetail {
  trip: Trip;
  people: PersonWithItems[];
}

export interface CreateTripInput {
  title: string;
  date: string;
  roundOffMode?: RoundOffMode;
}

export interface UpdateTripInput {
  title?: string;
  date?: string;
  roundOffMode?: RoundOffMode;
  status?: TripStatus;
}

export interface CreatePersonInput {
  name: string;
  phone?: string | null;
}

export interface UpdatePersonInput {
  name?: string;
  phone?: string | null;
}

export interface CreateItemInput {
  name: string;
  qtyMilli: number;
  unit: Unit;
  note?: string | null;
}

/** One person plus their items, used when saving a Paste-to-List draft in bulk. */
export interface DraftPersonInput {
  name: string;
  phone?: string | null;
  items: CreateItemInput[];
}

export interface CreateTripWithPeopleInput extends CreateTripInput {
  people: DraftPersonInput[];
}

export interface UpdateItemInput {
  name?: string;
  qtyMilli?: number;
  unit?: Unit;
  note?: string | null;
}

/** One person's share of a merged shopping line, aggregated from their items. */
export interface ShoppingParticipant {
  personId: string;
  personName: string;
  qtyMilli: number;
  itemIds: string[];
}

/** A purchase group as shown in shopping mode (one merged line). */
export interface ShoppingItem {
  /** purchase_groups.id */
  id: string;
  tripId: string;
  name: string;
  nameKey: string;
  unit: Unit;
  /** Price entered for the whole merged line, in paise. */
  pricePaise: number;
  bought: boolean;
  totalQtyMilli: number;
  participants: ShoppingParticipant[];
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingData {
  trip: Trip;
  items: ShoppingItem[];
  extras: TripExtra[];
  people: Person[];
}

export interface CreateExtraInput {
  label: string;
  /** Signed paise: charges positive, discounts negative. */
  amountPaise: number;
}

export interface UpdateExtraInput {
  label?: string;
  amountPaise?: number;
}

/**
 * The only data surface screens and stores talk to. The SQLite implementation
 * lives behind this interface so a cloud-synced (Supabase) implementation can
 * be swapped in later without touching the UI.
 */
export interface TripRepository {
  listTrips(filter?: { status?: TripStatus }): Promise<TripSummary[]>;
  /** Completed trips (newest first), optionally filtered by person/item/date text. */
  listHistory(search?: string): Promise<TripSummary[]>;
  getTrip(id: string): Promise<Trip | null>;
  getTripDetail(id: string): Promise<TripDetail | null>;
  createTrip(input: CreateTripInput): Promise<Trip>;
  updateTrip(id: string, input: UpdateTripInput): Promise<void>;
  deleteTrip(id: string): Promise<void>;

  addPerson(tripId: string, input: CreatePersonInput): Promise<Person>;
  updatePerson(personId: string, input: UpdatePersonInput): Promise<void>;
  deletePerson(personId: string): Promise<void>;

  addItem(personId: string, input: CreateItemInput): Promise<Item>;
  updateItem(itemId: string, input: UpdateItemInput): Promise<void>;
  deleteItem(itemId: string): Promise<void>;
  getItem(itemId: string): Promise<Item | null>;

  /** Distinct item_catalog names plus existing item names, for paste suggestions. */
  listCatalogNames(): Promise<string[]>;
  /**
   * Create a trip, its people, and their items atomically. Duplicate person
   * names (case-insensitive) are merged into one person; items auto-group.
   */
  createTripWithPeople(input: CreateTripWithPeopleInput): Promise<Trip>;
  /**
   * Append people and items to an existing trip atomically. People matching an
   * existing name (case-insensitive) are merged; new people are appended.
   */
  addPeopleToTrip(tripId: string, people: DraftPersonInput[]): Promise<void>;

  /** Everything shopping mode needs for a trip, or null if the trip is gone. */
  getShoppingData(tripId: string): Promise<ShoppingData | null>;
  updateGroupPrice(groupId: string, pricePaise: number): Promise<void>;
  setGroupBought(groupId: string, bought: boolean): Promise<void>;
  /**
   * Set exactly who shares a purchase group. Selected people's items for the
   * same name+unit move into this group; unselected people currently in the
   * group get their own separate group.
   */
  setGroupParticipants(groupId: string, personIds: string[]): Promise<void>;

  addExtra(tripId: string, input: CreateExtraInput): Promise<TripExtra>;
  updateExtra(extraId: string, input: UpdateExtraInput): Promise<void>;
  deleteExtra(extraId: string): Promise<void>;
}
