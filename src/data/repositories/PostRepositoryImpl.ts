import { IPostRepository } from '@/domain/repositories/post_repository';
import {
  CommentInput,
  CreatePostInput,
  PostComment,
  TravelPost,
} from '@/domain/entities/post';
import { PostLocalDataSource } from '../datasources/local/sqlite/PostLocalDataSource';
import { SyncQueueLocalDataSource } from '../datasources/local/sqlite/SyncQueueLocalDataSource';
import { PostRemoteDataSource } from '../datasources/remote/firestore/PostRemoteDataSource';
import { writeTransaction } from '../datasources/local/sqlite/database';
import { discardCopy, preserveImage } from '../datasources/local/postImages';
import { mergeFeedPosts } from './feedMerge';

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 7);
}

/**
 * OFF-02: Repository đọc/ghi Offline-First cho bảng tin.
 * - Đọc: ưu tiên ảnh chụp bảng tin từ Firestore, dùng SQLite khi mất kết nối.
 * - Ghi: luôn ghi được vào SQLite; khi ngoại tuyến bản ghi được đánh dấu is_synced = 0
 *   và xếp vào sync_queue để Sync Engine đẩy lên Cloud Firestore sau.
 */
export class PostRepositoryImpl implements IPostRepository {
  private feedRequest = 0;

  constructor(
    private readonly localDataSource: PostLocalDataSource = new PostLocalDataSource(),
    private readonly syncQueue: SyncQueueLocalDataSource = new SyncQueueLocalDataSource(),
    private readonly remote: PostRemoteDataSource = new PostRemoteDataSource()
  ) {}

  async getFeedPosts(): Promise<TravelPost[]> {
    const uid = this.syncQueue.currentUid();
    if (!uid) return [];
    const request = ++this.feedRequest;
    const isCurrent = () => request === this.feedRequest && this.syncQueue.currentUid() === uid;
    let remotePosts: TravelPost[];
    try {
      remotePosts = await this.remote.getFeedPosts();
    } catch (error) {
      if (!isCurrent()) return [];
      const cached = await this.localDataSource.getCachedPosts(uid);
      if (!isCurrent()) return [];
      if (!cached.length) throw error;
      return this.localDataSource.withPendingLikes(cached, uid);
    }
    if (!isCurrent()) return [];
    const deletedIds = new Set(await this.deletedPostIds());
    const visibleRemote = remotePosts.filter(post => !deletedIds.has(post.id));
    await this.localDataSource.saveFeedPosts(visibleRemote, isCurrent);
    const cached = await this.localDataSource.getCachedPosts(uid);
    if (!isCurrent()) return [];
    return this.localDataSource.withPendingLikes(mergeFeedPosts(cached, visibleRemote), uid);
  }

  private async deletedPostIds(): Promise<string[]> {
    const { getDatabase } = await import('../datasources/local/sqlite/database');
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ id: string }>("SELECT id FROM deleted_items WHERE kind='posts'");
    return rows.map(row => row.id);
  }

  async createPost(input: CreatePostInput): Promise<TravelPost> {
    const createdAt = Date.now();
    if (!input.authorUid || this.syncQueue.currentUid() !== input.authorUid) throw Error('Hãy đăng nhập lại.');
    const id = `post_${createdAt}_${randomSuffix()}`;
    const localImageUri = input.localImageUri ? await preserveImage(id, input.localImageUri) : undefined;
    const post: TravelPost = {
      id,
      authorUid: input.authorUid,
      authorName: input.authorName,
      authorAvatar: input.authorAvatar,
      destinationTag: input.destinationTag,
      caption: input.caption,
      imageUrl: localImageUri ?? input.imageUrl ?? '',
      likesCount: 0,
      commentsCount: 0,
      timeAgo: 'Vừa xong',
      createdAt,
      isSynced: false,
    };

    // Use the same ID online and offline, even if the app closes mid-upload.
    try {
      await writeTransaction(async tx => {
        await this.localDataSource.savePost(post, tx);
        await this.syncQueue.enqueue('posts', 'INSERT', { ...post, localImageUri, preserved: true }, tx, input.authorUid);
      });
    } catch (error) {
      await discardCopy(id, localImageUri);
      throw error;
    }
    return post;
  }

  async deletePost(postId: string): Promise<void> {
    const uid = this.syncQueue.currentUid();
    if (!uid) throw Error('Hãy đăng nhập lại.');
    let localCopyToDiscard: string | undefined;

    await writeTransaction(async tx => {
      const row = await tx.getFirstAsync<{ author_uid: string; is_synced: number; image_url: string }>(
        'SELECT author_uid, is_synced, image_url FROM posts_cache WHERE id = ?',
        [postId]
      );
      if (!row) throw Error('Bài viết không còn tồn tại.');
      if (row.author_uid !== uid) throw Error('Chỉ tác giả mới được xóa bài viết này.');

      await tx.runAsync('DELETE FROM posts_cache WHERE id = ?', [postId]);
      await tx.runAsync('DELETE FROM post_likes WHERE post_id = ?', [postId]);
      await tx.runAsync(
        "DELETE FROM sync_queue WHERE owner_uid = ? AND table_name = 'posts' AND json_extract(payload_json, '$.id') = ?",
        [uid, postId]
      );

      if (row.is_synced === 0) {
        // Bài chưa từng lên server: dọn sạch bản sao ảnh cục bộ, không cần gửi lệnh DELETE.
        localCopyToDiscard = row.image_url;
        return;
      }

      await tx.runAsync("INSERT OR IGNORE INTO deleted_items VALUES ('posts', ?)", [postId]);
      await this.syncQueue.enqueue('posts', 'DELETE', { id: postId, authorUid: uid }, tx, uid);
    });

    if (localCopyToDiscard) {
      await discardCopy(postId, localCopyToDiscard);
    }
  }

  async likePost(postId: string): Promise<void> {
    await this.changeLikes(postId, 1);
  }

  async unlikePost(postId: string): Promise<void> {
    await this.changeLikes(postId, -1);
  }

  async getComments(postId: string): Promise<PostComment[]> {
    return this.remote.getComments(postId);
  }

  async addComment(postId: string, comment: CommentInput): Promise<PostComment> {
    if (!comment.authorUid || this.syncQueue.currentUid() !== comment.authorUid) throw Error('Hãy đăng nhập lại.');
    return this.remote.addComment(postId, comment);
  }

  async countPendingPosts(): Promise<number> {
    return this.syncQueue.countPending();
  }

  likedIds() {
    const uid = this.syncQueue.currentUid();
    return uid ? this.localDataSource.likedIds(uid) : Promise.resolve([]);
  }

  // Store the actor separately from the public post. Never replay a like as a full post.
  private async changeLikes(postId: string, delta: 1 | -1): Promise<void> {
    const uid = this.syncQueue.currentUid();
    if (!uid) throw Error('Hãy đăng nhập lại.');
    await writeTransaction(async tx => {
      const post = await tx.getFirstAsync('SELECT id FROM posts_cache WHERE id=? AND is_synced=1', [postId]);
      if (!post) throw Error('Bài viết chưa đồng bộ.');
      const changed = await tx.runAsync(delta === 1
        ? 'INSERT OR IGNORE INTO post_likes(uid, post_id) VALUES (?, ?)'
        : 'DELETE FROM post_likes WHERE uid=? AND post_id=?', [uid, postId]);
      if (changed.changes) {
        await this.syncQueue.enqueue('posts', 'UPDATE', { id: postId, delta }, tx, uid);
      }
    });
  }
}
