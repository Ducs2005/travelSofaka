import React, { useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { palette, typography, radii, spacing, shadows } from '@/core/theme';
import {
  CameraIcon,
  ImageIcon,
  LightbulbIcon,
} from '@/presentation/components/common/MonochromeIcons';
import { useExpenseStore } from '@/presentation/stores/expenseStore';
import { OCRScanOptions, OCRScanResult } from '@/domain/repositories/expense_repository';

interface ReceiptScannerScreenProps {
  onClose?: () => void;
  onScanComplete?: (result: OCRScanResult) => void;
}

export const ReceiptScannerScreen: React.FC<ReceiptScannerScreenProps> = ({
  onClose,
  onScanComplete,
}) => {

  const { scanReceipt, isScanningOCR, setLatestOCRResult, startManualEntry } = useExpenseStore();
  const [originalId] = useState(useExpenseStore.getState().tripId);
  const [capturedImageUri, setCapturedImageUri] = useState<string | null>(null);
  const [capturedBase64, setCapturedBase64] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStatusText, setProcessingStatusText] = useState<string>(
    'Đang quét & nhận diện hóa đơn thực tế...'
  );

  const openManualDraft = (imageUri?: string) => {
    if (!originalId || originalId !== useExpenseStore.getState().tripId) return;
    startManualEntry();
    const manual: OCRScanResult = {
      merchantName: '',
      date: '',
      amount: 0,
      confidence: 0,
      category: 'FOOD',
      rawText: '',
      imageUri,
      ocrSource: 'none',
    };
    setLatestOCRResult(manual);
    onScanComplete?.(manual);
  };

  // 1. Launch Real Device Camera
  const handleLaunchCamera = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Quyền truy cập máy ảnh',
          'Vui lòng cấp quyền truy cập máy ảnh để chụp hóa đơn thực tế.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.5, // Compressed to ~300KB for fast AI OCR upload
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setCapturedImageUri(asset.uri);
        setCapturedBase64(asset.base64 || null);
        // Automatically start real scanning process
        processRealReceipt(asset.uri, asset.base64 || undefined);
      }
    } catch {
      Alert.alert('Thông báo', 'Không thể khởi động máy ảnh trên thiết bị này.');
    }
  };

  // 2. Launch Photo Library / Gallery to pick real receipt
  const handlePickFromGallery = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Quyền thư viện ảnh',
          'Vui lòng cấp quyền truy cập Thư viện ảnh để chọn ảnh hóa đơn.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.5,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setCapturedImageUri(asset.uri);
        setCapturedBase64(asset.base64 || null);
        processRealReceipt(asset.uri, asset.base64 || undefined);
      }
    } catch {
      Alert.alert('Thông báo', 'Không thể mở thư viện ảnh.');
    }
  };

  // 3. Process the actual receipt via OCR (kiểm soát quyền riêng tư Cloud OCR và kết quả rỗng)
  const processRealReceipt = async (imageUri: string, base64?: string, options?: OCRScanOptions) => {
    if (!originalId || originalId !== useExpenseStore.getState().tripId) {
      Alert.alert('Chọn lại chuyến đi', 'Chuyến đi đã thay đổi.');
      return;
    }
    setIsProcessing(true);
    setProcessingStatusText(
      options?.allowCloudOCR ? 'Đang nhận diện qua dịch vụ OCR trực tuyến…' : 'Đang đọc hóa đơn trên thiết bị…'
    );

    try {
      const result = await scanReceipt(imageUri, base64, options);
      const unreadable =
        !result.rawText?.trim() ||
        result.ocrSource === 'none' ||
        (result.amount <= 0 && result.confidence <= 0.15);

      if (unreadable) {
        setIsProcessing(false);
        Alert.alert(
          'Chưa đọc được rõ hóa đơn',
          'Không nhận diện được thông tin hóa đơn từ ảnh này (hoặc thiết bị chưa có module OCR nội bộ). Bạn muốn chụp lại hay tự nhập thông tin?',
          [
            { text: 'Tự nhập thông tin', onPress: () => openManualDraft(imageUri) },
            { text: 'Chụp lại', onPress: handleLaunchCamera },
          ]
        );
        return;
      }

      setProcessingStatusText('Trích xuất thành công!');
      setTimeout(() => {
        setIsProcessing(false);
        if (onScanComplete && originalId === useExpenseStore.getState().scanTripId) {
          onScanComplete(result);
        }
      }, 400);
    } catch (error) {
      setIsProcessing(false);
      if ((error as { code?: string } | null)?.code === 'ocr/cloud-consent-required') {
        Alert.alert(
          'Xác nhận gửi ảnh hóa đơn',
          'Thiết bị hiện không có ML Kit nhận diện trực tiếp (ví dụ đang chạy Expo Go). Bạn có đồng ý gửi ảnh hóa đơn này qua dịch vụ OCR trực tuyến để bóc tách chữ không?',
          [
            { text: 'Tự nhập thủ công', style: 'cancel', onPress: () => openManualDraft(imageUri) },
            { text: 'Đồng ý gửi', onPress: () => void processRealReceipt(imageUri, base64, { allowCloudOCR: true }) },
          ]
        );
        return;
      }

      Alert.alert(
        'Lỗi nhận diện',
        'Không thể nhận diện văn bản từ ảnh. Bạn vẫn có thể nhập thông tin hóa đơn thủ công.',
        [
          { text: 'Nhập thủ công', onPress: () => openManualDraft(imageUri) },
          { text: 'Chụp lại', onPress: handleLaunchCamera },
        ]
      );
    }
  };

  // 4. Primary Button Trigger
  const handlePrimaryScanButton = () => {
    if (capturedImageUri) {
      processRealReceipt(capturedImageUri, capturedBase64 || undefined);
    } else {
      handleLaunchCamera();
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingBottom: 12 }]}>
      {/* TOP BAR WITH SAFE NOTCH INSET */}
      <View style={[styles.topBar, { paddingTop: 12 }]}>
        <TouchableOpacity
          style={styles.circleCloseBtn}
          accessibilityLabel="Đóng máy quét"
          accessibilityRole="button"
          onPress={onClose}
          activeOpacity={0.7}
        >
          <Text style={styles.circleCloseText}>✕</Text>
        </TouchableOpacity>

        <View style={styles.ocrBadge}>
          <Text style={styles.ocrBadgeText}>Quét hóa đơn</Text>
        </View>

        <View style={{ width: 32 }} />
      </View>

      {/* VIEWFINDER FRAME */}
      <View style={styles.viewfinderContainer}>
        <View style={styles.viewfinderFrame}>
          {capturedImageUri ? (
            // REAL CAPTURED PHOTO PREVIEW
            <View style={styles.capturedPhotoWrapper}>
              <Image
                source={{ uri: capturedImageUri }}
                style={styles.capturedPhoto}
              />
              <TouchableOpacity
                style={styles.retakePhotoBtn}
                onPress={handleLaunchCamera}
              >
                <Text style={styles.retakePhotoText}>↺ Chụp lại</Text>
              </TouchableOpacity>
            </View>
          ) : (
            // REAL CAMERA VIEWFINDER RETICLE & GUIDELINES (NO MOCK RECEIPTS)
            <TouchableOpacity
              style={styles.liveViewfinderBox}
              onPress={handleLaunchCamera}
              activeOpacity={0.85}
            >
              {/* 4 Glowing Corner Target Marks */}
              <View style={[styles.cornerBracket, styles.topLeftCorner]} />
              <View style={[styles.cornerBracket, styles.topRightCorner]} />
              <View style={[styles.cornerBracket, styles.bottomLeftCorner]} />
              <View style={[styles.cornerBracket, styles.bottomRightCorner]} />

              <View style={styles.viewfinderPromptContainer}>
                <View style={styles.cameraIconCircle}>
                  <CameraIcon size={32} color={palette.teal[400]} />
                </View>
                <Text style={styles.viewfinderTitle}>
                  Căn chỉnh hóa đơn vào khung ngắm
                </Text>
                <Text style={styles.viewfinderSubtitle}>
                  Chạm để mở máy ảnh và quét hóa đơn thực tế
                </Text>
              </View>
            </TouchableOpacity>
          )}

          {/* ACTIVE PROCESSING OVERLAY */}
          {(isProcessing || isScanningOCR) && (
            <View style={styles.scanningOverlay}>
              <ActivityIndicator size="large" color={palette.teal[400]} />
              <Text style={styles.scanningText}>
                {processingStatusText}
              </Text>
              <Text style={styles.scanningSub}>Vui lòng đợi trong giây lát</Text>
            </View>
          )}
        </View>

        {/* REAL CAMERA & GALLERY SHORTCUTS ONLY */}
        <View style={styles.cameraShortcutsRow}>
          <TouchableOpacity
            style={styles.shortcutBtn}
            onPress={handleLaunchCamera}
            activeOpacity={0.8}
          >
            <CameraIcon size={15} color={palette.slate[200]} />
            <Text style={styles.shortcutBtnText}>Mở máy ảnh</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.shortcutBtn}
            onPress={handlePickFromGallery}
            activeOpacity={0.8}
          >
            <ImageIcon size={15} color={palette.slate[200]} />
            <Text style={styles.shortcutBtnText}>Chọn ảnh từ máy</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* BOTTOM ACTION SECTION */}
      <View style={styles.bottomSection}>
        {/* OCR EXPLANATION BOX */}
        <View style={styles.explanationCard}>
          <View style={styles.explanationRow}>
            <LightbulbIcon size={16} color={palette.teal[400]} />
            <Text style={styles.explanationText}>
              <Text style={styles.explanationHighlight}>Nhận diện tự động · </Text>
              Đọc tên quán, ngày tháng và tổng tiền từ ảnh chụp thật.
            </Text>
          </View>
        </View>

        {/* SCAN / CAPTURE BUTTON */}
        <TouchableOpacity
          style={styles.coralScanButton}
          onPress={handlePrimaryScanButton}
          disabled={isProcessing || isScanningOCR}
          activeOpacity={0.85}
        >
          <Text style={styles.coralScanButtonText}>
            {isProcessing
              ? 'Đang phân tích...'
              : capturedImageUri
              ? 'Quét lại ảnh này'
              : 'Chụp hóa đơn'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.manualFallbackBtn}
          disabled={isProcessing || isScanningOCR}
          onPress={() => openManualDraft(capturedImageUri || undefined)}
        >
          <Text style={styles.manualFallbackText}>Nhập chi phí thủ công không cần quét</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#090D16', // Deep dark slate background like design
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  circleCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleCloseText: {
    color: palette.common.white,
    fontSize: 14,
    fontWeight: typography.fontWeights.bold,
  },
  ocrBadge: {
    backgroundColor: 'rgba(20, 184, 166, 0.15)',
    borderWidth: 1,
    borderColor: palette.teal[500],
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
  },
  ocrBadgeText: {
    color: palette.teal[400],
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  viewfinderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 12,
  },
  viewfinderFrame: {
    width: '94%',
    height: 340,
    borderRadius: 26,
    borderWidth: 1.8,
    borderColor: palette.teal[400], // Glowing teal border matching screenshot
    backgroundColor: '#0E1626',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    ...shadows.lg,
  },
  liveViewfinderBox: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    padding: 24,
  },
  cornerBracket: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: palette.teal[400],
  },
  topLeftCorner: {
    top: 18,
    left: 18,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 6,
  },
  topRightCorner: {
    top: 18,
    right: 18,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 6,
  },
  bottomLeftCorner: {
    bottom: 18,
    left: 18,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 6,
  },
  bottomRightCorner: {
    bottom: 18,
    right: 18,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 6,
  },
  viewfinderPromptContainer: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
  },
  cameraIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(45, 212, 191, 0.12)',
    borderWidth: 1.5,
    borderColor: 'rgba(45, 212, 191, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  viewfinderTitle: {
    color: palette.slate[50],
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  viewfinderSubtitle: {
    color: palette.slate[500],
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 16,
  },
  capturedPhotoWrapper: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  capturedPhoto: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  retakePhotoBtn: {
    position: 'absolute',
    bottom: 14,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: palette.teal[400],
  },
  retakePhotoText: {
    color: palette.teal[400],
    fontSize: 12,
    fontWeight: '700',
  },
  scanningOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(9, 13, 22, 0.90)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 8,
  },
  scanningText: {
    color: palette.teal[400],
    fontSize: 13,
    fontWeight: '700',
    marginTop: 6,
    textAlign: 'center',
  },
  scanningSub: {
    color: palette.slate[500],
    fontSize: 12,
  },
  cameraShortcutsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  shortcutBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.3)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shortcutBtnText: {
    color: palette.slate[200],
    fontSize: 12,
    fontWeight: '600',
  },
  bottomSection: {
    gap: 12,
    paddingBottom: 4,
  },
  explanationCard: {
    backgroundColor: '#131B2A',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  explanationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    justifyContent: 'center',
  },
  explanationText: {
    fontSize: 12,
    color: palette.slate[300],
    lineHeight: 16,
    textAlign: 'center',
  },
  explanationHighlight: {
    color: palette.teal[400],
    fontWeight: '700',
  },
  coralScanButton: {
    backgroundColor: palette.coral[800], // Exact salmon/coral color from design
    paddingVertical: 14,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.md,
  },
  coralScanButtonText: {
    color: palette.common.white,
    fontSize: 14,
    fontWeight: '800',
  },
  manualFallbackBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  manualFallbackText: {
    color: palette.teal[300],
    fontSize: 12,
    fontWeight: '700',
  },
});
