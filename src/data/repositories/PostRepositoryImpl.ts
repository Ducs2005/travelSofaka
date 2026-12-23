import { IPostRepository } from '@/domain/repositories/post_repository';
import {
  CommentInput,
  CreatePostInput,
  PostComment,
  TravelPost,
} from '@/domain/entities/post';
import { formatRelativeTime } from '@/core/utils/relativeTime';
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
 * - Đọc: trả dữ liệu tức thì từ SQLite (posts_cache), làm mới từ Firestore khi có mạng.
 * - Ghi: luôn ghi được vào SQLite; khi ngoại tuyến bản ghi được đánh dấu is_synced = 0
 *   và xếp vào sync_queue để Sync Engine đẩy lên Cloud Firestore sau.
 */
export class PostRepositoryImpl implements IPostRepository {
  constructor(
    private readonly localDataSource: PostLocalDataSource = new PostLocalDataSource(),
    private readonly syncQueue: SyncQueueLocalDataSource = new SyncQueueLocalDataSource(),
    private readonly remote: PostRemoteDataSource = new PostRemoteDataSource()
  ) {}

  async getFeedPosts(): Promise<TravelPost[]> {
    const uid = this.syncQueue.currentUid();
    if (!uid) return [];
    let posts = await this.localDataSource.getCachedPosts(uid);
    try {
      const remotePosts = await this.remote.getFeedPosts();
      if (this.syncQueue.currentUid() !== uid) return [];
      if (remotePosts.length > 0) {
        await this.localDataSource.savePosts(remotePosts);
        posts = mergeFeedPosts(posts, remotePosts);
      }
    } catch {
      // Keep the account-filtered cache when the server is unavailable.
    }
    if (this.syncQueue.currentUid() !== uid) return [];
    if (!posts.length) posts = await this.seedDemoPosts();
    return this.localDataSource.withPendingLikes(posts, uid);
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

  /** Dữ liệu mẫu cho lần chạy đầu tiên (khi cả Firestore và SQLite đều trống) */
  private async seedDemoPosts(): Promise<TravelPost[]> {
    const now = Date.now();
    const seeds: TravelPost[] = [
      {
        id: 'post_seed_hoian',
        authorUid: 'user_minhanh',
        authorName: 'Minh Anh',
        authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120',
        destinationTag: '📍 Hoi An Ancient Town',
        imageUrl: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=800',
        caption: 'Cả nhóm đi thuyền ngắm đèn lồng, ăn cao lầu và bánh mì Phượng! 🏮🛶',
        likesCount: 128,
        commentsCount: 14,
        timeAgo: formatRelativeTime(now - 2 * 3600000),
        createdAt: now - 2 * 3600000,
        isSynced: true,
      },
      {
        id: 'post_seed_dalat',
        authorUid: 'user_baobao',
        authorName: 'Bảo Bảo',
        authorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120',
        destinationTag: '📍 Da Lat Pine Hills',
        imageUrl: 'https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?w=800',
        caption: 'Cà phê sáng giữa rừng thông se lạnh ☕🌲',
        likesCount: 94,
        commentsCount: 8,
        timeAgo: formatRelativeTime(now - 86400000),
        createdAt: now - 86400000,
        isSynced: true,
      },
    ];

    await this.localDataSource.savePosts(seeds);
    return seeds;
  }
}
