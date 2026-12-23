import { displayError } from '@/core/utils/display';
import { create } from 'zustand';
import { CreatePostInput, PostComment, TravelPost } from '@/domain/entities/post';
import { SyncResult } from '@/domain/entities/sync';
import {
  AddCommentUseCase,
  CreatePostUseCase,
  DeletePostUseCase,
  GetFeedPostsUseCase,
  GetPostCommentsUseCase,
  ToggleLikePostUseCase,
} from '@/domain/usecases/post/PostUseCases';
import { PostRepositoryImpl } from '@/data/repositories/PostRepositoryImpl';
import { syncEngine } from '@/data/datasources/sync';
import { useAuthStore } from '@/presentation/stores/authStore';

const postRepository = new PostRepositoryImpl();
const getFeedPosts = new GetFeedPostsUseCase(postRepository);
const createPost = new CreatePostUseCase(postRepository);
const deletePostUseCase = new DeletePostUseCase(postRepository);
const toggleLikePost = new ToggleLikePostUseCase(postRepository);
const getPostComments = new GetPostCommentsUseCase(postRepository);
const addPostComment = new AddCommentUseCase(postRepository);

let session = 0;
let feedRequest = 0;

function resolveCurrentAuthor() {
  const user = useAuthStore.getState().user;
  if (!user) throw Error('Hãy đăng nhập lại.');
  return { uid: user.uid, name: user.displayName, avatar: user.avatarUrl ?? '' };
}

export interface PublishPostInput {
  caption: string;
  destinationTag: string;
  localImageUri?: string;
}

interface SocialState {
  posts: TravelPost[];
  commentsByPost: Record<string, PostComment[]>;
  likedPostIds: string[];
  pendingCount: number;
  pausedCount: number;
  isSyncing: boolean;
  isOnline: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  isPublishing: boolean;
  error: string | null;

  loadFeed: (options?: { silent?: boolean }) => Promise<void>;
  publishPost: (input: PublishPostInput) => Promise<TravelPost>;
  deletePost: (postId: string) => Promise<void>;
  toggleLike: (postId: string) => Promise<void>;
  loadComments: (postId: string) => Promise<void>;
  addComment: (postId: string, body: string) => Promise<boolean>;
  syncPending: (paused?: boolean) => Promise<SyncResult | undefined>;
  refreshPendingCount: () => Promise<void>;
  clearError: () => void;
}

export const useSocialStore = create<SocialState>((set, get) => ({
  posts: [],
  commentsByPost: {},
  likedPostIds: [],
  pendingCount: 0,
  pausedCount: 0,
  ...syncEngine.getStatus(),
  isLoading: false,
  isRefreshing: false,
  isPublishing: false,
  error: null,

  loadFeed: async (options) => {
    const token = session;
    if (!useAuthStore.getState().user) return;
    const request = ++feedRequest;
    const silent = options?.silent === true;
    set(silent ? { isRefreshing: true } : { isLoading: true, error: null });
    try {
      void get().refreshPendingCount();
      const [posts, likedPostIds] = await Promise.all([getFeedPosts.execute(), postRepository.likedIds()]);
      if (token !== session || request !== feedRequest) return;
      set({
        posts, likedPostIds,
        isLoading: false,
        isRefreshing: false,
        error: null,
      });
    } catch (error) {
      if (token !== session || request !== feedRequest) return;
      set({
        error: displayError(error, 'Không tải được bảng tin.'),
        isLoading: false,
        isRefreshing: false,
      });
    }
  },

  publishPost: async (input) => {
    const token = session;
    const author = resolveCurrentAuthor();
    const payload: CreatePostInput = {
      authorUid: author.uid,
      authorName: author.name,
      authorAvatar: author.avatar,
      destinationTag: input.destinationTag,
      caption: input.caption,
      localImageUri: input.localImageUri,
    };

    set({ isPublishing: true, error: null });
    try {
      const published = await createPost.execute(payload);
      if (token !== session) throw Error('Phiên đăng nhập đã thay đổi.');
      feedRequest++;
      set((state) => ({
        posts: [published, ...state.posts.filter((post) => post.id !== published.id)],
        isPublishing: false, isLoading: false, isRefreshing: false,
      }));
      void syncEngine.syncNow(true).catch(console.warn);
      await get().refreshPendingCount();
      return published;
    } catch (error) {
      if (token !== session) throw error;
      set({
        isPublishing: false,
        error: displayError(error, 'Không đăng được bài viết.'),
      });
      throw error;
    }
  },

  deletePost: async (postId) => {
    const token = session;
    try {
      await deletePostUseCase.execute(postId);
      if (token !== session) return;
      set((state) => {
        const nextComments = { ...state.commentsByPost };
        delete nextComments[postId];
        return {
          posts: state.posts.filter((post) => post.id !== postId),
          likedPostIds: state.likedPostIds.filter((id) => id !== postId),
          commentsByPost: nextComments,
          error: null,
        };
      });
      void syncEngine.syncNow(true).catch(console.warn);
      await get().refreshPendingCount();
    } catch (error) {
      if (token !== session) throw error;
      set({ error: displayError(error, 'Không xóa được bài viết.') });
      throw error;
    }
  },

  toggleLike: async (postId) => {
    const token = session;
    const { posts, likedPostIds } = get();
    if (!posts.some((post) => post.id === postId && post.isSynced !== false)) return;

    const wasLiked = likedPostIds.includes(postId);
    set({
      likedPostIds: wasLiked
        ? likedPostIds.filter((id) => id !== postId)
        : [...likedPostIds, postId],
      posts: posts.map((post) =>
        post.id === postId
          ? { ...post, likesCount: Math.max(0, post.likesCount + (wasLiked ? -1 : 1)) }
          : post
      ),
    });

    try {
      await toggleLikePost.execute(postId, wasLiked);
      if (token !== session) return;
      void syncEngine.syncNow(true).catch(console.warn);
      await get().refreshPendingCount();
    } catch (error) {
      if (token !== session) return;
      void get().loadFeed({ silent: true });
      set({ error: displayError(error, 'Không cập nhật được lượt thích.') });
    }
  },

  loadComments: async (postId) => {
    const token = session;
    try {
      const comments = await getPostComments.execute(postId);
      if (token !== session) return;
      set((state) => ({
        commentsByPost: { ...state.commentsByPost, [postId]: comments },
      }));
    } catch (_error) {
      if (token !== session) return;
      set({ error: 'Cần kết nối mạng để tải bình luận.' });
    }
  },

  addComment: async (postId, body) => {
    const token = session;
    const author = resolveCurrentAuthor();
    try {
      const comment = await addPostComment.execute(postId, {
        authorUid: author.uid,
        authorName: author.name,
        authorAvatar: author.avatar,
        body,
      });
      if (token !== session) return false;
      set((state) => ({
        error: null,
        commentsByPost: {
          ...state.commentsByPost,
          [postId]: [...(state.commentsByPost[postId] ?? []), comment],
        },
        posts: state.posts.map((post) =>
          post.id === postId ? { ...post, commentsCount: post.commentsCount + 1 } : post
        ),
      }));
      return true;
    } catch (error) {
      if (token !== session) return false;
      set({ error: displayError(error, 'Không gửi được bình luận.') });
      return false;
    }
  },

  syncPending: async (paused = false) => {
    const token = session;
    if (!get().isOnline || get().isSyncing) return;
    try {
      const result = await (paused ? syncEngine.retryPaused() : syncEngine.syncNow());
      return token === session ? result : undefined;
    } catch {
      if (token !== session) return;
      set({ error: 'Không thể đồng bộ. Vui lòng thử lại.' });
    }
  },

  refreshPendingCount: async () => {
    const token = session;
    try {
      const counts = await syncEngine.getCounts();
      if (token === session) set(counts);
    } catch {
      if (token !== session) return;
      set({ error: 'Không đọc được hàng đợi đồng bộ.' });
    }
  },

  clearError: () => set({ error: null }),
}));

// Sync Engine báo kết quả mỗi lượt đồng bộ (kể cả khi tự động chạy lúc có mạng trở lại)
syncEngine.subscribeStatus(() => useSocialStore.setState(syncEngine.getStatus()));

syncEngine.subscribe((result) => {
  const store = useSocialStore.getState();
  if (result.pushed > 0) void store.loadFeed({ silent: true });
  else void store.refreshPendingCount();
});

useAuthStore.subscribe((state, previous) => {
  if (state.user?.uid === previous.user?.uid) return;
  session++;
  useSocialStore.setState({ ...useSocialStore.getInitialState(), ...syncEngine.getStatus() });
  syncEngine.accountChanged();
  if (state.user) void useSocialStore.getState().refreshPendingCount();
});
