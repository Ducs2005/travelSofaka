import type { TripPlan } from '@/domain/entities/trip';
import { create } from 'zustand';
import { ExpenseCategory, ExpenseItem } from '@/domain/entities/expense';
import { OCRScanOptions, OCRScanResult } from '@/domain/repositories/expense_repository';
import { ExpenseRepositoryImpl } from '@/data/repositories/ExpenseRepositoryImpl';
import {
  CalculateBudgetUseCase,
  BudgetStatus,
} from '@/domain/usecases/expense/CalculateBudgetUseCase';

const expenseRepository = new ExpenseRepositoryImpl();
const calculateBudgetUseCase = new CalculateBudgetUseCase();

export interface ExpenseState {
  tripId: string | null;
  scanTripId: string | null;
  openTrip: (trip: TripPlan | null) => Promise<void>;
  error: string | null;
  isSaving: boolean;
  expenses: ExpenseItem[];
  totalBudget: number;
  totalSpent: number;
  remainingBudget: number;
  budgetUsagePercentage: number;
  budgetStatus: BudgetStatus;
  budgetStatusColor: string;
  isLoading: boolean;
  isScanningOCR: boolean;
  latestOCRResult: OCRScanResult | null;
  activeFriends: string[];

  // Actions
  addExpense: (
    expense: Omit<ExpenseItem, 'id' | 'createdAt' | 'isSynced'> | ExpenseItem, editId?: string
  ) => Promise<ExpenseItem>;
  deleteExpense: (id: string) => Promise<void>;
  setBudget: (budget: number) => void;
  setExpenses: (expenses: ExpenseItem[]) => void;
  scanReceipt: (imageUri: string, base64Data?: string, options?: OCRScanOptions) => Promise<OCRScanResult>;
  startManualEntry: () => void;
  setLatestOCRResult: (result: OCRScanResult | null) => void;
  getCategoryTotal: (category: ExpenseCategory) => number;
  getSplitSummary: () => Record<string, number>;
}

function validDate(value: string) {
  const numeric = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(value);
  const english = /^([a-z]{3}) (\d{1,2}), (\d{4})$/i.exec(value);
  if (!numeric && !english) return false;
  const day = Number(numeric?.[1] ?? english?.[2]);
  const month = numeric ? Number(numeric[2]) - 1
    : 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(english![1].toLowerCase());
  const year = Number(numeric?.[3] ?? english?.[3]);
  const date = new Date(year, month, day);
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day;
}

let generation = 0;
let revision = 0;
const initialSummary = calculateBudgetUseCase.execute(0, []);

export const useExpenseStore = create<ExpenseState>((set, get) => ({
  expenses: [],
  tripId: null,
  scanTripId: null,
  error: null,
  totalBudget: 0,
  totalSpent: 0,
  remainingBudget: 0,
  budgetUsagePercentage: 0,
  budgetStatus: initialSummary.status,
  budgetStatusColor: initialSummary.statusColor,
  isLoading: false,
  isSaving: false,
  isScanningOCR: false,
  latestOCRResult: null,
  activeFriends: [],

  openTrip: async trip => {
    const token = ++generation;
    set({
      tripId: trip?.id ?? null, totalBudget: trip?.budgetTotal ?? 0,
      activeFriends: trip?.joinedMemberUids ?? [], latestOCRResult: null, scanTripId: null,
      isLoading: !!trip, isSaving: false, isScanningOCR: false, error: null,
    });
    get().setExpenses([]);
    if (!trip) return;
    try {
      const cached = await expenseRepository.getLocalExpenses(trip.id);
      if (token !== generation) return;
      get().setExpenses(cached);
      set({ isLoading: false });
      const snapshot = revision;
      const isCurrent = () => token === generation && revision === snapshot;
      const items = await expenseRepository.getExpensesByTrip(trip.id, isCurrent);
      if (!isCurrent()) return;
      const ids = new Set(items.map(item => item.id));
      get().setExpenses([...get().expenses.filter(item => !ids.has(item.id)), ...items]);
    } catch {
      if (token === generation) set({ error: 'Không tải được chi phí.', isLoading: false });
    }
  },

  addExpense: async (input, editId) => {
    const { tripId, isSaving, isLoading, scanTripId } = get();
    if (!tripId || input.tripId !== tripId || (input.isFromOCR && scanTripId !== tripId))
      throw Error('Chuyến đi đã thay đổi. Hãy chọn và quét lại.');
    if (isSaving || isLoading) throw Error('Đang xử lý chi phí.');
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || !validDate(input.date.trim()))
      throw Error('Kiểm tra số tiền và ngày hóa đơn.');
    const original = get().expenses.find(item => item.id === editId);
    if (editId && (!original || original.tripId !== tripId)) throw Error('Khoản chi đã thay đổi.');
    if (!input.merchantName.trim() || new Set(input.splitMemberUids).size !== input.splitMemberUids.length)
      throw Error('Kiểm tra tên và danh sách thành viên.');
    if (!input.splitMemberUids.length || input.splitMemberUids.some(uid => !get().activeFriends.includes(uid)))
      throw Error('Chọn thành viên thuộc chuyến đi.');
    const token = generation;
    revision++;
    set({ isSaving: true });
    try {
      const item = original
        ? await expenseRepository.updateExpense({
            ...original, merchantName: input.merchantName.trim(), amount: input.amount,
            category: input.category, date: input.date, splitMemberUids: input.splitMemberUids,
          })
        : await expenseRepository.addExpense(input);
      if (token === generation) {
        get().setExpenses([item, ...get().expenses.filter(e => e.id !== item.id)]);
        set({ latestOCRResult: null, scanTripId: null });
      }
      return item;
    } finally {
      if (token === generation) set({ isSaving: false });
    }
  },

  deleteExpense: async id => {
    const { tripId, expenses, isLoading, isSaving } = get();
    if (!tripId || isLoading || isSaving || !expenses.some(e => e.id === id && e.tripId === tripId))
      throw Error('Không thể xóa khoản chi này.');
    const token = generation;
    revision++;
    set({ isSaving: true });
    try {
      await expenseRepository.deleteExpense(id, tripId);
      if (token === generation) get().setExpenses(get().expenses.filter(e => e.id !== id));
    } finally {
      if (token === generation) set({ isSaving: false });
    }
  },

  setBudget: (newBudget: number) => {
    const summary = calculateBudgetUseCase.execute(newBudget, get().expenses);
    set({
      totalBudget: newBudget,
      remainingBudget: summary.remainingBudget,
      budgetUsagePercentage: summary.usagePercentage,
      budgetStatus: summary.status,
      budgetStatusColor: summary.statusColor,
    });
  },

  setExpenses: (newExpenses: ExpenseItem[]) => {
    const summary = calculateBudgetUseCase.execute(get().totalBudget, newExpenses);
    set({
      expenses: newExpenses,
      totalSpent: summary.totalSpent,
      remainingBudget: summary.remainingBudget,
      budgetUsagePercentage: summary.usagePercentage,
      budgetStatus: summary.status,
      budgetStatusColor: summary.statusColor,
    });
  },

  scanReceipt: async (imageUri: string, base64Data?: string, options?: OCRScanOptions) => {
    const token = generation;
    const tripId = get().tripId;
    if (!tripId || get().isScanningOCR) throw Error('Hãy chọn chuyến đi.');
    set({ isScanningOCR: true, scanTripId: tripId, latestOCRResult: null });
    try {
      const result = await expenseRepository.scanReceiptOCR(imageUri, base64Data, options);
      if (token !== generation) throw Error('Chuyến đi đã thay đổi.');
      set({
        latestOCRResult: result,
        isScanningOCR: false,
      });
      return result;
    } catch (error) {
      if (token === generation) set({ isScanningOCR: false });
      throw error;
    }
  },

  startManualEntry: () => set({ latestOCRResult: null, scanTripId: get().tripId }),

  setLatestOCRResult: (result: OCRScanResult | null) => {
    set({ latestOCRResult: result });
  },

  getCategoryTotal: (category: ExpenseCategory) => {
    return get()
      .expenses.filter((e) => e.category === category)
      .reduce((sum, item) => sum + item.amount, 0);
  },

  getSplitSummary: () => {
    const summary = calculateBudgetUseCase.execute(get().totalBudget, get().expenses);
    return summary.memberSplitSummary;
  },
}));
