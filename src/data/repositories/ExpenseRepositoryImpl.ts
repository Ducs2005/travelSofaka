import type { ExpenseItem } from '@/domain/entities/expense';
import type { TripPlan } from '@/domain/entities/trip';
import type { IExpenseRepository, OCRScanResult } from '@/domain/repositories/expense_repository';
import { ParseReceiptTextUseCase } from '@/domain/usecases/ocr/ParseReceiptTextUseCase';
import { ExpenseLocalDataSource } from '../datasources/local/sqlite/ExpenseLocalDataSource';
import { ExpenseRemoteDataSource } from '../datasources/remote/firestore/ExpenseRemoteDataSource';
import { MLKitOCRDataSource, type IOCRDataSource } from '../datasources/remote/ocr/MLKitOCRDataSource';

export class ExpenseRepositoryImpl implements IExpenseRepository {
  constructor(
    private readonly localDataSource = new ExpenseLocalDataSource(),
    private readonly ocrDataSource: IOCRDataSource = new MLKitOCRDataSource(),
    private readonly parseReceiptUseCase = new ParseReceiptTextUseCase(),
    private readonly remote = new ExpenseRemoteDataSource(),
  ) {}

  getCachedExpensesByTrip(tripId: string): Promise<ExpenseItem[]> {
    return this.localDataSource.getExpensesByTrip(tripId);
  }

  async getExpensesByTrip(tripId: string, trip?: TripPlan): Promise<ExpenseItem[]> {
    const remoteExpenses = await this.remote.getExpensesByTrip(tripId).catch(() => []);
    await this.localDataSource.cacheExpenses(tripId, remoteExpenses, trip);
    return this.getCachedExpensesByTrip(tripId);
  }

  async addExpense(
    expenseData: Omit<ExpenseItem, 'id' | 'createdAt' | 'isSynced'>,
    trip?: TripPlan
  ): Promise<ExpenseItem> {
    const expense: ExpenseItem = {
      ...expenseData,
      id: this.remote.createExpenseId(),
      createdAt: Date.now(),
      isSynced: false,
    };
    await this.localDataSource.saveExpense(expense, trip);
    return expense;
  }

  async scanReceiptOCR(imageUri: string, base64Data?: string): Promise<OCRScanResult> {
    const recognition = await this.ocrDataSource.recognizeText(imageUri, base64Data);
    const parsed = this.parseReceiptUseCase.execute(recognition.text);
    // The shared parser supplies today's date in this format when it finds no date.
    // Ask for confirmation whenever its output could be that fallback.
    const fallbackDate = this.parseReceiptUseCase.execute('').date;
    return {
      ...parsed,
      date: parsed.date === fallbackDate ? '' : parsed.date,
      imageUri: recognition.imageUri ?? imageUri,
    };
  }
}
