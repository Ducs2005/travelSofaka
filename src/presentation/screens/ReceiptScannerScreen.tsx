import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { palette, typography, shadows } from '@/core/theme';
import {
  CameraIcon,
  ImageIcon,
  LightbulbIcon,
} from '@/presentation/components/common/MonochromeIcons';
import { useExpenseStore, type ReceiptScanSession } from '@/presentation/stores/expenseStore';
import { useTripStore } from '@/presentation/stores/tripStore';
import { OCRScanResult } from '@/domain/repositories/expense_repository';

interface ReceiptScannerScreenProps {
  onClose?: () => void;
  onScanComplete?: (result: OCRScanResult) => void;
}

export const ReceiptScannerScreen: React.FC<ReceiptScannerScreenProps> = ({
  onClose,
  onScanComplete,
}) => {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'ios' ? 44 : 20);
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'ios' ? 24 : 12);

  const { startReceiptScan, scanReceipt, setReceiptResult, cancelReceiptScan, receiptSession } = useExpenseStore();
  const activeTripId = useTripStore((state) => state.activeTrip?.id);
  const [trip] = useState(() => useTripStore.getState().activeTrip);
  const [capturedImage, setCapturedImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const sessionRef = useRef<ReceiptScanSession | null>(null);
  const isOpeningPicker = useRef(false);
  const canScan = Boolean(receiptSession && receiptSession === sessionRef.current && activeTripId === trip?.id);

  const currentSession = () => {
    const session = sessionRef.current;
    return session && session === useExpenseStore.getState().receiptSession ? session : null;
  };

  const processReceipt = async (asset: ImagePicker.ImagePickerAsset) => {
    const session = currentSession();
    if (!session || useExpenseStore.getState().isScanningOCR) return;
    setCapturedImage(asset);
    setIsProcessing(true);

    const complete = (result: OCRScanResult) => {
      if (currentSession() === session && setReceiptResult(session, result)) {
        onScanComplete?.(result);
      }
    };

    try {
      complete(await scanReceipt(asset.uri, asset.base64 ?? undefined));
    } catch {
      if (currentSession() !== session) return;
      Alert.alert(
        'Lỗi nhận diện',
        'Không thể nhận diện văn bản từ ảnh. Bạn vẫn có thể nhập thông tin hóa đơn thủ công.',
        [
          {
            text: 'Nhập thủ công',
            onPress: () => complete({
              merchantName: '',
              date: '',
              amount: 0,
              confidence: 0,
              category: 'OTHER',
              rawText: '',
              imageUri: asset.uri,
            }),
          },
          { text: 'Chụp lại', onPress: () => void openPicker('camera') },
        ]
      );
    } finally {
      if (sessionRef.current === session) setIsProcessing(false);
    }
  };

  const openPicker = async (source: 'camera' | 'gallery') => {
    const session = currentSession();
    if (!session || isOpeningPicker.current || useExpenseStore.getState().isScanningOCR) return;
    isOpeningPicker.current = true;

    try {
      const fromCamera = source === 'camera';
      const permission = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (currentSession() !== session) return;
      if (!permission.granted) {
        Alert.alert('Thiếu quyền truy cập', fromCamera
          ? 'Vui lòng cấp quyền camera để chụp hóa đơn.'
          : 'Vui lòng cấp quyền thư viện ảnh để chọn hóa đơn.');
        return;
      }

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.5,
        base64: true,
      };
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.assets?.[0];
      if (asset && currentSession() === session) await processReceipt(asset);
    } catch {
      if (currentSession() === session) {
        Alert.alert('Thông báo', 'Không thể mở camera hoặc thư viện ảnh.');
      }
    } finally {
      isOpeningPicker.current = false;
    }
  };

  useEffect(() => {
    if (!trip || useTripStore.getState().activeTrip?.id !== trip.id) return;
    sessionRef.current = startReceiptScan(trip);
    const timer = setTimeout(() => void openPicker('camera'), 150);
    return () => {
      clearTimeout(timer);
      sessionRef.current = null;
    };
  }, [trip, startReceiptScan]);

  const handleClose = () => {
    if (currentSession()) cancelReceiptScan();
    sessionRef.current = null;
    onClose?.();
  };

  const handleLaunchCamera = () => void openPicker('camera');
  const handlePickFromGallery = () => void openPicker('gallery');
  const handlePrimaryScanButton = () => {
    if (capturedImage) {
      void processReceipt(capturedImage);
    } else {
      handleLaunchCamera();
    }
  };
  return (
    <View style={[styles.container, { paddingBottom: bottomInset }]}>
      {/* TOP BAR WITH SAFE NOTCH INSET */}
      <View style={[styles.topBar, { paddingTop: topInset + 4 }]}>
        <TouchableOpacity
          style={styles.circleCloseBtn}
          onPress={handleClose}
          activeOpacity={0.7}
        >
          <Text style={styles.circleCloseText}>✕</Text>
        </TouchableOpacity>

        <View style={styles.ocrBadge}>
          <Text style={styles.ocrBadgeText}>AI RECEIPT OCR</Text>
        </View>

        <View style={{ width: 32 }} />
      </View>

      {!canScan && (
        <Text style={styles.scanningText}>Vui lòng quay lại và chọn chuyến đi để quét hóa đơn.</Text>
      )}

      {/* VIEWFINDER FRAME */}
      <View style={styles.viewfinderContainer}>
        <View style={styles.viewfinderFrame}>
          {capturedImage ? (
            // REAL CAPTURED PHOTO PREVIEW
            <View style={styles.capturedPhotoWrapper}>
              <Image
                source={{ uri: capturedImage.uri }}
                style={styles.capturedPhoto}
              />
              <TouchableOpacity
                style={styles.retakePhotoBtn}
                onPress={handleLaunchCamera}
                disabled={!canScan || isProcessing}
              >
                <Text style={styles.retakePhotoText}>↺ Chụp lại</Text>
              </TouchableOpacity>
            </View>
          ) : (
            // REAL CAMERA VIEWFINDER RETICLE & GUIDELINES (NO MOCK RECEIPTS)
            <TouchableOpacity
              style={styles.liveViewfinderBox}
              onPress={handleLaunchCamera}
                disabled={!canScan || isProcessing}
              activeOpacity={0.85}
            >
              {/* 4 Glowing Corner Target Marks */}
              <View style={[styles.cornerBracket, styles.topLeftCorner]} />
              <View style={[styles.cornerBracket, styles.topRightCorner]} />
              <View style={[styles.cornerBracket, styles.bottomLeftCorner]} />
              <View style={[styles.cornerBracket, styles.bottomRightCorner]} />

              <View style={styles.viewfinderPromptContainer}>
                <View style={styles.cameraIconCircle}>
                  <CameraIcon size={32} color="#2DD4BF" />
                </View>
                <Text style={styles.viewfinderTitle}>
                  Căn chỉnh hóa đơn vào khung ngắm
                </Text>
                <Text style={styles.viewfinderSubtitle}>
                  Chạm để mở camera và quét hóa đơn thực tế
                </Text>
              </View>
            </TouchableOpacity>
          )}

          {/* ACTIVE PROCESSING OVERLAY */}
          {isProcessing && (
            <View style={styles.scanningOverlay}>
              <ActivityIndicator size="large" color={palette.teal[400]} />
              <Text style={styles.scanningText}>
                Đang nhận diện hóa đơn...
              </Text>
              <Text style={styles.scanningSub}>Google ML Kit & Cloud AI Vision</Text>
            </View>
          )}
        </View>

        {/* REAL CAMERA & GALLERY SHORTCUTS ONLY */}
        <View style={styles.cameraShortcutsRow}>
          <TouchableOpacity
            style={styles.shortcutBtn}
            onPress={handleLaunchCamera}
            disabled={!canScan || isProcessing}
            activeOpacity={0.8}
          >
            <CameraIcon size={15} color="#E2E8F0" />
            <Text style={styles.shortcutBtnText}>Mở Camera</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.shortcutBtn}
            onPress={handlePickFromGallery}
            disabled={!canScan || isProcessing}
            activeOpacity={0.8}
          >
            <ImageIcon size={15} color="#E2E8F0" />
            <Text style={styles.shortcutBtnText}>Chọn ảnh từ máy</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* BOTTOM ACTION SECTION */}
      <View style={styles.bottomSection}>
        {/* OCR EXPLANATION BOX */}
        <View style={styles.explanationCard}>
          <View style={styles.explanationRow}>
            <LightbulbIcon size={16} color="#2DD4BF" />
            <Text style={styles.explanationText}>
              <Text style={styles.explanationHighlight}>OCR Explanation: </Text>
              Tự động nhận diện tên quán, ngày tháng và tổng tiền từ ảnh chụp thật.
            </Text>
          </View>
        </View>

        {/* SCAN / CAPTURE BUTTON */}
        <TouchableOpacity
          style={styles.coralScanButton}
          onPress={handlePrimaryScanButton}
          disabled={!canScan || isProcessing}
          activeOpacity={0.85}
        >
          <Text style={styles.coralScanButtonText}>
            {isProcessing
              ? 'Đang phân tích...'
              : capturedImage
              ? 'Quét lại ảnh này'
              : 'Chụp hóa đơn bằng Camera'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
    borderColor: '#14B8A6',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
  },
  ocrBadgeText: {
    color: '#2DD4BF',
    fontSize: 10,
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
    borderColor: '#2DD4BF', // Glowing teal border matching screenshot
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
    borderColor: '#2DD4BF',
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
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  viewfinderSubtitle: {
    color: '#94A3B8',
    fontSize: 11,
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
    borderColor: '#2DD4BF',
  },
  retakePhotoText: {
    color: '#2DD4BF',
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
    color: '#2DD4BF',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 6,
    textAlign: 'center',
  },
  scanningSub: {
    color: '#94A3B8',
    fontSize: 10,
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
    color: '#E2E8F0',
    fontSize: 11.5,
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
    fontSize: 10.5,
    color: '#CBD5E1',
    lineHeight: 16,
    textAlign: 'center',
  },
  explanationHighlight: {
    color: '#2DD4BF',
    fontWeight: '700',
  },
  coralScanButton: {
    backgroundColor: '#FF6B6B', // Exact salmon/coral color from design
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
});
