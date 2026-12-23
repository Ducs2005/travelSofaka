import { getDatabase, writeTransaction } from './database';

export interface LibraryEntry {
  id: string;
  title: string;
  image: string;
  savedAt: number;
  stars: number;
  note: string;
}

export async function listPlaces(uid: string) {
  const db = await getDatabase();
  return db.getAllAsync<LibraryEntry>(
    'SELECT id,title,image,saved_at AS savedAt,stars,note FROM place_library WHERE uid=? ORDER BY saved_at DESC, rowid DESC',
    [uid]
  );
}

export function writePlace(uid: string, entry: LibraryEntry) {
  return writeTransaction(async tx => {
    if (!entry.savedAt && !entry.stars && !entry.note) {
      await tx.runAsync('DELETE FROM place_library WHERE uid=? AND id=?', [uid, entry.id]);
      return;
    }
    await tx.runAsync(
      'INSERT OR REPLACE INTO place_library(uid,id,title,image,saved_at,stars,note) VALUES (?,?,?,?,?,?,?)',
      [uid, entry.id, entry.title, entry.image, entry.savedAt, entry.stars, entry.note]
    );
  });
}
