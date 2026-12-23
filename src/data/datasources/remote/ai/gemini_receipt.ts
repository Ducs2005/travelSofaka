import { ExpenseCategory } from '@/domain/entities/expense';
import { OCRLineItem, OCRScanResult } from '@/domain/repositories/expense_repository';

const GEMINI_RECEIPT_TIMEOUT_MS = 15_000;
const GEMINI_RECEIPT_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
] as const;

async function postGeminiReceipt(apiKey: string, body: unknown): Promise<Response | null> {
  const serialized = JSON.stringify(body);
  for (const model of GEMINI_RECEIPT_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GEMINI_RECEIPT_TIMEOUT_MS);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          signal: controller.signal,
          body: serialized,
        }
      );
      if (response.ok) return response;
      if (response.status === 503 || response.status === 404) continue;
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

const VALID_CATEGORIES = new Set<ExpenseCategory>([
  'FOOD',
  'HOMESTAY',
  'TRANSPORT',
  'ENTERTAINMENT',
  'OTHER',
]);

export function getGeminiApiKey(): string {
  return process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim() || '';
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey().length > 0;
}

/**
 * Chuẩn hóa chuỗi ngày từ Gemini về định dạng DD/MM/YYYY (hợp lệ theo lịch).
 */
export function normalizeReceiptDate(value: unknown): string {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  if (!text) return '';

  // DD/MM/YYYY hoặc DD-MM-YYYY hoặc DD.MM.YYYY
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(text);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = dmy[3].length === 2 ? Number(`20${dmy[3]}`) : Number(dmy[3]);
    if (isValidCalendarDate(day, month, year)) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return '';
  }

  // YYYY-MM-DD hoặc YYYY/MM/DD
  const ymd = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(text);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    if (isValidCalendarDate(day, month, year)) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return '';
  }

  // English month e.g. "Oct 24, 2026"
  const eng = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/i.exec(text);
  if (eng) {
    const monthIdx = 'jan feb mar apr may jun jul aug sep oct nov dec'
      .split(' ')
      .indexOf(eng[1].toLowerCase());
    const day = Number(eng[2]);
    const year = Number(eng[3]);
    if (monthIdx >= 0 && isValidCalendarDate(day, monthIdx + 1, year)) {
      return `${String(day).padStart(2, '0')}/${String(monthIdx + 1).padStart(2, '0')}/${year}`;
    }
  }

  return '';
}

function isValidCalendarDate(day: number, month: number, year: number): boolean {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

function normalizeAmount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.round(value);
  }
  if (typeof value === 'string') {
    const digits = value.replace(/[^\d]/g, '');
    const parsed = parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

function normalizeCategory(value: unknown): ExpenseCategory {
  if (typeof value === 'string') {
    const upper = value.trim().toUpperCase() as ExpenseCategory;
    if (VALID_CATEGORIES.has(upper)) return upper;
  }
  return 'OTHER';
}

function normalizeLineItems(value: unknown): OCRLineItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items: OCRLineItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const amount = normalizeAmount(item.amount);
    const quantity =
      typeof item.quantity === 'number' && Number.isFinite(item.quantity) && item.quantity > 0
        ? Math.round(item.quantity)
        : 1;
    if (name && amount > 0) {
      items.push({ name, quantity, amount });
    }
  }
  return items.length > 0 ? items : undefined;
}

function parseGeminiJsonPayload(text: string): Record<string, unknown> | null {
  try {
    const cleaned = text
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '');
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Phân tích toàn bộ văn bản hóa đơn (được ML Kit trích xuất) bằng Google Gemini API
 * để bóc tách chính xác: tên quán/nội dung, ngày, tổng giá tiền, danh mục và các món.
 */
export async function analyzeReceiptTextWithGemini(
  rawText: string
): Promise<OCRScanResult | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey || !rawText.trim()) return null;

  const prompt = `Bạn là hệ thống phân tích hóa đơn chi tiêu du lịch.
Dưới đây là toàn bộ văn bản thô được trích xuất từ ảnh hóa đơn bằng ML Kit (có thể chứa lỗi nhận diện ký tự OCR như chữ O thay cho số 0, dấu bị mất, hoặc xuống dòng lộn xộn).
Hãy phân tích và trả về DUY NHẤT một JSON object với cấu trúc sau:
{
  "merchantName": "Tên cửa hàng / quán ăn / dịch vụ hoặc nội dung chi tiêu ngắn gọn (chuỗi rỗng nếu không rõ)",
  "date": "Ngày giao dịch theo định dạng DD/MM/YYYY (chuỗi rỗng nếu không tìm thấy ngày)",
  "amount": 0,
  "category": "FOOD | HOMESTAY | TRANSPORT | ENTERTAINMENT | OTHER",
  "lineItems": [{ "name": "Tên món/dịch vụ", "quantity": 1, "amount": 50000 }],
  "confidence": 0.9
}
Quy tắc:
- "amount" là số nguyên tổng số tiền thanh toán cuối cùng (VND), không phải tiền thừa hay số lượng.
- "merchantName" ưu tiên tên quán/cửa hàng/dịch vụ rõ ràng, không dùng chữ chung chung như "Hóa đơn" hay địa chỉ đường.
- "date" bắt buộc định dạng DD/MM/YYYY hoặc "" nếu không có.
- "category" chọn 1 trong 5 giá trị: FOOD (ăn uống/cafe), HOMESTAY (khách sạn/lưu trú), TRANSPORT (thuê xe/di chuyển/xăng), ENTERTAINMENT (vé tham quan/tour/vui chơi), OTHER.

Văn bản hóa đơn:
"""
${rawText.trim()}
"""`;

  try {
    const response = await postGeminiReceipt(apiKey, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    });

    if (!response) return null;

    const payload = await response.json();
    const responseText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof responseText !== 'string') return null;

    const parsed = parseGeminiJsonPayload(responseText);
    if (!parsed) return null;

    const merchantName =
      typeof parsed.merchantName === 'string' ? parsed.merchantName.trim() : '';
    const date = normalizeReceiptDate(parsed.date);
    const amount = normalizeAmount(parsed.amount);
    const category = normalizeCategory(parsed.category);
    const lineItems = normalizeLineItems(parsed.lineItems);
    const rawConfidence = Number(parsed.confidence);
    const confidence =
      Number.isFinite(rawConfidence) && rawConfidence > 0
        ? Math.min(0.99, Math.max(0.1, Number(rawConfidence.toFixed(2))))
        : amount > 0 && merchantName
        ? 0.92
        : 0.65;

    return {
      merchantName,
      date,
      amount,
      category,
      confidence,
      rawText: rawText.trim(),
      lineItems,
    };
  } catch {
    return null;
  }
}

/**
 * Dự phòng khi thiết bị không có ML Kit native (ví dụ Expo Go) và người dùng đã đồng ý
 * gửi ảnh hóa đơn cho dịch vụ AI trực tuyến: Gemini đọc trực tiếp ảnh hóa đơn và trả về
 * cả văn bản thô lẫn ngày, nội dung, giá tiền.
 */
export async function extractAndAnalyzeReceiptImageWithGemini(
  base64Data: string,
  mimeType = 'image/jpeg'
): Promise<OCRScanResult | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey || !base64Data.trim()) return null;

  const cleanBase64 = base64Data.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  if (!cleanBase64) return null;

  const prompt = `Hãy đọc toàn bộ chữ trên ảnh hóa đơn này và phân tích thông tin chi tiêu.
Trả về DUY NHẤT một JSON object:
{
  "rawText": "Toàn bộ văn bản đọc được từ ảnh hóa đơn (giữ xuống dòng)",
  "merchantName": "Tên cửa hàng / quán ăn / nội dung chi tiêu ngắn gọn",
  "date": "DD/MM/YYYY hoặc chuỗi rỗng nếu không có ngày",
  "amount": 0,
  "category": "FOOD | HOMESTAY | TRANSPORT | ENTERTAINMENT | OTHER",
  "lineItems": [{ "name": "Tên món", "quantity": 1, "amount": 50000 }],
  "confidence": 0.9
}
Nếu ảnh không phải hóa đơn hoặc không có chữ đọc được, trả rawText = "" và amount = 0.`;

  try {
    const response = await postGeminiReceipt(apiKey, {
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    });

    if (!response) return null;

    const payload = await response.json();
    const responseText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof responseText !== 'string') return null;

    const parsed = parseGeminiJsonPayload(responseText);
    if (!parsed) return null;

    const rawText = typeof parsed.rawText === 'string' ? parsed.rawText.trim() : '';
    const merchantName =
      typeof parsed.merchantName === 'string' ? parsed.merchantName.trim() : '';
    const date = normalizeReceiptDate(parsed.date);
    const amount = normalizeAmount(parsed.amount);
    const category = normalizeCategory(parsed.category);
    const lineItems = normalizeLineItems(parsed.lineItems);
    const rawConfidence = Number(parsed.confidence);
    const confidence =
      Number.isFinite(rawConfidence) && rawConfidence > 0
        ? Math.min(0.99, Math.max(0.1, Number(rawConfidence.toFixed(2))))
        : amount > 0 && merchantName
        ? 0.9
        : 0.5;

    if (!rawText && !merchantName && amount <= 0) {
      return null;
    }

    return {
      merchantName,
      date,
      amount,
      category,
      confidence,
      rawText: rawText || [merchantName, date, amount > 0 ? `${amount} VND` : ''].filter(Boolean).join('\n'),
      lineItems,
      ocrSource: 'gemini',
    };
  } catch {
    return null;
  }
}
