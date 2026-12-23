import { ExpenseItem } from '@/domain/entities/expense';
import { IExpenseRepository, OCRScanOptions, OCRScanResult } from '@/domain/repositories/expense_repository';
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

  async getExpensesByTrip(tripId: string, isCurrent = () => true): Promise<ExpenseItem[]> {
    let remoteItems: ExpenseItem[];
    try {
      remoteItems = await remote.getExpensesByTrip(tripId);
    } catch {
      return this.getLocalExpenses(tripId);
    }

    const remoteIds = new Set(remoteItems.filter(item => item.tripId === tripId).map(item => item.id));
    await writeTransaction(async tx => {
      if (!isCurrent() || !await tx.getFirstAsync('SELECT id FROM trips WHERE id = ?', [tripId])) return;
      for (const item of remoteItems) {
        if (await tx.getFirstAsync("SELECT id FROM deleted_items WHERE kind='expenses' AND id = ?", [item.id])) continue;
        if (item.tripId !== tripId) continue;
        if (await tx.getFirstAsync('SELECT id FROM expenses WHERE id = ? AND is_synced = 0', [item.id])) continue;
        await this.localDataSource.saveExpense(item, tx);
      }

      // Dọn các khoản chi đã đồng bộ (is_synced = 1) nhưng không còn trên Firestore (đã bị xóa từ thiết bị khác).
      const localSynced = await tx.getAllAsync<{ id: string }>(
        'SELECT id FROM expenses WHERE trip_id = ? AND is_synced = 1',
        [tripId]
      );
      let removedAny = false;
      for (const row of localSynced) {
        if (!remoteIds.has(row.id)) {
          await tx.runAsync('DELETE FROM expenses WHERE id = ? AND trip_id = ?', [row.id, tripId]);
          removedAny = true;
        }
      }
      if (removedAny) {
        await tx.runAsync(
          'UPDATE trips SET spent_total = (SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE trip_id = ?) WHERE id = ?',
          [tripId, tripId]
        );
      }
    });
    return this.getLocalExpenses(tripId);
  }

  async addExpense(data: Omit<ExpenseItem, 'id' | 'createdAt' | 'isSynced'>): Promise<ExpenseItem> {
    const uid = this.syncQueue.currentUid();
    if (!uid) throw Error('Hãy đăng nhập lại.');
    const expense = {
      ...data, id: 'exp_' + Date.now() + '_' + Math.random().toString(36).slice(2),
      createdAt: Date.now(), isSynced: false,
    };
    await writeTransaction(async tx => {
      await this.localDataSource.saveExpense(expense, tx);
      await this.syncQueue.enqueue('expenses', 'INSERT', expense, tx, uid);
    });
    void syncEngine.syncNow(true).catch(console.warn);
    return expense;
  }

  async updateExpense(input: ExpenseItem): Promise<ExpenseItem> {
    const uid = this.syncQueue.currentUid();
    if (!uid) throw Error('Hãy đăng nhập lại.');
    const item = { ...input, isSynced: false };
    await writeTransaction(async tx => {
      const stored = await tx.getFirstAsync('SELECT id FROM expenses WHERE id=? AND trip_id=?', [item.id, item.tripId]);
      if (!stored) throw Error('Khoản chi không còn trong chuyến này.');
      await this.localDataSource.saveExpense(item, tx);
      await this.syncQueue.enqueue('expenses', 'UPDATE', item, tx, uid);
    });
    void syncEngine.syncNow(true).catch(console.warn);
    return item;
  }

  async deleteExpense(id: string, tripId: string) {
    const uid = this.syncQueue.currentUid();
    if (!uid) throw Error('Hãy đăng nhập lại.');
    await writeTransaction(async tx => {
      const removed = await tx.runAsync('DELETE FROM expenses WHERE id=? AND trip_id=?', [id, tripId]);
      if (!removed.changes) throw Error('Khoản chi không còn trong chuyến này.');
      await tx.runAsync("INSERT INTO deleted_items VALUES ('expenses', ?)", [id]);
      await tx.runAsync(
        'UPDATE trips SET spent_total=(SELECT COALESCE(SUM(amount),0) FROM expenses WHERE trip_id=?) WHERE id=?',
        [tripId, tripId]
      );
      await this.syncQueue.enqueue('expenses', 'DELETE', { id, tripId }, tx, uid);
    });
    void syncEngine.syncNow(true).catch(console.warn);
  }

  async scanReceiptOCR(imageUri: string, base64Data?: string, options?: OCRScanOptions): Promise<OCRScanResult> {
    const recognition = await this.ocrDataSource.recognizeText(imageUri, base64Data, options);
    const parsed = this.parseReceiptUseCase.execute(recognition.text);
    return {
      ...parsed,
      imageUri: recognition.imageUri ?? imageUri,
      ocrSource: recognition.ocrSource,
    };
  }
}
