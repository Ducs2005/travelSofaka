import { discardCopy } from '../local/postImages';
import NetInfo from '@react-native-community/netinfo';
import { ISyncEngine } from '@/domain/repositories/sync_repository';
import { SyncQueueItem, SyncResult, SyncTableName, TravelPost } from '@/domain/entities';
import { getDatabase } from '../local/sqlite/database';
import { PostLocalDataSource } from '../local/sqlite/PostLocalDataSource';
import { SyncQueueLocalDataSource } from '../local/sqlite/SyncQueueLocalDataSource';
import { PostRemoteDataSource } from '../remote/firestore/PostRemoteDataSource';
import { ExpenseRemoteDataSource } from '../remote/firestore/ExpenseRemoteDataSource';
import { TripRemoteDataSource } from '../remote/firestore/TripRemoteDataSource';
import { createPostImageStorage } from '../remote/storage/PostImageStorage';
import type { PostImageStorage } from '../remote/storage/PostImageStorage';
import { drainSyncQueue } from './drainSyncQueue';

/** Bài viết nằm trong sync_queue có thể còn giữ ảnh cục bộ chưa upload được lúc tạo */
interface QueuedPost extends TravelPost {
  localImageUri?: string;
  uploadedUrl?: string;
  preserved?: boolean;
}

/** Cho phép truyền NetInfo giả trong lúc kiểm thử */
export interface NetworkMonitor {
  fetch(): Promise<{ isConnected: boolean | null }>;
  addEventListener(listener: (state: { isConnected: boolean | null }) => void): () => void;
}

export type SyncListener = (result: SyncResult) => void;

const defaultNetworkMonitor: NetworkMonitor = {
  fetch: async () => {
    const state = await NetInfo.fetch();
    return { isConnected: state.isInternetReachable === false ? false : state.isConnected };
  },
  addEventListener: (listener) =>
    NetInfo.addEventListener((state) => listener({ isConnected: state.isInternetReachable === false ? false : state.isConnected })),
};

/**
 * OFF-03: Sync Engine — lắng nghe kết nối mạng bằng NetInfo, khi thiết bị có mạng trở lại thì
 * quét bảng sync_queue và đẩy tuần tự từng bản ghi lên Cloud Firestore (Last-Write-Wins theo
 * createdAt), sau đó đánh dấu is_synced = 1 trong SQLite.
 */
export class SyncEngine implements ISyncEngine {
  private online = false;
  private session = 0;

  accountChanged() {
    this.session++;
    if (this.queue.currentUid()) void this.syncNow(true).catch(console.warn);
  }
  private readonly statusListeners = new Set<() => void>();

  subscribeStatus(listener: () => void): () => void {
    this.statusListeners.add(listener);
    return () => { this.statusListeners.delete(listener); };
  }

  getStatus() {
    return { isOnline: this.online, isSyncing: this.isSyncing };
  }

  getCounts() {
    return this.queue.getCounts();
  }

  private notifyStatus() {
    this.statusListeners.forEach(listener => listener());
  }
  private isSyncing = false;
  private requested = false;
  private stopNetworkListener: (() => void) | null = null;
  private readonly listeners = new Set<SyncListener>();

  constructor(
    private readonly queue: SyncQueueLocalDataSource = new SyncQueueLocalDataSource(),
    private readonly postLocal: PostLocalDataSource = new PostLocalDataSource(),
    private readonly postRemote: PostRemoteDataSource = new PostRemoteDataSource(),
    private readonly storage: PostImageStorage = createPostImageStorage(),
    private readonly tripRemote: TripRemoteDataSource = new TripRemoteDataSource(),
    private readonly expenseRemote: ExpenseRemoteDataSource = new ExpenseRemoteDataSource(),
    private readonly network: NetworkMonitor = defaultNetworkMonitor
  ) {}

  isOnline(): boolean {
    return this.online;
  }

  /** Đăng ký nhận kết quả mỗi lượt đồng bộ (dùng cho store/UI) */
  subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  start(): () => void {
    if (this.stopNetworkListener) return this.stopNetworkListener;

    let receivedEvent = false;
    const update = (state: { isConnected: boolean | null }) => {
      const wasOffline = !this.online;
      this.online = state.isConnected === true;
      this.notifyStatus();
      if (this.online && wasOffline) {
        void this.syncNow().catch(error => console.warn('Không thể đọc hàng đợi', error));
      }
    };
    const unsubscribe = this.network.addEventListener(state => {
      receivedEvent = true;
      update(state);
    });
    void this.network.fetch().then(state => {
      if (!receivedEvent) update(state);
    }).catch(() => undefined);

    this.stopNetworkListener = () => {
      receivedEvent = true;
      this.online = false;
      unsubscribe();
      this.stopNetworkListener = null;
    };
    return this.stopNetworkListener;
  }

  syncNow(afterWrite = false): Promise<SyncResult> {
    if (afterWrite && this.online && this.isSyncing) this.requested = true;
    return this.run(false);
  }

  retryPaused(): Promise<SyncResult> {
    return this.run(true);
  }

  private async run(paused: boolean): Promise<SyncResult> {
    const uid = this.queue.currentUid();
    const session = this.session;
    const current = () => session === this.session && this.queue.currentUid() === uid;
    if (!uid || !this.online || this.isSyncing) {
      return { pushed: 0, failed: 0, remaining: await this.queue.countPending() };
    }
    this.isSyncing = true;
    try {
      this.notifyStatus();
      const items = paused ? await this.queue.getPaused() : await this.queue.getPending();
      const result = await drainSyncQueue(this.queue, item => this.pushItem(item, uid, current), items, () => this.online && current());
      if (!current()) return { pushed: 0, failed: 0, remaining: 0 };
      this.listeners.forEach((listener) => listener(result));
      return result;
    } finally {
      this.isSyncing = false;
      this.notifyStatus();
      if (this.requested) {
        this.requested = false;
        void this.syncNow().catch(console.warn);
      }
    }
  }

  private async pushItem(item: SyncQueueItem, uid: string, current: () => boolean): Promise<void> {
    try {
      const payload = JSON.parse(item.payloadJson);
      if (item.tableName !== 'posts') {
        const db = await getDatabase();
        if (!await db.getFirstAsync('SELECT id FROM sync_queue WHERE id=?', [item.id])) return;
      }
      if (!current()) throw Error('Phiên đăng nhập đã thay đổi.');
      switch (item.tableName) {
        case 'posts':
          if (item.action === 'UPDATE') {
            if (payload.delta === 1) return await this.postRemote.likePost(payload.id, uid);
            if (payload.delta === -1) return await this.postRemote.unlikePost(payload.id, uid);
            throw Error('Không xác định được thao tác thích.');
          }
          if (payload.authorUid !== uid) throw Error('Sai tài khoản đăng bài.');
          await this.pushPost(item, payload as QueuedPost, current);
          return;
        case 'trips':
          if (item.action === 'DELETE') {
            await this.tripRemote.deleteTrip(payload.id, payload.creatorUid);
            await this.clearDeletedMarker('trips', payload.id);
            return;
          }
          await this.tripRemote.upsertTrip(payload);
          await this.markRowSynced('trips', item.id, payload.id);
          return;
        case 'expenses':
          if (item.action === 'DELETE') {
            await this.expenseRemote.deleteExpense(payload.id, payload.tripId);
            await this.clearDeletedMarker('expenses', payload.id);
            return;
          }
          await this.expenseRemote.upsertExpense(payload);
          await this.markRowSynced('expenses', item.id, payload.id);
          return;
        default:
          throw new Error('Bảng đồng bộ không hợp lệ');
      }
    } catch (error) {
      if (current()) console.warn(`[SyncEngine] Đồng bộ thất bại (${item.tableName}/${item.action}):`, error);
      throw error;
    }
  }

  private async pushPost(item: SyncQueueItem, post: QueuedPost, current: () => boolean): Promise<void> {
    if (item.action === 'DELETE') {
      await this.postRemote.deletePost(post.id);
      await this.postLocal.deletePost(post.id);
      await this.clearDeletedMarker('posts', post.id);
      return;
    }

    // Ảnh chưa upload được lúc tạo bài (ngoại tuyến) — nén & upload lại ở đây
    const { localImageUri, uploadedUrl, preserved, ...remotePost } = post;
    let imageUrl = uploadedUrl ?? post.imageUrl;
    if (localImageUri && !uploadedUrl) {
      imageUrl = await this.storage.uploadPostImage(localImageUri, post.authorUid);
      if (!/^https:\/\//i.test(imageUrl)) throw Error('Ảnh chưa tải lên.');
      // Keep the local preview until the post is acknowledged. A retry can reuse the upload.
      const db = await getDatabase();
      await db.runAsync('UPDATE sync_queue SET payload_json=? WHERE id=? AND owner_uid=?',
        [JSON.stringify({ ...post, uploadedUrl: imageUrl }), item.id, post.authorUid]);
    }
    if (!current()) throw Error('Phiên đăng nhập đã thay đổi.');
    if (!/^https:\/\//i.test(imageUrl)) throw Error('Ảnh chưa tải lên.');
    await this.postRemote.upsertPost({ ...remotePost, imageUrl, isSynced: true });
    await this.postLocal.markSynced(post.id, imageUrl, item.id);
    if (preserved) await discardCopy(post.id, localImageUri);
  }

  private async clearDeletedMarker(kind: 'trips' | 'expenses' | 'posts', id?: string): Promise<void> {
    if (!id) return;
    const db = await getDatabase();
    await db.runAsync('DELETE FROM deleted_items WHERE kind = ? AND id = ?', [kind, id]).catch(() => undefined);
  }

  private async markRowSynced(
    table: Extract<SyncTableName, 'trips' | 'expenses'>,
    queueId: string,
    id?: string
  ): Promise<void> {
    if (!id) return;
    const db = await getDatabase();
    await db.runAsync(`UPDATE ${table} SET is_synced = 1 WHERE id = ? AND EXISTS (SELECT 1 FROM sync_queue WHERE id=?)`, [id, queueId]);
  }
}
