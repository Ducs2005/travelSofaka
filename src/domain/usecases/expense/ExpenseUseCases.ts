import { IExpenseRepository, OCRScanResult } from '@/domain/repositories/expense_repository';
import { ExpenseItem } from '@/domain/entities/expense';
import type { TripPlan } from '@/domain/entities/trip';

export class AddExpenseUseCase {
  constructor(private readonly expenseRepository: IExpenseRepository) {}

  async execute(expenseData: Omit<ExpenseItem, 'id' | 'createdAt' | 'isSynced'>, trip?: TripPlan): Promise<ExpenseItem> {
    if (!Number.isFinite(expenseData.amount) || expenseData.amount <= 0) {
      throw new Error('Số tiền chi tiêu phải lớn hơn 0.');
    }
    if (!expenseData.tripId || (trip && trip.id !== expenseData.tripId)) {
      throw new Error('Vui lòng chọn lại chuyến đi.');
    }
    if (!expenseData.date.trim()) {
      throw new Error('Vui lòng nhập ngày trên hóa đơn.');
    }
    return this.expenseRepository.addExpense(expenseData, trip);
  }
}

export class ScanReceiptOCRUseCase {
  constructor(private readonly expenseRepository: IExpenseRepository) {}

  async execute(imageUri: string): Promise<OCRScanResult> {
    if (!imageUri) {
      throw new Error('Hình ảnh hóa đơn không hợp lệ.');
    }
    return this.expenseRepository.scanReceiptOCR(imageUri);
  }
}
