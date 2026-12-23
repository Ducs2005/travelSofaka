import { useAuthStore } from '@/core/authStore';
import { auth } from '@/core/firebase/firebaseConfig';
import { MAX_RETRY_COUNT } from '../../sync/drainSyncQueue';
import { getDatabase } from './database';
import { SyncAction, SyncQueueItem, SyncTableName } from '@/domain/entities/sync';

interface SyncQueueRow {
  id: string;
  table_name: SyncTableName;
  action: SyncAction;
  payload_json: string;
  created_at: number;
  retry_count: number;
}

/** Thao tác trên bảng sync_queue — hàng đợi các thay đổi chưa đẩy được lên Firestore */
export class SyncQueueLocalDataSource {
  currentUid() {
    const uid = useAuthStore.getState().user?.uid;
    return uid && auth.currentUser?.uid === uid ? uid : undefined;
  }

  async enqueue(
    tableName: SyncTableName,
    action: SyncAction,
    payload: object,
    transaction?: Awaited<ReturnType<typeof getDatabase>>,
    owner = this.currentUid()
  ): Promise<SyncQueueItem> {
    if (!owner || owner !== this.currentUid()) throw Error('Phiên đăng nhập đã thay đổi.');
    const item: SyncQueueItem = {
      id: `${tableName}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      tableName,
      action,
      payloadJson: JSON.stringify(payload),
      createdAt: Date.now(),
      retryCount: 0,
    };

    const db = transaction ?? await getDatabase();
    // Each edit carries the entire record. Supersede older retries for the same id.
    if (transaction && tableName !== 'posts' && 'id' in payload && typeof payload.id === 'string') {
      await db.runAsync(
        "DELETE FROM sync_queue WHERE owner_uid = ? AND table_name = ? AND json_extract(payload_json, '$.id') = ?",
        [owner, tableName, payload.id]
      );
    }
    await db.runAsync(
      `INSERT OR REPLACE INTO sync_queue (owner_uid, id, table_name, action, payload_json, created_at, retry_count)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [owner, item.id, item.tableName, item.action, item.payloadJson, item.createdAt, item.retryCount]
    );
    return item;
  }

  async getPending(limitCount: number = 50): Promise<SyncQueueItem[]> {
    return this.selectQueue(false, limitCount);
  }

  getPaused(): Promise<SyncQueueItem[]> {
    return this.selectQueue(true, -1);
  }

  private async selectQueue(paused: boolean, limitCount: number) {
    const uid = this.currentUid();
    if (!uid) return [];
    const db = await getDatabase();
    const rows = await db.getAllAsync<SyncQueueRow>(
      `SELECT * FROM sync_queue WHERE owner_uid = ? AND retry_count ${paused ? '>=' : '<'} ? ORDER BY created_at, rowid LIMIT ?`,
      [uid, MAX_RETRY_COUNT, limitCount]
    );
    return rows.map((row) => ({
      id: row.id,
      tableName: row.table_name,
      action: row.action,
      payloadJson: row.payload_json,
      createdAt: row.created_at,
      retryCount: row.retry_count,
    }));
  }

  async remove(id: string): Promise<void> {
    const uid = this.currentUid();
    if (!uid) return;
    const db = await getDatabase();
    await db.runAsync('DELETE FROM sync_queue WHERE id = ? AND owner_uid = ?', [id, uid]);
  }

  async incrementRetry(id: string): Promise<void> {
    const uid = this.currentUid();
    if (!uid) return;
    const db = await getDatabase();
    await db.runAsync('UPDATE sync_queue SET retry_count = retry_count + 1 WHERE id = ? AND owner_uid = ?', [id, uid]);
  }

  async countPending(): Promise<number> {
    return (await this.getCounts()).pendingCount;
  }

  async getCounts() {
    const uid = this.currentUid();
    if (!uid) return { pendingCount: 0, pausedCount: 0 };
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ pendingCount: number; pausedCount: number }>(
      `SELECT COUNT(CASE WHEN retry_count < ? THEN 1 END) AS pendingCount,
              COUNT(CASE WHEN retry_count >= ? THEN 1 END) AS pausedCount
       FROM sync_queue WHERE owner_uid = ?`,
      [MAX_RETRY_COUNT, MAX_RETRY_COUNT, uid]
    );
    return row ?? { pendingCount: 0, pausedCount: 0 };
  }
}
