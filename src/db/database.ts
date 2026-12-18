import * as SQLite from 'expo-sqlite';
import { logWarning } from '../utils/errors';
import { MIGRATIONS } from './migrations';

export const DATABASE_NAME = 'sliplist.db';

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function openAndPrepare(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);

  // WAL keeps reads fast while writing; foreign_keys must be enabled per connection.
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await runMigrations(db);
  return db;
}

/**
 * Apply pending migrations in order, each inside an exclusive transaction.
 * `PRAGMA user_version` stores the schema version and rolls back with the
 * transaction if any statement fails.
 */
export async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let currentVersion = row?.user_version ?? 0;

  for (const migration of MIGRATIONS) {
    if (migration.version <= currentVersion) continue;

    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.execAsync(migration.up);
      await txn.execAsync(`PRAGMA user_version = ${migration.version}`);
    });

    currentVersion = migration.version;
  }
}

/** Shared singleton connection. Opens and migrates the database on first use. */
export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = openAndPrepare().catch((error: unknown) => {
      // Allow a retry after a failed open/migration (e.g. transient storage error).
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

/** Close the connection (used by backup/restore and tests). */
export async function closeDatabase(): Promise<void> {
  const pending = databasePromise;
  databasePromise = null;
  if (!pending) return;
  try {
    const db = await pending;
    await db.closeAsync();
  } catch (error) {
    logWarning('Failed to close database', error);
  }
}
