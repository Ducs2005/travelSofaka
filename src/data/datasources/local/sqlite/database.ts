import * as SQLite from 'expo-sqlite';
import {
  CREATE_TRIPS_TABLE,
  CREATE_ACTIVITIES_TABLE,
  CREATE_EXPENSES_TABLE,
  CREATE_POSTS_CACHE_TABLE,
  CREATE_SYNC_QUEUE_TABLE,
} from './schema';

const DATABASE_NAME = 'travelsofaka.db';
let opening: Promise<SQLite.SQLiteDatabase> | undefined;

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  opening ??= SQLite.openDatabaseAsync(DATABASE_NAME).then(async db => {
    await initDatabase(db);
    return db;
  }).catch(error => {
    opening = undefined;
    throw error;
  });
  return opening;
}

// Serialize cache refreshes and user saves so two writers cannot compete for SQLite.
let lastWrite = Promise.resolve();

export function writeTransaction(task: (db: SQLite.SQLiteDatabase) => Promise<void>): Promise<void> {
  const next = lastWrite.then(async () => {
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(task);
  });
  lastWrite = next.catch(() => undefined);
  return next;
}

export async function initDatabase(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS place_library (
      uid TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, image TEXT NOT NULL,
      saved_at INTEGER NOT NULL, stars INTEGER NOT NULL, note TEXT NOT NULL,
      PRIMARY KEY(uid, id)
    );
    ${CREATE_TRIPS_TABLE}
    CREATE TABLE IF NOT EXISTS deleted_items (
      kind TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY(kind, id)
    );
    CREATE TABLE IF NOT EXISTS trip_selection (uid TEXT PRIMARY KEY, trip_id TEXT NOT NULL);
    ${CREATE_ACTIVITIES_TABLE}
    ${CREATE_EXPENSES_TABLE}
    ${CREATE_POSTS_CACHE_TABLE}
    ${CREATE_SYNC_QUEUE_TABLE}
  `);
  await migratePostsCache(db);
}

/** Nâng cấp CSDL cũ (Sprint 1) — bổ sung cột is_synced cho bảng posts_cache */
async function migratePostsCache(db: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(posts_cache);');
  if (columns.some((column) => column.name === 'is_synced')) return;
  await db.execAsync('ALTER TABLE posts_cache ADD COLUMN is_synced INTEGER NOT NULL DEFAULT 1;');
}
