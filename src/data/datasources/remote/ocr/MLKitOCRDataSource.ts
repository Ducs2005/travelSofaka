import type { OCRScanOptions, OCRSource } from '@/domain/repositories/expense_repository';

export interface MLKitTextBlock {
  text: string;
  lines: Array<{ text: string }>;
}

export interface MLKitRecognitionResult {
  text: string;
  blocks: MLKitTextBlock[];
  imageUri?: string;
  ocrSource?: OCRSource;
}

export interface IOCRDataSource {
  recognizeText(
    imageUri: string,
    base64Data?: string,
    options?: OCRScanOptions
  ): Promise<MLKitRecognitionResult>;
}

/**
 * Robust Multi-Tier Real Camera & Preset OCR DataSource:
 * Tier 1: Native Google ML Kit On-device Text Recognition (when native module is linked)
 * Tier 2: Cloud AI Vision OCR Engine (OCR.space Engine 2 - highly accurate for receipts, numbers & Vietnamese)
 * Tier 3: Local heuristics fallback for testing / offline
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
    // Tier 1: Native Google ML Kit On-device Text Recognition (riêng tư, chạy hoàn toàn trên máy)
    try {
      const mlkitModule = await this.tryLoadNativeMLKit();
      if (mlkitModule && typeof mlkitModule.recognize === 'function') {
        const nativeResult = await mlkitModule.recognize(imageUri);
        if (nativeResult && nativeResult.text && nativeResult.text.trim().length > 3) {
          const recognizedText = nativeResult.text.trim();
          const lines = recognizedText.split('\n').map((l: string) => ({ text: l }));
          return {
            text: recognizedText,
            blocks: nativeResult.blocks || [{ text: recognizedText, lines }],
            imageUri,
            ocrSource: 'mlkit',
          };
        }
      }
    } catch {
      // Native module không khả dụng (ví dụ Expo Go), chuyển sang tầng kế tiếp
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
        // Tiếp tục kiểm tra Cloud OCR nếu được cấu hình và người dùng đồng ý
      }
    }

    // Tier 3: Cloud OCR.space Engine 2 (chỉ dùng key cấu hình qua .env và BẮT BUỘC có allowCloudOCR = true)
    const apiKey = process.env.EXPO_PUBLIC_OCR_SPACE_API_KEY?.trim();
    const isHttpUrl = Boolean(imageUri && (imageUri.startsWith('http://') || imageUri.startsWith('https://')));
    if (apiKey && (base64Data || isHttpUrl)) {
      if (options?.allowCloudOCR !== true) {
        throw Object.assign(
          new Error('Cần xác nhận trước khi gửi ảnh hóa đơn qua dịch vụ OCR trực tuyến.'),
          { code: 'ocr/cloud-consent-required' }
        );
      }
      try {
        const cloudResult = await this.recognizeWithCloudVision(apiKey, base64Data, imageUri);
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

    const isHttpUrl = imageUri && (imageUri.startsWith('http://') || imageUri.startsWith('https://'));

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
      return require('@react-native-ml-kit/text-recognition')?.default || null;
    } catch {
      return null;
    }
  }
}
