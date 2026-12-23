import { create } from 'zustand';
import { TripPlan } from '@/domain/entities/trip';
import { Activity } from '@/domain/entities/activity';
import { TripRepositoryImpl } from '@/data/repositories/TripRepositoryImpl';
import { GenerateAIItineraryUseCase } from '@/domain/usecases/trip/TripUseCases';
import { tripDate } from '@/domain/usecases/trip/tripDates';
import { useAuthStore } from '@/presentation/stores/authStore';

import { useExpenseStore } from './expenseStore';

const tripRepository = new TripRepositoryImpl();
const generateAIItinerary = new GenerateAIItineraryUseCase(tripRepository);

type Draft = Pick<TripPlan, 'title' | 'destinations' | 'startDate' | 'endDate' | 'budgetTotal'>;

export interface SavePlanOptions {
  days?: number;
  preferences?: string;
  useAI?: boolean;
  draftActivities?: Activity[];
}

function buildMemberLabels(trip: TripPlan | null): Record<string, string> {
  if (!trip) return {};
  const user = useAuthStore.getState().user;
  const labels: Record<string, string> = { ...(trip.memberAliases ?? {}) };
  if (user?.uid && trip.joinedMemberUids.includes(user.uid) && !labels[user.uid]) {
    labels[user.uid] = user.displayName || user.email || 'Bạn';
  }
  return labels;
}

function slugifyCompanion(name: string): string {
  const ascii = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return ascii || 'ban';
}

function computeTripDays(startDate: string, endDate: string): number | null {
  const start = tripDate(startDate);
  const end = tripDate(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return null;
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
}

interface TripState {
  activeTrip: TripPlan | null;
  trips: TripPlan[];
  memberLabels: Record<string, string>;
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
  addMember: (emailOrName: string) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
  savePlan: (
    draft: Draft,
    editId?: string,
    aiOrOptions?: { days: number; preferences: string } | SavePlanOptions
  ) => Promise<void>;
}

let session = 0;
const currentUid = () => useAuthStore.getState().user?.uid;

export const useTripStore = create<TripState>((set, get) => {
  function activate(activeTrip: TripPlan | null, trips: TripPlan[]) {
    const selectedDayIndex = activeTrip?.id === get().activeTrip?.id ? get().selectedDayIndex : 1;
    const list = trips.map(t => ({ ...t, isActive: t.id === activeTrip?.id }));
    const resolvedActive = list.find(t => t.isActive) ?? null;
    set({
      activeTrip: resolvedActive,
      trips: list,
      memberLabels: buildMemberLabels(resolvedActive),
      selectedDayIndex,
    });
    void useExpenseStore.getState().openTrip(resolvedActive);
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
    activeTrip: null, trips: [], memberLabels: {}, selectedDayIndex: 1, isLoading: false, error: null,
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
        const activeId = get().activeTrip?.id;
        const merged = trips;
        const nextActive = merged.find(t => t.id === activeId) ?? merged[0] ?? null;
        if (!get().isLoading || !activeId) activate(nextActive, merged);
        else set({ trips: merged, memberLabels: buildMemberLabels(nextActive) });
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
    addMember: (emailOrName: string) => write(async () => {
      const trip = get().activeTrip;
      if (!trip) throw Error('Hãy chọn chuyến đi.');
      const trimmed = emailOrName.trim();
      if (!trimmed) throw Error('Vui lòng nhập email hoặc tên thành viên.');

      const aliases = { ...(trip.memberAliases ?? {}) };
      let memberId: string;
      let displayName: string;

      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        const found = await tripRepository.findUserByEmail(trimmed.toLowerCase());
        if (!found) throw Error('Không tìm thấy tài khoản TravelSofaka với email này.');
        memberId = found.uid;
        displayName = found.displayName;
      } else {
        const base = `guest_${slugifyCompanion(trimmed)}`;
        const existingNames = trip.joinedMemberUids.map(id => (aliases[id] ?? id).toLowerCase());
        if (existingNames.includes(trimmed.toLowerCase())) {
          throw Error('Thành viên này đã có trong chuyến đi.');
        }
        memberId = trip.joinedMemberUids.includes(base) ? `${base}_${Date.now().toString(36).slice(-4)}` : base;
        displayName = trimmed;
      }

      if (trip.joinedMemberUids.includes(memberId)) {
        throw Error('Thành viên này đã có trong chuyến đi.');
      }
      aliases[memberId] = displayName;
      return tripRepository.saveTrip({
        ...trip,
        joinedMemberUids: [...trip.joinedMemberUids, memberId],
        memberAliases: aliases,
      });
    }),
    removeMember: (memberId: string) => write(async () => {
      const trip = get().activeTrip;
      if (!trip) throw Error('Hãy chọn chuyến đi.');
      if (memberId === trip.creatorUid) throw Error('Không thể xóa chủ chuyến đi.');
      if (!trip.joinedMemberUids.includes(memberId)) throw Error('Thành viên không thuộc chuyến đi này.');
      // Giữ nguyên memberAliases để các khoản chi cũ vẫn hiển thị tên thật trong lịch sử chia tiền.
      return tripRepository.saveTrip({
        ...trip,
        joinedMemberUids: trip.joinedMemberUids.filter(id => id !== memberId),
      });
    }),
    savePlan: (draft, editId, aiOrOptions) => write(async () => {
      const uid = currentUid();
      const token = session;
      const existing = editId ? get().activeTrip : null;
      if (!uid || (editId && existing?.id !== editId)) throw Error('Hãy chọn lại chuyến đi.');
      if (!Number.isSafeInteger(draft.budgetTotal) || draft.budgetTotal < 0 || !draft.destinations.length)
        throw Error('Kiểm tra điểm đến và ngân sách.');

      const opts: SavePlanOptions | undefined = aiOrOptions
        ? ('useAI' in aiOrOptions || 'draftActivities' in aiOrOptions
            ? aiOrOptions
            : { days: aiOrOptions.days, preferences: aiOrOptions.preferences, useAI: true })
        : undefined;

      const shouldUseAI = Boolean(opts?.useAI && opts.days);
      let activities: Activity[];
      if (shouldUseAI && opts?.days) {
        activities = await generateAIItinerary.execute(
          draft.destinations.join(', '),
          opts.days,
          draft.budgetTotal,
          opts.preferences ?? ''
        );
      } else if (opts?.draftActivities) {
        activities = opts.draftActivities;
      } else {
        activities = existing?.activities ?? [];
      }

      const maxDays = computeTripDays(draft.startDate, draft.endDate);
      if (maxDays && !shouldUseAI) {
        activities = activities.filter(a => a.dayIndex <= maxDays);
      }

      if (session !== token) throw Error('Tài khoản đã thay đổi.');
      if (existing) {
        return tripRepository.saveTrip({
          ...existing,
          ...draft,
          activities: activities.map(a => ({ ...a, tripId: existing.id })),
        });
      }
      const user = useAuthStore.getState().user;
      const creatorName = user?.displayName?.trim() || user?.email || 'Bạn';
      return tripRepository.createTrip({
        ...draft,
        creatorUid: uid,
        joinedMemberUids: [uid],
        memberAliases: { [uid]: creatorName },
        activities,
        spentTotal: 0,
        isActive: true,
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
