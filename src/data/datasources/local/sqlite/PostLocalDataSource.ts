import { getDatabase, writeTransaction } from './database';
import { TravelPost } from '@/domain/entities/post';
import { formatRelativeTime } from '@/core/utils/relativeTime';

interface PostCacheRow {
  id: string;
  author_uid: string;
  author_name: string;
  author_avatar: string;
  destination_tag: string;
  caption: string;
  image_url: string;
  likes_count: number;
  comments_count: number;
  time_ago: string;
  created_at: number;
  is_synced: number;
}

function rowToPost(row: PostCacheRow): TravelPost {
  return {
    id: row.id,
    authorUid: row.author_uid,
    authorName: row.author_name,
    authorAvatar: row.author_avatar,
    destinationTag: row.destination_tag,
    imageUrl: row.image_url,
    caption: row.caption,
    likesCount: row.likes_count,
    commentsCount: row.comments_count,
    timeAgo: formatRelativeTime(row.created_at),
    createdAt: row.created_at,
    isSynced: Boolean(row.is_synced),
  };
}

/** Đọc/ghi bảng posts_cache — bộ đệm bảng tin cho chế độ ngoại tuyến */
export class PostLocalDataSource {
  async getByAuthor(uid: string): Promise<TravelPost[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<PostCacheRow>(
      'SELECT * FROM posts_cache WHERE author_uid = ? ORDER BY created_at DESC', [uid]
    );
    return rows.map(rowToPost);
  }

  async getCachedPosts(uid: string): Promise<TravelPost[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<PostCacheRow>(
      `SELECT * FROM posts_cache
       WHERE (is_synced=1 AND is_in_feed=1 AND (image_url LIKE 'https://%' OR image_url=''))
         OR (is_synced=0 AND author_uid=?)
       ORDER BY created_at DESC`, [uid]
    );
    return rows.map(rowToPost);
  }

  async savePost(post: TravelPost, tx?: Awaited<ReturnType<typeof getDatabase>>): Promise<void> {
    const db = tx ?? await getDatabase();
    await db.runAsync(
      `INSERT OR REPLACE INTO posts_cache
      (id, author_uid, author_name, author_avatar, destination_tag, caption, image_url, likes_count, comments_count, time_ago, created_at, is_synced)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        post.id,
        post.authorUid,
        post.authorName,
        post.authorAvatar,
        post.destinationTag,
        post.caption,
        post.imageUrl,
        post.likesCount,
        post.commentsCount,
        post.timeAgo,
        post.createdAt,
        post.isSynced === false ? 0 : 1,
      ]
    );
  }

  async saveFeedPosts(posts: TravelPost[], isCurrent: () => boolean): Promise<void> {
    await writeTransaction(async tx => {
      if (!isCurrent()) return;
      // Keep historical rows available to the profile and keep offline drafts intact.
      await tx.runAsync('UPDATE posts_cache SET is_in_feed=0 WHERE is_in_feed=1 AND is_synced=1');
      for (const post of posts) {
        if (await tx.getFirstAsync('SELECT id FROM posts_cache WHERE id=? AND is_synced=0', [post.id])) continue;
        await this.savePost(post, tx);
      }
    });
  }

  async likedIds(uid: string) {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ post_id: string }>('SELECT post_id FROM post_likes WHERE uid=?', [uid]);
    return rows.map(row => row.post_id);
  }

  async withPendingLikes(posts: TravelPost[], uid: string) {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ post_id: string; delta: number }>(
      `SELECT json_extract(payload_json, '$.id') AS post_id,
              SUM(json_extract(payload_json, '$.delta')) AS delta
       FROM sync_queue WHERE owner_uid=? AND table_name='posts' AND action='UPDATE'
       GROUP BY post_id`, [uid]);
    const deltas = new Map(rows.map(row => [row.post_id, row.delta]));
    return posts.map(post => ({
      ...post, likesCount: Math.max(0, post.likesCount + (deltas.get(post.id) ?? 0)),
    }));
  }

  async markSynced(postId: string, imageUrl: string, queueId: string) {
    await writeTransaction(async tx => {
      await tx.runAsync('UPDATE posts_cache SET image_url=?, is_synced=1 WHERE id=?', [imageUrl, postId]);
      await tx.runAsync('DELETE FROM sync_queue WHERE id=?', [queueId]);
    });
  }

  async deletePost(postId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM posts_cache WHERE id = ?', [postId]);
  }

  async countCachedPosts(): Promise<number> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ total: number }>('SELECT COUNT(*) AS total FROM posts_cache');
    return row?.total ?? 0;
  }
}
