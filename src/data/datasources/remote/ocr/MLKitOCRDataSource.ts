import type {
  OCRScanOptions,
  OCRScanResult,
  OCRSource,
} from '@/domain/repositories/expense_repository';
import {
  extractAndAnalyzeReceiptImageWithGemini,
  isGeminiConfigured,
} from '../ai/gemini_receipt';

export interface MLKitTextBlock {
  text: string;
  lines: Array<{ text: string }>;
}

export interface MLKitRecognitionResult {
  text: string;
  blocks: MLKitTextBlock[];
  imageUri?: string;
  ocrSource?: OCRSource;
  /** Kết quả đã được Gemini phân tích sẵn khi dùng tầng dự phòng Gemini Vision */
  preParsed?: OCRScanResult;
}

export interface IOCRDataSource {
  recognizeText(
    imageUri: string,
    base64Data?: string,
    options?: OCRScanOptions
  ): Promise<MLKitRecognitionResult>;
}

function normalizeLocalImageUri(imageUri: string): string {
  if (!imageUri) return imageUri;
  if (imageUri.startsWith('/')) {
    return `file://${imageUri}`;
  }
  return imageUri;
}

function extractFullTextFromMLKitResult(nativeResult: {
  text?: string;
  blocks?: Array<{ text?: string; lines?: Array<{ text?: string }> }>;
}): { text: string; blocks: MLKitTextBlock[] } {
  const normalizedBlocks: MLKitTextBlock[] = Array.isArray(nativeResult?.blocks)
    ? nativeResult.blocks
        .map((block) => {
          const lines = Array.isArray(block?.lines)
            ? block.lines
                .map((line) => ({ text: String(line?.text ?? '').trim() }))
                .filter((line) => line.text.length > 0)
            : [];
          const blockText =
            String(block?.text ?? '').trim() || lines.map((line) => line.text).join('\n');
          return {
            text: blockText,
            lines: lines.length > 0 ? lines : blockText ? [{ text: blockText }] : [],
          };
        })
        .filter((block) => block.text.length > 0)
    : [];

  const fromBlocks = normalizedBlocks
    .flatMap((block) =>
      block.lines.length > 0 ? block.lines.map((line) => line.text) : [block.text]
    )
    .join('\n')
    .trim();

  const rawText = String(nativeResult?.text ?? '').trim();
  // Ưu tiên văn bản ghép từng dòng từ blocks nếu giữ được cấu trúc dòng tốt hơn
  const text = fromBlocks.length >= rawText.length && fromBlocks.length > 0 ? fromBlocks : rawText;

  return {
    text,
    blocks:
      normalizedBlocks.length > 0
        ? normalizedBlocks
        : text
        ? [{ text, lines: text.split('\n').map((line) => ({ text: line })) }]
        : [],
  };
}

/**
 * Pipeline OCR đa tầng chuẩn BE-04:
 * - Tier 1 (Mặc định trên thiết bị): Google ML Kit Text Recognition trích xuất toàn bộ text từ ảnh.
 * - Tier 2 (Web/Node): Tesseract.js nội bộ.
 * - Tier 3 (Dự phòng có kiểm soát quyền riêng tư khi thiết bị thiếu ML Kit native, ví dụ Expo Go):
 *   Google Gemini Vision (ưu tiên nếu có EXPO_PUBLIC_GEMINI_API_KEY) hoặc OCR.space Engine 2.
 */
export class MLKitOCRDataSource implements IOCRDataSource {
  public static readonly SAMPLE_RECEIPTS: Record<string, string> = {
    cong_ca_phe: `CỘNG CÀ PHÊ
98 Bạch Đằng, Đà Nẵng
Date: 24/10/2026
3x Cốt Dừa Cà Phê 165,000
1x Hướng Dương 20,000
TOTAL: 185,000 VND
Cảm ơn quý khách!`,

    an_bang_homestay: `AN BANG HOMESTAY
Biển An Bàng, Cẩm An, Hội An
Phiếu thu tiền phòng
Ngày: 24/10/2026
2 Đêm phòng Deluxe: 1.800.000 đ
TỔNG CỘNG: 1,800,000 VND`,

    motorbike_rental: `DỊCH VỤ THUÊ XE MÁY ĐÀ NẴNG
Đ/c: 12 Nguyễn Văn Thoại, Sơn Trà
Date: Oct 24, 2026
Thuê 2 xe Honda AirBlade 650,000
THANH TOÁN: 650,000 VND`,

    banh_mi_phuong: `BANH MI PHUONG HOI AN
02b Phan Chu Trinh, Hoi An
Date: 25/10/2026
4x Bánh mì thập cẩm 140,000
4x Trà tắc nha đam 60,000
TOTAL AMOUNT: 200,000 VND`,

    hai_san_nam_danh: `HẢI SẢN NĂM ĐẢNH
K139/H59/38 Trần Quang Khải, Thọ Quang, Đà Nẵng
HÓA ĐƠN TÍNH TIỀN
Ngày: 26/10/2026
1 Ghẹ hấp bia 350,000
1 Mực trứng chiên mắm 180,000
1 Sò điệp nướng mỡ hành 120,000
TỔNG TIỀN: 650,000 VNĐ`,

    highlands_coffee: `HIGHLANDS COFFEE
VTV8 Danang
Ngày: 24/10/2026
1 Phin Sữa Đá 39,000
1 Freeze Trà Xanh 65,000
TỔNG THANH TOÁN: 104,000 VND`,
  };

  public async recognizeText(
    imageUri: string,
    base64Data?: string,
    options?: OCRScanOptions
  ): Promise<MLKitRecognitionResult> {
    const isSamplePreset = imageUri && imageUri.startsWith('sample:');

    // CASE A: EXPLICIT SAMPLE PRESET
    if (isSamplePreset) {
      const sampleKey = imageUri.replace('sample:', '');
      const text =
        MLKitOCRDataSource.SAMPLE_RECEIPTS[sampleKey] ||
        MLKitOCRDataSource.SAMPLE_RECEIPTS.cong_ca_phe;
      const lines = text.split('\n').map((l) => ({ text: l }));
      return {
        text,
        blocks: [{ text, lines }],
        imageUri,
        ocrSource: 'sample',
      };
    }

    // CASE B: RAW TEXT IN URI
    if (imageUri && imageUri.startsWith('raw:')) {
      const text = decodeURIComponent(imageUri.substring(4));
      const lines = text.split('\n').map((l) => ({ text: l }));
      return {
        text,
        blocks: [{ text, lines }],
        imageUri,
        ocrSource: 'sample',
      };
    }

    // CASE C: REAL IMAGE FROM CAMERA OR GALLERY
    // Tier 1: Native Google ML Kit On-device Text Recognition (trích xuất toàn bộ text trên thiết bị)
    let mlkitRan = false;
    try {
      const mlkitModule = await this.tryLoadNativeMLKit();
      if (mlkitModule && typeof mlkitModule.recognize === 'function') {
        mlkitRan = true;
        const normalizedUri = normalizeLocalImageUri(imageUri);
        const nativeResult = await mlkitModule.recognize(normalizedUri);
        if (nativeResult) {
          const extracted = extractFullTextFromMLKitResult(nativeResult);
          if (extracted.text.length > 0) {
            return {
              text: extracted.text,
              blocks: extracted.blocks,
              imageUri,
              ocrSource: 'mlkit',
            };
          }
        }
      }
    } catch {
      // Native module không khả dụng (ví dụ Expo Go) hoặc đọc ảnh lỗi → chuyển tầng dự phòng
      mlkitRan = false;
    }

    // Nếu ML Kit native đã chạy thành công nhưng ảnh hoàn toàn không có chữ
    if (mlkitRan) {
      return {
        text: '',
        blocks: [{ text: '', lines: [{ text: '' }] }],
        imageUri,
        ocrSource: 'none',
      };
    }

    // Tier 2: Client-side Tesseract.js (chỉ chạy trên Web/Node, tránh treo Web Worker trên Hermes RN)
    const isReactNativeRuntime =
      typeof navigator !== 'undefined' && navigator.product === 'ReactNative';
    if (!isReactNativeRuntime) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Tesseract = require('tesseract.js');
        if (Tesseract && typeof Tesseract.recognize === 'function') {
          const imageSource = base64Data
            ? base64Data.startsWith('data:')
              ? base64Data
              : `data:image/jpeg;base64,${base64Data}`
            : imageUri;

          const result = await Tesseract.recognize(imageSource, 'eng');
          if (result && result.data && result.data.text && result.data.text.trim().length > 3) {
            const recognizedText = result.data.text.trim();
            const lines = recognizedText.split('\n').map((l: string) => ({ text: l }));
            return {
              text: recognizedText,
              blocks: [{ text: recognizedText, lines }],
              imageUri,
              ocrSource: 'tesseract',
            };
          }
        }
      } catch {
        // Tiếp tục kiểm tra tầng dự phòng đám mây nếu được cấu hình và người dùng đồng ý
      }
    }

    // Tier 3: Tầng dự phòng đám mây (chỉ dùng key cấu hình qua .env và BẮT BUỘC có allowCloudOCR = true)
    const canUseGeminiVision = isGeminiConfigured() && Boolean(base64Data?.trim());
    const ocrSpaceKey = process.env.EXPO_PUBLIC_OCR_SPACE_API_KEY?.trim();
    const isHttpUrl = Boolean(
      imageUri && (imageUri.startsWith('http://') || imageUri.startsWith('https://'))
    );
    const canUseOcrSpace = Boolean(ocrSpaceKey && (base64Data || isHttpUrl));

    if (canUseGeminiVision || canUseOcrSpace) {
      if (options?.allowCloudOCR !== true) {
        throw Object.assign(
          new Error(
            'Cần xác nhận trước khi gửi ảnh hóa đơn qua dịch vụ AI/OCR trực tuyến.'
          ),
          { code: 'ocr/cloud-consent-required' }
        );
      }

      if (canUseGeminiVision && base64Data) {
        const geminiResult = await extractAndAnalyzeReceiptImageWithGemini(base64Data);
        if (geminiResult && geminiResult.rawText && geminiResult.rawText.trim().length > 0) {
          const recognizedText = geminiResult.rawText.trim();
          const lines = recognizedText.split('\n').map((l) => ({ text: l }));
          return {
            text: recognizedText,
            blocks: [{ text: recognizedText, lines }],
            imageUri,
            ocrSource: 'gemini',
            preParsed: {
              ...geminiResult,
              imageUri,
              ocrSource: 'gemini',
            },
          };
        }
      }

      if (canUseOcrSpace && ocrSpaceKey) {
        try {
          const cloudResult = await this.recognizeWithCloudVision(
            ocrSpaceKey,
            base64Data,
            imageUri
          );
          if (cloudResult && cloudResult.trim().length > 3) {
            const recognizedText = cloudResult.trim();
            const lines = recognizedText.split('\n').map((l) => ({ text: l }));
            return {
              text: recognizedText,
              blocks: [{ text: recognizedText, lines }],
              imageUri,
              ocrSource: 'cloud',
            };
          }
        } catch {
          // Cloud Vision thất bại (mất mạng hoặc quá tải)
        }
      }
    }

    // Tier 4: Không có bộ OCR khả dụng hoặc không đọc được văn bản
    return {
      text: '',
      blocks: [{ text: '', lines: [{ text: '' }] }],
      imageUri,
      ocrSource: 'none',
    };
  }

  /**
   * Performs AI Cloud Text Recognition using OCR.space Engine 2.
   * Chỉ sử dụng EXPO_PUBLIC_OCR_SPACE_API_KEY do người dùng tự cấu hình trong .env.
   */
  private async recognizeWithCloudVision(
    apiKey: string,
    base64Data?: string,
    imageUri?: string
  ): Promise<string | null> {
    let base64Payload = base64Data;

    if (base64Payload && !base64Payload.startsWith('data:')) {
      base64Payload = `data:image/jpeg;base64,${base64Payload}`;
    }

    const isHttpUrl =
      imageUri && (imageUri.startsWith('http://') || imageUri.startsWith('https://'));

    if (!base64Payload && !isHttpUrl) {
      return null;
    }

    const formData = new FormData();
    formData.append('apikey', apiKey);
    formData.append('OCREngine', '2');
    formData.append('scale', 'true');
    formData.append('detectOrientation', 'true');

    if (base64Payload) {
      formData.append('base64Image', base64Payload);
    } else if (isHttpUrl && imageUri) {
      formData.append('url', imageUri);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
      const response = await fetch('https://api.ocr.space/parse/image', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        return null;
      }

      const json = await response.json();
      if (
        json &&
        json.ParsedResults &&
        json.ParsedResults.length > 0 &&
        json.ParsedResults[0].ParsedText
      ) {
        const text = json.ParsedResults[0].ParsedText.trim();
        if (text.length > 3) {
          return text;
        }
      }
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async tryLoadNativeMLKit(): Promise<any | null> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const rn = require('react-native');
      if (!rn?.NativeModules?.TextRecognition) {
        return null;
      }
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require('@react-native-ml-kit/text-recognition')?.default || null;
    } catch {
      return null;
    }
  }
}
