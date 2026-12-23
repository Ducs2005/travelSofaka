import { create } from 'zustand';
import { listPlaces, writePlace, type LibraryEntry } from '@/data/datasources/local/sqlite/PlaceLibrary';
import { useAuthStore } from './authStore';
import type { Place } from '../screens/explore/destinations';

type ProfileTab = 'posts' | 'saved' | 'history';
interface PlaceState {
  uid?: string;
  entries: LibraryEntry[];
  loading: boolean;
  pending: string[];
  error: string;
  query: string;
  tab: ProfileTab;
  setTab(tab: ProfileTab): void;
  setQuery(query: string): void;
  restore(): Promise<void>;
  toggle(place: Place): Promise<boolean>;
  review(place: Place, stars: number, note: string): Promise<boolean>;
}

let session = 0;
export const usePlaceStore = create<PlaceState>((set, get) => {
  async function change(place: Place, patch: Partial<Pick<LibraryEntry, 'savedAt' | 'stars' | 'note'>>) {
    const { uid, loading, error, pending, entries } = get();
    if (!uid || uid !== useAuthStore.getState().user?.uid || loading || error || pending.includes(place.id)) return false;
    const token = session;
    const previous = entries.find(entry => entry.id === place.id);
    const entry = {
      savedAt: 0, stars: 0, note: '', ...previous, ...patch,
      id: place.id, title: place.title, image: place.image,
    };
    set({ pending: [...pending, place.id] });
    try {
      await writePlace(uid, entry);
      if (session !== token) return false;
      const rest = get().entries.filter(e => e.id !== place.id);
      if (entry.savedAt || entry.stars || entry.note) rest.unshift(entry);
      set({ entries: rest.sort((a,b) => b.savedAt - a.savedAt) });
      return true;
    } finally {
      if (session === token) set({ pending: get().pending.filter(id => id !== place.id) });
    }
  }

  return {
    entries: [], loading: false, pending: [], error: '', query: '', tab: 'posts',
    setTab: tab => set({ tab }),
    setQuery: query => set({ query }),
    restore: async () => {
      const uid = useAuthStore.getState().user?.uid;
      const token = ++session;
      set({ uid, entries: [], pending: [], loading: !!uid, error: '', query: '', tab: 'posts' });
      if (!uid) return;
      try {
        const entries = await listPlaces(uid);
        if (token === session) set({ entries, loading: false });
      } catch {
        if (token === session) set({ loading: false, error: 'Không đọc được địa điểm đã lưu.' });
      }
    },
    toggle: place => change(place, {
      savedAt: get().entries.some(e => e.id === place.id && e.savedAt) ? 0 : Date.now(),
    }),
    review: async (place, stars, note) => {
      if (!Number.isInteger(stars) || stars < 0 || stars > 5 || note.trim().length > 500) return false;
      return change(place, { stars, note: note.trim() });
    },
  };
});

useAuthStore.subscribe((state, previous) => {
  if (state.user?.uid !== previous.user?.uid) void usePlaceStore.getState().restore();
});
if (useAuthStore.getState().user) void usePlaceStore.getState().restore();
