import {
  collection,
  getDocs,
  setDoc,
  doc,
  query,
  where,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/core/firebase/firebaseConfig';
import { ExpenseItem } from '@/domain/entities/expense';

function timestampToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

export class ExpenseRemoteDataSource {
  private col = collection(db, 'expenses');

  async getExpensesByTrip(tripId: string): Promise<ExpenseItem[]> {
    const q = query(this.col, where('tripId', '==', tripId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...data,
        id: d.id,
        createdAt: timestampToMs(data.createdAt),
        isSynced: true,
      } as ExpenseItem;
    }).sort((a, b) => b.createdAt - a.createdAt);
  }

  createExpenseId(): string {
    return doc(this.col).id;
  }

  /** Ghi đè/tạo mới theo id cục bộ — Sync Engine dùng khi đẩy khoản chi tạo lúc ngoại tuyến */
  async upsertExpense(expense: ExpenseItem): Promise<void> {
    const { id, receiptImageUrl, ...rest } = expense;
    await setDoc(
      doc(this.col, id),
      { ...rest, ...(receiptImageUrl ? { receiptImageUrl } : {}), isSynced: true },
      { merge: true }
    );
  }
}

