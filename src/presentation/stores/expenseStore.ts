import { create } from 'zustand';
import type { ExpenseCategory, ExpenseItem } from '@/domain/entities/expense';
import type { TripPlan } from '@/domain/entities/trip';
import type { OCRScanResult } from '@/domain/repositories/expense_repository';
import { ExpenseRepositoryImpl } from '@/data/repositories/ExpenseRepositoryImpl';
import { syncEngine } from '@/data/datasources/sync';
import { CalculateBudgetUseCase, type BudgetStatus } from '@/domain/usecases/expense/CalculateBudgetUseCase';
import { AddExpenseUseCase } from '@/domain/usecases/expense/ExpenseUseCases';
import { useTripStore } from './tripStore';

const expenseRepository = new ExpenseRepositoryImpl();
const addExpenseUseCase = new AddExpenseUseCase(expenseRepository);
const calculateBudgetUseCase = new CalculateBudgetUseCase();

type ExpenseInput = Omit<ExpenseItem, 'id' | 'createdAt' | 'isSynced'>;

export interface ReceiptScanSession {
  trip: TripPlan;
}

export interface ExpenseState {
  expenses: ExpenseItem[];
  totalBudget: number;
  totalSpent: number;
  remainingBudget: number;
  budgetUsagePercentage: number;
  budgetStatus: BudgetStatus;
  budgetStatusColor: string;
  isLoading: boolean;
  loadError: boolean;
  isScanningOCR: boolean;
  isSavingReceipt: boolean;
  receiptSession: ReceiptScanSession | null;
  latestOCRResult: OCRScanResult | null;

  loadTripExpenses: (tripId: string) => Promise<void>;
  addExpense: (expense: ExpenseInput | ExpenseItem) => Promise<ExpenseItem>;
  deleteExpense: (id: string) => void;
  setBudget: (budget: number) => void;
  setExpenses: (expenses: ExpenseItem[]) => void;
  startReceiptScan: (trip: TripPlan) => ReceiptScanSession;
  cancelReceiptScan: () => void;
  scanReceipt: (imageUri: string, base64Data?: string) => Promise<OCRScanResult>;
  setReceiptResult: (session: ReceiptScanSession, result: OCRScanResult) => boolean;
  saveReceipt: (session: ReceiptScanSession, expense: Omit<ExpenseInput, 'tripId'>) => Promise<ExpenseItem>;
  getCategoryTotal: (category: ExpenseCategory) => number;
  getSplitSummary: () => Record<string, number>;
}

function summarize(totalBudget: number, expenses: ExpenseItem[]) {
  const summary = calculateBudgetUseCase.execute(totalBudget, expenses);
  return {
    totalBudget,
    expenses,
    totalSpent: summary.totalSpent,
    remainingBudget: summary.remainingBudget,
    budgetUsagePercentage: summary.usagePercentage,
    budgetStatus: summary.status,
    budgetStatusColor: summary.statusColor,
  };
}

let loadVersion = 0;

export const useExpenseStore = create<ExpenseState>((set, get) => ({
  ...summarize(useTripStore.getState().activeTrip?.budgetTotal ?? 0, []),
  isLoading: false,
  loadError: false,
  isScanningOCR: false,
  isSavingReceipt: false,
  receiptSession: null,
  latestOCRResult: null,

  loadTripExpenses: async (tripId) => {
    const trip = useTripStore.getState().activeTrip;
    if (trip?.id !== tripId) return;

    const version = ++loadVersion;
    const isCurrent = () => version === loadVersion;
    const mergeLoadedExpenses = (loaded: ExpenseItem[]) => {
      // A save may finish while the cache or Firestore read is in flight.
      const byId = new Map(get().expenses.map((expense) => [expense.id, expense]));
      for (const expense of loaded) byId.set(expense.id, expense);
      const expenses = Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
      set(summarize(get().totalBudget, expenses));
    };

    set({ isLoading: true, loadError: false });
    try {
      const cached = await expenseRepository.getCachedExpensesByTrip(tripId);
      if (!isCurrent()) return;
      mergeLoadedExpenses(cached);
      set({ isLoading: false });

      const refreshed = await expenseRepository.getExpensesByTrip(tripId, trip);
      if (isCurrent()) mergeLoadedExpenses(refreshed);
    } catch {
      if (isCurrent()) set({ isLoading: false, loadError: true });
    }
  },

  addExpense: async (expenseInput) => {
    const trip = useTripStore.getState().activeTrip;
    const isExistingItem = 'id' in expenseInput;
    if (!isExistingItem && trip?.id !== expenseInput.tripId) {
      throw new Error('Vui lòng chọn lại chuyến đi.');
    }
    const created = isExistingItem ? expenseInput : await addExpenseUseCase.execute(expenseInput, trip ?? undefined);

    if (useTripStore.getState().activeTrip?.id === created.tripId) {
      get().setExpenses([created, ...get().expenses.filter((item) => item.id !== created.id)]);
    }
    if (!isExistingItem) void syncEngine.syncNow().catch(() => undefined);

    return created;
  },

  deleteExpense: (id) => get().setExpenses(get().expenses.filter((expense) => expense.id !== id)),

  setBudget: (budget) => set(summarize(budget, get().expenses)),

  setExpenses: (expenses) => set(summarize(get().totalBudget, expenses)),

  startReceiptScan: (trip) => {
    const session = { trip };
    set({ receiptSession: session, latestOCRResult: null });
    return session;
  },

  cancelReceiptScan: () => set({ receiptSession: null, latestOCRResult: null }),

  scanReceipt: async (imageUri, base64Data) => {
    if (get().isScanningOCR) throw new Error('Đang nhận diện hóa đơn.');
    set({ isScanningOCR: true });
    try {
      return await expenseRepository.scanReceiptOCR(imageUri, base64Data);
    } finally {
      set({ isScanningOCR: false });
    }
  },

  setReceiptResult: (session, result) => {
    if (session !== get().receiptSession || session.trip.id !== useTripStore.getState().activeTrip?.id) {
      return false;
    }
    set({ latestOCRResult: result });
    return true;
  },

  saveReceipt: async (session, expense) => {
    if (session !== get().receiptSession || !get().latestOCRResult ||
        session.trip.id !== useTripStore.getState().activeTrip?.id) {
      throw new Error('Vui lòng chọn lại chuyến đi và quét lại hóa đơn.');
    }
    if (get().isSavingReceipt) throw new Error('Đang lưu hóa đơn.');
    set({ isSavingReceipt: true });
    try {
      const saved = await get().addExpense({ ...expense, tripId: session.trip.id });
      if (session === get().receiptSession) get().cancelReceiptScan();
      return saved;
    } finally {
      set({ isSavingReceipt: false });
    }
  },

  getCategoryTotal: (category) => get()
    .expenses.filter((expense) => expense.category === category)
    .reduce((sum, expense) => sum + expense.amount, 0),

  getSplitSummary: () => calculateBudgetUseCase.execute(get().totalBudget, get().expenses).memberSplitSummary,
}));

useTripStore.subscribe(({ activeTrip }, { activeTrip: previousTrip }) => {
  if (activeTrip?.id !== previousTrip?.id) {
    loadVersion++;
    useExpenseStore.setState({
      ...summarize(activeTrip?.budgetTotal ?? 0, []),
      isLoading: false,
      loadError: false,
      receiptSession: null,
      latestOCRResult: null,
    });
  } else if (activeTrip?.budgetTotal !== previousTrip?.budgetTotal) {
    useExpenseStore.getState().setBudget(activeTrip?.budgetTotal ?? 0);
  }
});
