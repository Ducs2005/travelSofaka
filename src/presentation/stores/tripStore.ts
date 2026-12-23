import { create } from 'zustand';
import { TripPlan } from '@/domain/entities/trip';
import { Activity } from '@/domain/entities/activity';
import { TripRepositoryImpl } from '@/data/repositories/TripRepositoryImpl';
import { GenerateAIItineraryUseCase } from '@/domain/usecases/trip/TripUseCases';
import { useAuthStore } from '@/presentation/stores/authStore';

import { useExpenseStore } from './expenseStore';

const tripRepository = new TripRepositoryImpl();
const generateAIItinerary = new GenerateAIItineraryUseCase(tripRepository);

type Draft = Pick<TripPlan, 'title' | 'destinations' | 'startDate' | 'endDate' | 'budgetTotal'>;
interface TripState {
  activeTrip: TripPlan | null;
  trips: TripPlan[];
  selectedDayIndex: number;
  isLoading: boolean;
  error: string | null;
  restore: () => Promise<void>;
  deleteTrip: (id: string) => Promise<void>;
  selectTrip: (id: string) => Promise<void>;
  setSelectedDayIndex: (index: number) => void;
  addActivity: (activity: Activity) => Promise<void>;
  updateActivity: (activity: Activity) => Promise<void>;
  removeActivity: (activityId: string) => Promise<void>;
  savePlan: (draft: Draft, editId?: string, ai?: { days: number; preferences: string }) => Promise<void>;
}

let session = 0;
const currentUid = () => useAuthStore.getState().user?.uid;

export const useTripStore = create<TripState>((set, get) => {
  function activate(activeTrip: TripPlan | null, trips: TripPlan[]) {
    const selectedDayIndex = activeTrip?.id === get().activeTrip?.id ? get().selectedDayIndex : 1;
    const list = trips.map(t => ({ ...t, isActive: t.id === activeTrip?.id }));
    set({ activeTrip: list.find(t => t.isActive) ?? null, trips: list, selectedDayIndex });
    void useExpenseStore.getState().openTrip(activeTrip);
  }

  async function write(operation: () => Promise<TripPlan>) {
    if (get().isLoading) throw Error('Đang xử lý chuyến đi.');
    const token = session;
    set({ isLoading: true, error: null });
    try {
      const trip = await operation();
      if (token !== session) throw Error('Tài khoản đã thay đổi.');
      activate(trip, [trip, ...get().trips.filter(item => item.id !== trip.id)]);
    } finally {
      if (token === session) set({ isLoading: false });
    }
  }

  function changeActivities(change: (items: Activity[]) => Activity[]) {
    return write(async () => {
      const trip = get().activeTrip;
      if (!trip) throw Error('Hãy chọn chuyến đi.');
      return tripRepository.saveTrip({ ...trip, activities: change(trip.activities) });
    });
  }

  return {
    activeTrip: null, trips: [], selectedDayIndex: 1, isLoading: false, error: null,
    restore: async () => {
      const token = ++session;
      const uid = currentUid();
      activate(null, []);
      set({ isLoading: !!uid, error: null });
      if (!uid) return;
      try {
        const cached = await tripRepository.getLocalTrips(uid);
        if (token !== session) return;
        activate(cached[0] ?? null, cached);
        if (cached.length) set({ isLoading: false });
        const trips = await tripRepository.getTrips(uid);
        if (token !== session) return;
        if (!cached.length) set({ isLoading: false });
        const known = new Set(get().trips.map(t => t.id));
        const merged = [...get().trips, ...trips.filter(t => !known.has(t.id))];
        if (!get().activeTrip && !get().isLoading) activate(merged[0] ?? null, merged);
        else set({ trips: merged });
      } catch {
        if (token === session) set({ isLoading: false, error: 'Không tải được chuyến đi.' });
      }
    },
    deleteTrip: async id => {
      const { activeTrip, trips, isLoading } = get();
      if (!activeTrip || activeTrip.id !== id || activeTrip.creatorUid !== currentUid())
        throw Error('Chỉ chủ chuyến mới được xóa chuyến đang mở.');
      if (isLoading || useExpenseStore.getState().isSaving) throw Error('Đang lưu dữ liệu.');
      const token = ++session;
      const remaining = trips.filter(t => t.id !== id);
      set({ isLoading: true, error: null });
      try {
        await tripRepository.deleteTrip(id, remaining[0]?.id);
        if (token === session) activate(remaining[0] ?? null, remaining);
      } finally {
        if (token === session) set({ isLoading: false });
      }
    },
    selectTrip: async id => {
      const uid = currentUid();
      const trip = get().trips.find(t => t.id === id);
      if (!uid || !trip || get().isLoading) return;
      const token = session;
      set({ isLoading: true, error: null });
      try {
        await tripRepository.selectTrip(uid, id);
        if (token === session) activate(trip, get().trips);
      } catch {
        if (token === session) set({ error: 'Không mở được chuyến đi.' });
      } finally {
        if (token === session) set({ isLoading: false });
      }
    },
    setSelectedDayIndex: selectedDayIndex => set({ selectedDayIndex }),
    addActivity: activity => changeActivities(items => [...items, activity]),
    updateActivity: activity => changeActivities(items => items.map(a => a.id === activity.id ? activity : a)),
    removeActivity: id => changeActivities(items => items.filter(a => a.id !== id)),
    savePlan: (draft, editId, ai) => write(async () => {
      const uid = currentUid();
      const token = session;
      const existing = editId ? get().activeTrip : null;
      if (!uid || (editId && existing?.id !== editId)) throw Error('Hãy chọn lại chuyến đi.');
      if (!Number.isSafeInteger(draft.budgetTotal) || draft.budgetTotal < 0 || !draft.destinations.length)
        throw Error('Kiểm tra điểm đến và ngân sách.');
      const activities = ai
        ? await generateAIItinerary.execute(draft.destinations[0], ai.days, draft.budgetTotal, ai.preferences)
        : existing?.activities ?? [];
      if (session !== token) throw Error('Tài khoản đã thay đổi.');
      if (existing) return tripRepository.saveTrip({
        ...existing, ...draft, activities: activities.map(a => ({ ...a, tripId: existing.id })),
      });
      return tripRepository.createTrip({
        ...draft, creatorUid: uid, joinedMemberUids: [uid], activities, spentTotal: 0, isActive: true,
      });
    }),
  };
});

useAuthStore.subscribe((state, previous) => {
  if (state.user?.uid !== previous.user?.uid) void useTripStore.getState().restore();
});

useExpenseStore.subscribe(({ tripId, totalSpent, isLoading }) => {
  const { activeTrip, trips } = useTripStore.getState();
  if (isLoading || !activeTrip || tripId !== activeTrip.id || activeTrip.spentTotal === totalSpent) return;
  const updated = { ...activeTrip, spentTotal: totalSpent };
  useTripStore.setState({ activeTrip: updated, trips: trips.map(t => t.id === tripId ? updated : t) });
});
