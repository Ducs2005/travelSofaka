import React, { useEffect, useRef, useState } from 'react';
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
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { palette, typography, shadows } from '@/core/theme';
import {
  CameraIcon,
  ImageIcon,
  LightbulbIcon,
  CloseIcon,
  RefreshIcon,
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
  const [permission, requestPermission] = useCameraPermissions();

  const cameraRef = useRef<CameraView | null>(null);
  const mountedRef = useRef(true);

  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraMountError, setCameraMountError] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedImageUri, setCapturedImageUri] = useState<string | null>(null);
  const [capturedBase64, setCapturedBase64] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStatusText, setProcessingStatusText] = useState<string>(
    'Đang trích xuất văn bản bằng ML Kit…'
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isBusy = isCapturing || isProcessing || isScanningOCR;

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

  // Quay lại chế độ xem trực tiếp từ camera nhúng trong giao diện
  const handleResetToLiveCamera = () => {
    if (isBusy) return;
    setCapturedImageUri(null);
    setCapturedBase64(null);
    setCameraMountError(false);
  };

  // 1. Chụp ảnh trực tiếp từ CameraView nhúng ngay trong khung ngắm Scan OCR
  const handleCaptureFromLiveCamera = async () => {
    if (isBusy) return;

    if (!permission?.granted) {
      const next = await requestPermission();
      if (!next.granted) {
        Alert.alert(
          'Quyền truy cập máy ảnh',
          'Vui lòng cấp quyền máy ảnh trong cài đặt thiết bị hoặc chọn ảnh hóa đơn có sẵn từ thư viện.'
        );
        return;
      }
      return;
    }

    if (cameraMountError || !cameraRef.current) {
      Alert.alert(
        'Máy ảnh chưa sẵn sàng',
        'Không thể khởi động camera trực tiếp trên thiết bị này. Bạn có thể tải ảnh hóa đơn từ thư viện.',
        [
          { text: 'Đóng', style: 'cancel' },
          { text: 'Tải ảnh lên', onPress: () => void handlePickFromGallery() },
        ]
      );
      return;
    }

    if (!isCameraReady) {
      Alert.alert('Đang khởi động máy ảnh', 'Vui lòng chờ giây lát rồi bấm chụp lại.');
      return;
    }

    setIsCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        base64: true,
        skipProcessing: false,
      });

      if (!mountedRef.current) return;

      if (photo?.uri) {
        setCapturedImageUri(photo.uri);
        setCapturedBase64(photo.base64 ?? null);
        setIsCapturing(false);
        void processRealReceipt(photo.uri, photo.base64 ?? undefined);
      } else {
        setIsCapturing(false);
        Alert.alert('Chưa chụp được ảnh', 'Vui lòng giữ chắc máy và chụp lại.');
      }
    } catch {
      if (mountedRef.current) {
        setIsCapturing(false);
        Alert.alert('Lỗi chụp ảnh', 'Không thể chụp ảnh từ máy ảnh. Vui lòng thử lại hoặc tải ảnh lên.');
      }
    }
  };

  // 2. Tải ảnh hóa đơn từ thư viện máy
  const handlePickFromGallery = async () => {
    if (isBusy) return;
    try {
      const mediaPermission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!mediaPermission.granted) {
        Alert.alert(
          'Quyền thư viện ảnh',
          'Vui lòng cấp quyền truy cập Thư viện ảnh để tải ảnh hóa đơn lên.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
        base64: true,
      });

      if (!mountedRef.current) return;

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setCapturedImageUri(asset.uri);
        setCapturedBase64(asset.base64 ?? null);
        void processRealReceipt(asset.uri, asset.base64 ?? undefined);
      }
    } catch {
      if (mountedRef.current) {
        Alert.alert('Thông báo', 'Không thể mở thư viện ảnh trên thiết bị này.');
      }
    }
  };

  // 3. Trích xuất văn bản (ML Kit) & phân tích ngày, nội dung, giá tiền (Gemini AI)
  const processRealReceipt = async (
    imageUri: string,
    base64?: string,
    options?: OCRScanOptions
  ) => {
    if (!originalId || originalId !== useExpenseStore.getState().tripId) {
      Alert.alert('Chọn lại chuyến đi', 'Chuyến đi đã thay đổi.');
      return;
    }

    setIsProcessing(true);
    setProcessingStatusText(
      options?.allowCloudOCR
        ? 'Đang phân tích hóa đơn bằng AI trực tuyến…'
        : 'Đang trích xuất chữ bằng ML Kit & phân tích bằng Gemini…'
    );

    try {
      const result = await scanReceipt(imageUri, base64, options);
      if (!mountedRef.current) return;

      const unreadable =
        !result.rawText?.trim() ||
        result.ocrSource === 'none' ||
        (result.amount <= 0 && !result.merchantName?.trim() && result.confidence <= 0.15);

      if (unreadable) {
        setIsProcessing(false);
        Alert.alert(
          'Chưa đọc được rõ hóa đơn',
          'Không trích xuất được chữ rõ nét từ ảnh này (hoặc thiết bị đang chạy Expo Go chưa có ML Kit và chưa cấu hình EXPO_PUBLIC_GEMINI_API_KEY trong .env). Bạn muốn chụp lại, chọn ảnh khác hay tự nhập?',
          [
            { text: 'Tự nhập thông tin', onPress: () => openManualDraft(imageUri) },
            { text: 'Tải ảnh khác', onPress: () => void handlePickFromGallery() },
            { text: 'Chụp lại', onPress: handleResetToLiveCamera },
          ]
        );
        return;
      }

      setProcessingStatusText('Trích xuất thành công!');
      setTimeout(() => {
        if (!mountedRef.current) return;
        setIsProcessing(false);
        if (onScanComplete && originalId === useExpenseStore.getState().scanTripId) {
          onScanComplete(result);
        }
      }, 350);
    } catch (error) {
      if (!mountedRef.current) return;
      setIsProcessing(false);

      if ((error as { code?: string } | null)?.code === 'ocr/cloud-consent-required') {
        Alert.alert(
          'Xác nhận gửi ảnh hóa đơn',
          'Thiết bị hiện chưa tích hợp ML Kit nội bộ (ví dụ đang chạy Expo Go). Bạn có đồng ý gửi ảnh hóa đơn này tới dịch vụ Gemini AI / OCR trực tuyến để đọc ngày, nội dung và số tiền không?',
          [
            { text: 'Tự nhập thủ công', style: 'cancel', onPress: () => openManualDraft(imageUri) },
            {
              text: 'Đồng ý gửi',
              onPress: () => void processRealReceipt(imageUri, base64, { allowCloudOCR: true }),
            },
          ]
        );
        return;
      }

      Alert.alert(
        'Lỗi nhận diện',
        'Không thể nhận diện văn bản từ ảnh. Bạn vẫn có thể chụp lại hoặc nhập thông tin hóa đơn thủ công.',
        [
          { text: 'Nhập thủ công', onPress: () => openManualDraft(imageUri) },
          { text: 'Chụp lại', onPress: handleResetToLiveCamera },
        ]
      );
    }
  };

  // 4. Nút hành động chính: chụp từ camera trực tiếp hoặc quét lại ảnh đã chọn
  const handlePrimaryScanButton = () => {
    if (isBusy) return;
    if (capturedImageUri) {
      void processRealReceipt(capturedImageUri, capturedBase64 || undefined);
    } else {
      void handleCaptureFromLiveCamera();
    }
  };

  const showLiveCamera = !capturedImageUri && Boolean(permission?.granted) && !cameraMountError;

  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingBottom: 12 }]}>
      {/* TOP BAR */}
      <View style={[styles.topBar, { paddingTop: 12 }]}>
        <TouchableOpacity
          style={styles.circleCloseBtn}
          accessibilityLabel="Đóng máy quét"
          accessibilityRole="button"
          onPress={onClose}
          activeOpacity={0.7}
        >
          <CloseIcon size={15} color={palette.common.white} />
        </TouchableOpacity>

        <View style={styles.ocrBadge}>
          <Text style={styles.ocrBadgeText}>Quét hóa đơn</Text>
        </View>

        {showLiveCamera ? (
          <TouchableOpacity
            style={[styles.torchBtn, torchEnabled && styles.torchBtnActive]}
            accessibilityLabel={torchEnabled ? 'Tắt đèn flash' : 'Bật đèn flash'}
            accessibilityRole="button"
            onPress={() => setTorchEnabled((prev) => !prev)}
            activeOpacity={0.75}
          >
            <LightbulbIcon
              size={16}
              color={torchEnabled ? palette.slate[950] : palette.teal[300]}
            />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 32 }} />
        )}
      </View>

      {/* VIEWFINDER FRAME (LIVE EMBEDDED CAMERA OR CAPTURED PREVIEW) */}
      <View style={styles.viewfinderContainer}>
        <View style={styles.viewfinderFrame}>
          {capturedImageUri ? (
            <View style={styles.capturedPhotoWrapper}>
              <Image source={{ uri: capturedImageUri }} style={styles.capturedPhoto} />
              <TouchableOpacity
                style={styles.retakePhotoBtn}
                onPress={handleResetToLiveCamera}
                disabled={isBusy}
              >
                <RefreshIcon size={13} color={palette.teal[400]} />
                <Text style={styles.retakePhotoText}>Chụp lại</Text>
              </TouchableOpacity>
            </View>
          ) : showLiveCamera ? (
            <View style={styles.liveCameraWrapper}>
              <CameraView
                ref={cameraRef}
                style={StyleSheet.absoluteFill}
                facing="back"
                enableTorch={torchEnabled}
                onCameraReady={() => setIsCameraReady(true)}
                onMountError={() => setCameraMountError(true)}
              />

              {/* Khung ngắm đè lên luồng camera trực tiếp */}
              <View style={styles.reticleOverlay} pointerEvents="none">
                <View style={[styles.cornerBracket, styles.topLeftCorner]} />
                <View style={[styles.cornerBracket, styles.topRightCorner]} />
                <View style={[styles.cornerBracket, styles.bottomLeftCorner]} />
                <View style={[styles.cornerBracket, styles.bottomRightCorner]} />

                <View style={styles.liveGuidePill}>
                  <Text style={styles.liveGuideText}>
                    {isCameraReady
                      ? 'Căn chỉnh hóa đơn rõ nét trong khung'
                      : 'Đang mở máy ảnh…'}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.liveViewfinderBox}>
              <View style={[styles.cornerBracket, styles.topLeftCorner]} />
              <View style={[styles.cornerBracket, styles.topRightCorner]} />
              <View style={[styles.cornerBracket, styles.bottomLeftCorner]} />
              <View style={[styles.cornerBracket, styles.bottomRightCorner]} />

              <View style={styles.viewfinderPromptContainer}>
                <View style={styles.cameraIconCircle}>
                  <CameraIcon size={32} color={palette.teal[400]} />
                </View>
                <Text style={styles.viewfinderTitle}>
                  {cameraMountError
                    ? 'Không thể hiển thị camera trực tiếp'
                    : 'Cấp quyền máy ảnh để quét hóa đơn'}
                </Text>
                <Text style={styles.viewfinderSubtitle}>
                  {cameraMountError
                    ? 'Thiết bị hiện không hỗ trợ camera nhúng. Hãy tải ảnh hóa đơn có sẵn từ máy.'
                    : 'Bật quyền máy ảnh để xem hình ảnh trực tiếp ngay trong khung ngắm này.'}
                </Text>

                {!cameraMountError && (
                  <TouchableOpacity
                    style={styles.grantPermissionBtn}
                    onPress={() => void requestPermission()}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.grantPermissionText}>Bật máy ảnh trực tiếp</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          {/* ACTIVE PROCESSING OVERLAY */}
          {isBusy && (
            <View style={styles.scanningOverlay}>
              <ActivityIndicator size="large" color={palette.teal[400]} />
              <Text style={styles.scanningText}>
                {isCapturing ? 'Đang chụp ảnh hóa đơn…' : processingStatusText}
              </Text>
              <Text style={styles.scanningSub}>Vui lòng đợi trong giây lát</Text>
            </View>
          )}
        </View>

        {/* CAPTURE / RETAKE & UPLOAD SHORTCUTS */}
        <View style={styles.cameraShortcutsRow}>
          <TouchableOpacity
            style={[styles.shortcutBtn, isBusy && styles.btnDisabled]}
            onPress={capturedImageUri ? handleResetToLiveCamera : handleCaptureFromLiveCamera}
            disabled={isBusy}
            activeOpacity={0.8}
          >
            <CameraIcon size={15} color={palette.slate[200]} />
            <Text style={styles.shortcutBtnText}>
              {capturedImageUri ? 'Mở lại camera' : 'Chụp ngay'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.shortcutBtn, isBusy && styles.btnDisabled]}
            onPress={handlePickFromGallery}
            disabled={isBusy}
            activeOpacity={0.8}
          >
            <ImageIcon size={15} color={palette.slate[200]} />
            <Text style={styles.shortcutBtnText}>Tải ảnh lên</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* BOTTOM ACTION SECTION */}
      <View style={styles.bottomSection}>
        <View style={styles.explanationCard}>
          <View style={styles.explanationRow}>
            <LightbulbIcon size={16} color={palette.teal[400]} />
            <Text style={styles.explanationText}>
              <Text style={styles.explanationHighlight}>ML Kit + Gemini · </Text>
              Trích xuất toàn bộ chữ trên hóa đơn rồi phân tích ngày, nội dung và giá tiền.
            </Text>
          </View>
        </View>

        {/* PRIMARY CAPTURE / RESCAN BUTTON */}
        <TouchableOpacity
          style={[styles.coralScanButton, isBusy && styles.btnDisabled]}
          onPress={handlePrimaryScanButton}
          disabled={isBusy}
          activeOpacity={0.85}
        >
          <Text style={styles.coralScanButtonText}>
            {isCapturing
              ? 'Đang chụp ảnh…'
              : isProcessing || isScanningOCR
              ? 'Đang phân tích…'
              : capturedImageUri
              ? 'Quét lại ảnh này'
              : 'Chụp hóa đơn'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.manualFallbackBtn}
          disabled={isBusy}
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
    backgroundColor: '#090D16',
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
  torchBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  torchBtnActive: {
    backgroundColor: palette.teal[400],
    borderColor: palette.teal[300],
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
    height: 360,
    borderRadius: 26,
    borderWidth: 1.8,
    borderColor: palette.teal[400],
    backgroundColor: '#0E1626',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    ...shadows.lg,
  },
  liveCameraWrapper: {
    width: '100%',
    height: '100%',
    position: 'relative',
    backgroundColor: '#000',
  },
  reticleOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 14,
  },
  liveGuidePill: {
    backgroundColor: 'rgba(9, 13, 22, 0.72)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.35)',
  },
  liveGuideText: {
    color: palette.slate[100],
    fontSize: 12,
    fontWeight: '600',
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
    gap: 10,
    paddingHorizontal: 20,
  },
  cameraIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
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
    color: palette.slate[400],
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  grantPermissionBtn: {
    marginTop: 6,
    backgroundColor: palette.teal[600],
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 18,
  },
  grantPermissionText: {
    color: palette.common.white,
    fontSize: 12.5,
    fontWeight: '700',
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    paddingHorizontal: 16,
    paddingVertical: 8,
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
    flex: 1,
    fontSize: 12,
    color: palette.slate[300],
    lineHeight: 16,
  },
  explanationHighlight: {
    color: palette.teal[400],
    fontWeight: '700',
  },
  coralScanButton: {
    backgroundColor: palette.coral[800],
    minHeight: 48,
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.md,
  },
  coralScanButtonText: {
    color: palette.common.white,
    fontSize: 14,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.6,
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
