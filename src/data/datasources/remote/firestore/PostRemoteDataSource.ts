import {
  collection,
  getDoc,
  getDocs,
  getDocsFromServer,
  addDoc,
  runTransaction,
  writeBatch,
  setDoc,
  updateDoc,
  doc,
  deleteDoc,
  query,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
  increment,
} from 'firebase/firestore';
import { auth, db } from '@/core/firebase/firebaseConfig';
import { formatRelativeTime } from '@/core/utils/relativeTime';
import { CommentInput, PostComment, TravelPost } from '@/domain/entities/post';

/** Dữ liệu tối thiểu để ghi một bài viết lên Firestore (ảnh đã có URL sau khi upload) */
export interface PostPayload {
  authorUid: string;
  authorName: string;
  authorAvatar: string;
  destinationTag: string;
  caption: string;
  imageUrl: string;
}

function timestampToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

export class PostRemoteDataSource {
  private col = collection(db, 'posts');

  async getFeedPosts(): Promise<TravelPost[]> {
    const q = query(this.col, orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocsFromServer(q);
    return snap.docs.filter(d => !d.metadata.hasPendingWrites).map((d) => {
      const data = d.data();
      const createdAt = timestampToMs(data.createdAt);
      return {
        ...data,
        id: d.id,
        createdAt,
        timeAgo: formatRelativeTime(createdAt),
        likesCount: data.likesCount ?? 0,
        commentsCount: data.commentsCount ?? 0,
        isSynced: true,
      } as TravelPost;
    });
  }

  async createPost(payload: PostPayload): Promise<TravelPost> {
    const docRef = await addDoc(this.col, {
      ...payload,
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
    });
    return {
      ...payload,
      id: docRef.id,
      likesCount: 0,
      commentsCount: 0,
      timeAgo: 'Vừa xong',
      createdAt: Date.now(),
      isSynced: true,
    };
  }

  /** Ghi đè/tạo mới theo id cục bộ — dùng cho Sync Engine đẩy bài viết đã tạo khi offline */
  async upsertPost(post: TravelPost): Promise<void> {
    const postRef = doc(this.col, post.id);
    const snap = await getDoc(postRef);
    const contentPayload: PostPayload = {
      authorUid: post.authorUid,
      authorName: post.authorName,
      authorAvatar: post.authorAvatar,
      destinationTag: post.destinationTag,
      caption: post.caption,
      imageUrl: post.imageUrl,
    };

    if (!snap.exists()) {
      await setDoc(postRef, {
        ...contentPayload,
        likesCount: 0,
        commentsCount: 0,
        createdAt: Timestamp.fromMillis(post.createdAt),
      });
      return;
    }

    // Bài đã tồn tại từ lần thử trước: chỉ cập nhật nội dung, tuyệt đối không chạm vào
    // authorUid / likesCount / commentsCount / lastCommentId để tuân thủ Firestore Rules.
    await updateDoc(postRef, {
      authorName: contentPayload.authorName,
      authorAvatar: contentPayload.authorAvatar,
      destinationTag: contentPayload.destinationTag,
      caption: contentPayload.caption,
      imageUrl: contentPayload.imageUrl,
    });
  }

  private async setLike(postId: string, liked: boolean, uid = auth.currentUser?.uid): Promise<void> {
    if (!uid || uid !== auth.currentUser?.uid) throw Error('Sai tài khoản thả tim.');
    const post = doc(this.col, postId);
    const like = doc(post, 'likes', uid);
    await runTransaction(db, async transaction => {
      if ((await transaction.get(like)).exists() === liked) return;
      if (liked) transaction.set(like, { createdAt: serverTimestamp() });
      else transaction.delete(like);
      transaction.update(post, { likesCount: increment(liked ? 1 : -1) });
    });
  }

  likePost(postId: string, uid?: string): Promise<void> {
    return this.setLike(postId, true, uid);
  }

  unlikePost(postId: string, uid?: string): Promise<void> {
    return this.setLike(postId, false, uid);
  }

  async getComments(postId: string): Promise<PostComment[]> {
    const commentsCol = collection(db, 'posts', postId, 'comments');
    const snap = await getDocs(query(commentsCol, orderBy('createdAt', 'asc'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        postId,
        authorUid: data.authorUid ?? '',
        authorName: data.authorName ?? 'Ẩn danh',
        authorAvatar: data.authorAvatar ?? '',
        body: data.body ?? '',
        createdAt: timestampToMs(data.createdAt),
      } as PostComment;
    });
  }

  async addComment(postId: string, comment: CommentInput): Promise<PostComment> {
    const commentsCol = collection(db, 'posts', postId, 'comments');
    const docRef = doc(commentsCol);
    const batch = writeBatch(db);
    batch.set(docRef, { ...comment, createdAt: serverTimestamp() });
    batch.update(doc(this.col, postId), { commentsCount: increment(1), lastCommentId: docRef.id });
    await batch.commit();
    return {
      ...comment,
      id: docRef.id,
      postId,
      createdAt: Date.now(),
    };
  }

  async deletePost(postId: string): Promise<void> {
    await deleteDoc(doc(this.col, postId));
  }
}
