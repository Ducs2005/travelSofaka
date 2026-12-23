import { Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getDatabase } from './database';
import type { ExpenseItem, ExpenseCategory } from '@/domain/entities/expense';
import type { TripPlan } from '@/domain/entities/trip';

interface ExpenseRow {
  id: string;
  trip_id: string;
  merchant_name: string;
  date: string;
  amount: number;
  category: ExpenseCategory;
  is_from_ocr: number;
  receipt_image_url: string | null;
  split_member_uids: string;
  is_synced: number;
  created_at: number;
}

// Older builds seeded these IDs when a trip had no saved expenses.
const realExpensesFilter = "id NOT IN ('exp_01', 'exp_02')";

export class ExpenseLocalDataSource {
  private pendingWrite = Promise.resolve();

  async getExpensesByTrip(tripId: string): Promise<ExpenseItem[]> {
    await this.pendingWrite;
    const db = await getDatabase();
    const rows = await db.getAllAsync<ExpenseRow>(
      `SELECT * FROM expenses WHERE trip_id = ? AND ${realExpensesFilter} ORDER BY created_at DESC`,
      [tripId]
    );

    return rows.map((r) => ({
      id: r.id,
      tripId: r.trip_id,
      merchantName: r.merchant_name,
      date: r.date,
      amount: r.amount,
      category: r.category,
      isFromOCR: Boolean(r.is_from_ocr),
      receiptImageUrl: r.receipt_image_url ?? undefined,
      splitMemberUids: JSON.parse(r.split_member_uids),
      isSynced: Boolean(r.is_synced),
      createdAt: r.created_at,
    }));
  }

  async cacheExpenses(tripId: string, expenses: ExpenseItem[], trip?: TripPlan): Promise<void> {
    if (expenses.length === 0) return;
    await this.writeExpenses(tripId, expenses, trip);
  }

  async saveExpense(expense: ExpenseItem, trip?: TripPlan): Promise<void> {
    await this.writeExpenses(expense.tripId, [expense], trip, expense);
  }

  private async writeExpenses(
    tripId: string,
    expenses: ExpenseItem[],
    trip?: TripPlan,
    queuedExpense?: ExpenseItem
  ): Promise<void> {
    const db = await getDatabase();

    const write = async (tx: SQLiteDatabase) => {
      if (trip?.id === tripId) {
        // The selected trip may exist only in the store. Keep existing trip and activity rows intact.
        await tx.runAsync(
          `INSERT INTO trips (id, creator_uid, title, destinations, start_date, end_date,
             budget_total, joined_member_uids, is_active, is_synced, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
          [
            trip.id, trip.creatorUid, trip.title, JSON.stringify(trip.destinations),
            trip.startDate, trip.endDate, trip.budgetTotal, JSON.stringify(trip.joinedMemberUids),
            trip.isActive ? 1 : 0, trip.isSynced ? 1 : 0, trip.createdAt,
          ]
        );
      }

      for (const expense of expenses) {
        await tx.runAsync(
          `INSERT OR REPLACE INTO expenses
           (id, trip_id, merchant_name, date, amount, category, is_from_ocr, receipt_image_url,
            split_member_uids, is_synced, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            expense.id, expense.tripId, expense.merchantName, expense.date, expense.amount,
            expense.category, expense.isFromOCR ? 1 : 0, expense.receiptImageUrl ?? null,
            JSON.stringify(expense.splitMemberUids), expense.isSynced ? 1 : 0, expense.createdAt,
          ]
        );
      }

      await tx.runAsync(
        `UPDATE trips SET spent_total = (
           SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE trip_id = ? AND ${realExpensesFilter}
         ) WHERE id = ?`,
        [tripId, tripId]
      );

      if (queuedExpense) {
        // Commit the pending upload and its expense together so a restart can retry the same ID.
        await tx.runAsync(
          `INSERT INTO sync_queue (id, table_name, action, payload_json, created_at)
           VALUES (?, 'expenses', 'INSERT', ?, ?)`,
          [`expenses_${queuedExpense.id}`, JSON.stringify(queuedExpense), queuedExpense.createdAt]
        );
      }
    };

    const pending = this.pendingWrite.then(() => Platform.OS === 'web'
      ? db.withTransactionAsync(() => write(db))
      : db.withExclusiveTransactionAsync(write));
    this.pendingWrite = pending.catch(() => undefined);
    await pending;
  }
}
