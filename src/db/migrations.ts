export interface Migration {
  version: number;
  name: string;
  up: string;
}

/**
 * Ordered, append-only list of schema migrations. Never edit a shipped
 * migration — add a new version instead and bump `version`.
 */
export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    up: `
      CREATE TABLE trips (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        date TEXT NOT NULL,
        extra_charges_paise INTEGER NOT NULL DEFAULT 0,
        round_off_mode TEXT NOT NULL DEFAULT 'none' CHECK (round_off_mode IN ('none', '1', '5')),
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE trip_extras (
        id TEXT PRIMARY KEY NOT NULL,
        trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
        label TEXT NOT NULL,
        amount_paise INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE people (
        id TEXT PRIMARY KEY NOT NULL,
        trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        phone TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE purchase_groups (
        id TEXT PRIMARY KEY NOT NULL,
        trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        name_key TEXT NOT NULL,
        unit TEXT NOT NULL,
        price_paise INTEGER NOT NULL DEFAULT 0 CHECK (price_paise >= 0),
        bought INTEGER NOT NULL DEFAULT 0 CHECK (bought IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE items (
        id TEXT PRIMARY KEY NOT NULL,
        person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        group_id TEXT NOT NULL REFERENCES purchase_groups(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        qty_milli INTEGER NOT NULL CHECK (qty_milli >= 0),
        unit TEXT NOT NULL,
        note TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE payments (
        id TEXT PRIMARY KEY NOT NULL,
        person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        amount_paise INTEGER NOT NULL,
        date TEXT NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE item_catalog (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL UNIQUE,
        last_price_paise INTEGER NOT NULL DEFAULT 0,
        usage_count INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX idx_trips_status_date ON trips(status, date DESC);
      CREATE INDEX idx_trip_extras_trip ON trip_extras(trip_id);
      CREATE INDEX idx_people_trip ON people(trip_id);
      CREATE INDEX idx_people_trip_sort ON people(trip_id, sort_order);
      CREATE INDEX idx_purchase_groups_trip ON purchase_groups(trip_id);
      CREATE UNIQUE INDEX idx_purchase_groups_match ON purchase_groups(trip_id, name_key, unit);
      CREATE INDEX idx_items_person ON items(person_id);
      CREATE INDEX idx_items_person_sort ON items(person_id, sort_order);
      CREATE INDEX idx_items_group ON items(group_id);
      CREATE INDEX idx_payments_person ON payments(person_id);
    `,
  },
  {
    version: 2,
    name: 'split_purchase_groups',
    // Shared purchases that are split across people need more than one group
    // per (trip, name_key, unit). Drop the uniqueness guarantee and keep a
    // plain lookup index for auto-grouping.
    up: `
      DROP INDEX IF EXISTS idx_purchase_groups_match;
      CREATE INDEX IF NOT EXISTS idx_purchase_groups_match_lookup
        ON purchase_groups(trip_id, name_key, unit);
    `,
  },
];
