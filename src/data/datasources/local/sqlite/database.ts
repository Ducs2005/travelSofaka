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

  await removeLegacySampleExpenses(db);
  await migrateTripsTable(db);
  await migratePostsCache(db);
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(sync_queue)');
  if (!columns.some(column => column.name === 'owner_uid')) {
    await db.execAsync('ALTER TABLE sync_queue ADD COLUMN owner_uid TEXT');
  }
  // Legacy likes contain the post author, not the actor. Leave ambiguous rows unclaimed.
  await db.execAsync(`
    CREATE INDEX IF NOT EXISTS queue_by_owner ON sync_queue(owner_uid, created_at);
    CREATE TABLE IF NOT EXISTS post_likes (
      uid TEXT NOT NULL, post_id TEXT NOT NULL, PRIMARY KEY(uid, post_id)
    );
    DELETE FROM post_likes WHERE post_id IN ('post_seed_hoian', 'post_seed_dalat');
    DELETE FROM sync_queue WHERE table_name = 'posts' AND action = 'UPDATE'
      AND json_valid(payload_json)
      AND json_extract(payload_json, '$.id') IN ('post_seed_hoian', 'post_seed_dalat');
    UPDATE sync_queue SET owner_uid = CASE
      WHEN table_name='posts' AND action='INSERT' THEN json_extract(payload_json, '$.authorUid')
      WHEN table_name='trips' AND coalesce(json_array_length(payload_json, '$.joinedMemberUids'), 1) <= 1
        THEN json_extract(payload_json, '$.creatorUid')
      WHEN table_name='expenses' THEN (
        SELECT creator_uid FROM trips WHERE id=json_extract(payload_json, '$.tripId')
          AND json_array_length(joined_member_uids)=1
      )
    END WHERE owner_uid IS NULL AND json_valid(payload_json);
  `);
  await preserveLegacyImages(db);
}

async function removeLegacySampleExpenses(db: SQLite.SQLiteDatabase): Promise<void> {
  // These IDs were reserved for sample rows and the old repository never queued them.
  const sample = "id IN ('exp_01', 'exp_02') AND is_synced = 0";
  const legacyRows = await db.getAllAsync(`SELECT 1 FROM expenses WHERE ${sample} LIMIT 1`);
  if (!legacyRows.length) return;

  // This connection is only used by initialization until getDatabase() resolves.
  await db.execAsync('BEGIN IMMEDIATE');
  try {
    await db.execAsync(`
      UPDATE trips
      SET spent_total = (
        SELECT COALESCE(SUM(amount), 0) FROM expenses
        WHERE trip_id = trips.id AND NOT (${sample})
      )
      WHERE id IN (SELECT trip_id FROM expenses WHERE ${sample});
      DELETE FROM expenses WHERE ${sample};
    `);
    await db.execAsync('COMMIT');
  } catch (error) {
    await db.execAsync('ROLLBACK');
    throw error;
  }
}

async function preserveLegacyImages(db: SQLite.SQLiteDatabase) {
  const rows = await db.getAllAsync<{ id: string; payload_json: string }>(
    `SELECT id, payload_json FROM sync_queue WHERE table_name='posts' AND action='INSERT'
     AND owner_uid IS NOT NULL AND json_valid(payload_json)
     AND json_extract(payload_json,'$.localImageUri') IS NOT NULL
     AND json_extract(payload_json,'$.preserved') IS NULL`);
  if (!rows.length) return;
  const { preserveImage, discardCopy } = await import('../postImages');
  for (const row of rows) {
    const post = JSON.parse(row.payload_json);
    let uri: string | undefined;
    try {
      uri = await preserveImage(post.id, post.localImageUri);
      const image = uri;
      await db.withExclusiveTransactionAsync(async tx => {
        await tx.runAsync('UPDATE posts_cache SET image_url=? WHERE id=? AND author_uid=? AND is_synced=0',
          [image, post.id, post.authorUid]);
        await tx.runAsync('UPDATE sync_queue SET payload_json=? WHERE id=?', [
          JSON.stringify({ ...post, imageUrl: image, localImageUri: image, preserved: true }), row.id,
        ]);
      });
    } catch {
      // An old cache file may already have vanished. Preserve the original queue entry.
      if (uri) await discardCopy(post.id, uri);
    }
  }
}

async function migrateTripsTable(db: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(trips);');
  if (!columns.some(column => column.name === 'member_aliases')) {
    await db.execAsync("ALTER TABLE trips ADD COLUMN member_aliases TEXT NOT NULL DEFAULT '{}';");
  }
}

async function migratePostsCache(db: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(posts_cache);');
  if (!columns.some(column => column.name === 'is_synced')) {
    await db.execAsync('ALTER TABLE posts_cache ADD COLUMN is_synced INTEGER NOT NULL DEFAULT 1;');
  }
  if (!columns.some(column => column.name === 'is_in_feed')) {
    await db.execAsync('ALTER TABLE posts_cache ADD COLUMN is_in_feed INTEGER NOT NULL DEFAULT 1;');
  }
  await db.execAsync("DELETE FROM posts_cache WHERE id IN ('post_seed_hoian', 'post_seed_dalat');");
}
