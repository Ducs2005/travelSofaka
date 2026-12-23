import { IExpenseRepository, OCRScanOptions, OCRScanResult } from '@/domain/repositories/expense_repository';
import { ExpenseItem } from '@/domain/entities/expense';

export class AddExpenseUseCase {
  constructor(private readonly expenseRepository: IExpenseRepository) {}

  async execute(expenseData: Omit<ExpenseItem, 'id' | 'createdAt' | 'isSynced'>): Promise<ExpenseItem> {
    if (expenseData.amount <= 0) {
      throw new Error('Số tiền chi tiêu phải lớn hơn 0.');
    }
    return this.expenseRepository.addExpense(expenseData);
  }
}

export class ScanReceiptOCRUseCase {
  constructor(private readonly expenseRepository: IExpenseRepository) {}

  async execute(imageUri: string, base64Data?: string, options?: OCRScanOptions): Promise<OCRScanResult> {
    if (!imageUri) {
      throw new Error('Hình ảnh hóa đơn không hợp lệ.');
    }
    return this.expenseRepository.scanReceiptOCR(imageUri, base64Data, options);
  }
}
