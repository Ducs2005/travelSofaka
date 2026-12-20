import { ExpenseItem } from '@/domain/entities/expense';
import { IExpenseRepository, OCRScanResult } from '@/domain/repositories/expense_repository';
import { ParseReceiptTextUseCase } from '@/domain/usecases/ocr/ParseReceiptTextUseCase';
import { ExpenseLocalDataSource } from '../datasources/local/sqlite/ExpenseLocalDataSource';
import { SyncQueueLocalDataSource } from '../datasources/local/sqlite/SyncQueueLocalDataSource';
import { ExpenseRemoteDataSource } from '../datasources/remote/firestore/ExpenseRemoteDataSource';
import { writeTransaction } from '../datasources/local/sqlite/database';
import { syncEngine } from '../datasources/sync';
import { IOCRDataSource, MLKitOCRDataSource } from '../datasources/remote/ocr/MLKitOCRDataSource';

const remote = new ExpenseRemoteDataSource();

export class ExpenseRepositoryImpl implements IExpenseRepository {
  private readonly ocrDataSource: IOCRDataSource;
  private readonly parseReceiptUseCase: ParseReceiptTextUseCase;

  constructor(
    private readonly localDataSource: ExpenseLocalDataSource = new ExpenseLocalDataSource(),
    ocrDataSource: IOCRDataSource = new MLKitOCRDataSource(),
    parseReceiptUseCase: ParseReceiptTextUseCase = new ParseReceiptTextUseCase(),
    private readonly syncQueue: SyncQueueLocalDataSource = new SyncQueueLocalDataSource(),
  ) {
    this.ocrDataSource = ocrDataSource;
    this.parseReceiptUseCase = parseReceiptUseCase;
  }

  getLocalExpenses(tripId: string) {
    return this.localDataSource.getExpensesByTrip(tripId);
  }

  async getExpensesByTrip(tripId: string): Promise<ExpenseItem[]> {
    const remoteItems = await remote.getExpensesByTrip(tripId).catch(() => []);
    if (remoteItems.length) {
      await writeTransaction(async tx => {
        for (const item of remoteItems) {
          if (item.tripId !== tripId) continue;
          if (await tx.getFirstAsync('SELECT id FROM expenses WHERE id = ? AND is_synced = 0', [item.id])) continue;
          await this.localDataSource.saveExpense(item, tx);
        }
      });
    }
    return this.getLocalExpenses(tripId);
  }

  async addExpense(data: Omit<ExpenseItem, 'id' | 'createdAt' | 'isSynced'>): Promise<ExpenseItem> {
    const expense = {
      ...data, id: 'exp_' + Date.now() + '_' + Math.random().toString(36).slice(2),
      createdAt: Date.now(), isSynced: false,
    };
    await writeTransaction(async tx => {
      await this.localDataSource.saveExpense(expense, tx);
      await this.syncQueue.enqueue('expenses', 'INSERT', expense, tx);
    });
    void syncEngine.syncNow().catch(console.warn);
    return expense;
  }

  async scanReceiptOCR(imageUri: string, base64Data?: string): Promise<OCRScanResult> {
    const recognition = await this.ocrDataSource.recognizeText(imageUri, base64Data);
    const parsed = this.parseReceiptUseCase.execute(recognition.text);
    return {
      ...parsed,
      imageUri: recognition.imageUri ?? imageUri,
    };
  }
}
