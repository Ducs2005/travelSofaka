import { create } from 'zustand';
import { UserProfile } from '@/domain/entities/user';

interface AuthState {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isAuthReady: boolean;
  isLoading: boolean;
  error: string | null;

  // Actions
  setUser: (user: UserProfile | null) => void;
  setAuthReady: (isAuthReady: boolean) => void;
  initAuthSession: () => () => void;
  applyProfileEdit: (uid: string, changes: Pick<UserProfile, 'displayName' | 'bio' | 'location' | 'avatarUrl'>) => void;
  setLoading: (isLoading: boolean) => void;
  setError: (error: string | null) => void;
  logout: () => void;
}

let stopAuthSubscription: (() => void) | null = null;

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isAuthReady: false,
  isLoading: false,
  error: null,

  setUser: (user) => set({ user, isAuthenticated: !!user, isAuthReady: true }),
  setAuthReady: (isAuthReady) => set({ isAuthReady }),
  initAuthSession: () => {
    if (stopAuthSubscription) return stopAuthSubscription;
    // Lazy require tránh vòng lặp khởi tạo Firebase khi chạy unit test thuần Node
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { AuthRemoteDataSource } = require('@/data/datasources/remote/firestore/AuthRemoteDataSource') as
      typeof import('@/data/datasources/remote/firestore/AuthRemoteDataSource');
    const remote = new AuthRemoteDataSource();
    const unsubscribe = remote.onAuthChanged((user) => {
      set({ user, isAuthenticated: !!user, isAuthReady: true });
    });
    stopAuthSubscription = () => {
      unsubscribe();
      stopAuthSubscription = null;
    };
    return stopAuthSubscription;
  },
  applyProfileEdit: (uid, changes) => set((state) =>
    state.user?.uid === uid ? { user: { ...state.user, ...changes } } : state
  ),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),
  logout: () => set({ user: null, isAuthenticated: false, isAuthReady: true }),
}));
