import { ExpenseCategory, ExpenseItem } from '../entities/expense';

export interface OCRLineItem {
  name: string;
  amount: number;
  quantity?: number;
}

export interface OCRScanOptions {
  /** Chỉ gửi ảnh hóa đơn ra dịch vụ Cloud OCR khi người dùng đã xác nhận quyền riêng tư */
  allowCloudOCR?: boolean;
}

export type OCRSource =
  | 'mlkit'
  | 'mlkit+gemini'
  | 'gemini'
  | 'cloud'
  | 'tesseract'
  | 'sample'
  | 'none';

export interface OCRScanResult {
  merchantName: string;
  date: string;
  amount: number;
  confidence: number;
  category?: ExpenseCategory;
  rawText?: string;
  imageUri?: string;
  lineItems?: OCRLineItem[];
  ocrSource?: OCRSource;
}

export interface IExpenseRepository {
  getExpensesByTrip(tripId: string): Promise<ExpenseItem[]>;
  addExpense(expense: Omit<ExpenseItem, 'id' | 'createdAt' | 'isSynced'>): Promise<ExpenseItem>;
  updateExpense(item: ExpenseItem): Promise<ExpenseItem>;
  deleteExpense(id: string, tripId: string): Promise<void>;
  scanReceiptOCR(imageUri: string, base64Data?: string, options?: OCRScanOptions): Promise<OCRScanResult>;
}

