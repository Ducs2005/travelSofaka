import { create } from 'zustand';
import { UserProfile } from '@/domain/entities/user';

interface AuthState {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  // Actions
  setUser: (user: UserProfile | null) => void;
  applyProfileEdit: (uid: string, changes: Pick<UserProfile, 'displayName' | 'bio' | 'location' | 'avatarUrl'>) => void;
  setLoading: (isLoading: boolean) => void;
  setError: (error: string | null) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  setUser: (user) => set({ user, isAuthenticated: !!user }),
  applyProfileEdit: (uid, changes) => set((state) =>
    state.user?.uid === uid ? { user: { ...state.user, ...changes } } : state
  ),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),
  logout: () => set({ user: null, isAuthenticated: false }),
}));
