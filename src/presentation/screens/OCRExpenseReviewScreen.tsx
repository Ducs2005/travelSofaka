import { FormHeader } from '@/presentation/components/common/FormHeader';
import { DatePickerField } from '@/presentation/components/common/DatePickerField';
import { displayDate, formatVndInput, parseVndInput } from '@/core/utils/display';
import { splitBill } from '@/domain/usecases/expense/CalculateBudgetUseCase';
import { categories, money } from './TripOverview';
import { useAppNavigation } from '../navigation/NavigationContext';
import { useTripStore } from '../stores/tripStore';
import { useAuthStore } from '../stores/authStore';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  Platform,
} from 'react-native';
import { palette, typography, radii, spacing, shadows } from '@/core/theme';
import { CheckIcon } from '@/presentation/components/common/MonochromeIcons';
import { useExpenseStore } from '@/presentation/stores/expenseStore';
import { OCRScanResult } from '@/domain/repositories/expense_repository';
import { ExpenseCategory } from '@/domain/entities/expense';

interface OCRExpenseReviewScreenProps {
  initialScanResult?: OCRScanResult | null;
  onRetake?: () => void;
  onSaveSuccess?: () => void;
}

export const OCRExpenseReviewScreen: React.FC<OCRExpenseReviewScreenProps> = ({
  initialScanResult,
  onRetake,
  onSaveSuccess,
}) => {
  const { params, goBack } = useAppNavigation();
  const editId: string | undefined = params.editId;
  const original = useExpenseStore(state => state.expenses.find(e => e.id === editId));
  const manual = params.manual === true;

  const { addExpense, latestOCRResult, scanTripId } = useExpenseStore();
  const activeTrip = useTripStore(state => state.activeTrip);
  const memberLabels = useTripStore(state => state.memberLabels);
  const user = useAuthStore(state => state.user);
  const [originalId] = useState(scanTripId);
  const saving = React.useRef(false);

  const scanData: OCRScanResult = original ? {
    ...original, imageUri: original.receiptImageUrl, confidence: 0,
  } : initialScanResult || latestOCRResult || {
    merchantName: '',
    date: '',
    amount: 0,
    confidence: 0,
    category: 'FOOD' as ExpenseCategory,
    rawText: '',
  };

  const initialMerchant =
    scanData.merchantName === 'Hóa đơn chưa nhận diện' ? '' : (scanData.merchantName || '');
  const [merchantName, setMerchantName] = useState<string>(initialMerchant);
  const [date, setDate] = useState<string>(displayDate(scanData.date || ''));
  const [amountStr, setAmountStr] = useState<string>(
    scanData.amount > 0 ? formatVndInput(scanData.amount) : ''
  );
  const [category, setCategory] = useState<ExpenseCategory>(
    scanData.category || 'FOOD'
  );
  const allFriends = activeTrip?.joinedMemberUids ?? [];
  const [selectedFriends, setSelectedFriends] = useState<string[]>(original?.splitMemberUids.filter(id => allFriends.includes(id)) ?? allFriends);
  const [showRawText, setShowRawText] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const toggleFriend = (friend: string) => {
    if (selectedFriends.includes(friend)) {
      if (selectedFriends.length > 1) {
        setSelectedFriends(selectedFriends.filter((f) => f !== friend));
      } else {
        Alert.alert('Lưu ý', 'Cần ít nhất 1 thành viên chịu chi phí này.');
      }
    } else {
      setSelectedFriends([...selectedFriends, friend]);
    }
  };

  const handleAmountChange = (text: string) => {
    setAmountStr(formatVndInput(text));
  };

  const numericAmount = parseVndInput(amountStr);

  const shares = splitBill(numericAmount, selectedFriends);

  const handleSave = async () => {
    if (saving.current) return;
    if ((editId && !original) || !originalId || originalId !== scanTripId || originalId !== activeTrip?.id || !selectedFriends.length) {
      Alert.alert('Chọn lại chuyến đi', 'Hãy mở chuyến cần lưu và quét lại hóa đơn.');
      return;
    }
    if (!date.trim()) {
      Alert.alert('Thiếu ngày', 'Vui lòng nhập ngày thực tế trên hóa đơn.');
      return;
    }
    if (!merchantName.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên cửa hàng / địa điểm chi tiêu.');
      return;
    }

    if (numericAmount <= 0) {
      Alert.alert('Thiếu số tiền', 'Vui lòng nhập số tiền cho hóa đơn này.');
      return;
    }

    saving.current = true;
    setIsSaving(true);
    try {
      await addExpense({
        tripId: originalId,
        merchantName: merchantName.trim(),
        date: date.trim(),
        amount: numericAmount,
        category,
        isFromOCR: !manual && !!scanData.rawText,
        splitMemberUids: selectedFriends,
        ...(scanData.imageUri?.startsWith('https://') ? { receiptImageUrl: scanData.imageUri } : {}),
      }, editId);

      Alert.alert(
        'Đã lưu thành công',
        `Khoản chi "${merchantName}" (${numericAmount.toLocaleString('vi-VN')} ₫) đã được ghi nhận vào chuyến đi. Chia cho ${selectedFriends.length} người.`,
        [
          {
            text: 'OK',
            onPress: () => {
              if (onSaveSuccess) onSaveSuccess();
            },
          },
        ]
      );
    } catch (error) {
      saving.current = false;
      setIsSaving(false);
      Alert.alert('Không thể lưu khoản chi', error instanceof Error && error.message.startsWith('Kiểm tra') ? 'Nhập ngày hợp lệ (ngày/tháng/năm) và số tiền dương.' : 'Vui lòng thử lại.');
    }
  };

  const confidencePercent = Math.round((scanData.confidence || 0) * 100);

  return (
    <View style={styles.screenContainer}>
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.scrollArea} showsVerticalScrollIndicator={false}>
        <View style={styles.contentPadding}>
          <FormHeader
            title={editId ? 'Sửa khoản chi' : manual ? 'Thêm chi phí' : 'Kiểm tra hóa đơn'}
            onBack={manual ? goBack : onRetake ?? goBack}
            backLabel={manual ? 'Quay lại' : 'Quét lại'}
            detail={manual ? undefined : 'Độ tin cậy ' + confidencePercent + '%'}
          />
          {/* BANNER: EXTRACTED FROM RECEIPT PHOTO */}
          <View style={styles.alertBanner}>
            <Text style={styles.alertBannerText}>
              Chuyến đi: {activeTrip?.title ?? 'Chưa chọn'} · Kiểm tra thông tin trước khi lưu.
            </Text>
          </View>

          {/* REAL RECEIPT PHOTO THUMBNAIL (IF CAPTURED) */}
          {scanData.imageUri && !scanData.imageUri.startsWith('sample:') && (
            <View style={styles.photoPreviewCard}>
              <Image
                source={{ uri: scanData.imageUri }}
                style={styles.photoThumbnail}
              />
              <View style={styles.photoInfoColumn}>
                <Text style={styles.photoInfoTitle}>Ảnh hóa đơn chụp thực tế</Text>
                <Text style={styles.photoInfoSub}>
                  {scanData.ocrSource === 'mlkit+gemini'
                    ? 'Đã trích xuất bằng ML Kit & phân tích bằng Gemini AI'
                    : scanData.ocrSource === 'mlkit'
                    ? 'Đã trích xuất trên thiết bị bằng ML Kit'
                    : scanData.ocrSource === 'gemini'
                    ? 'Đã đọc và phân tích bằng Gemini AI'
                    : 'Đã đọc từ ảnh hóa đơn'}
                </Text>
              </View>
            </View>
          )}

          {/* FORM CARD */}
          <View style={styles.formCard}>
            {/* MERCHANT NAME */}
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>TÊN KHOẢN CHI</Text>
              <TextInput
                style={styles.inputBoxBold}
                value={merchantName}
                onChangeText={setMerchantName}
                placeholder="Tên quán / Nhà hàng / Dịch vụ"
                placeholderTextColor={palette.slate[500]}
              />
            </View>

            {/* DATE & AMOUNT (2 COLUMNS) */}
            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <DatePickerField
                  compact
                  label="NGÀY"
                  value={date}
                  onChange={setDate}
                  placeholder="Chọn ngày"
                  rightHeader={
                    <TouchableOpacity onPress={() => setDate(displayDate(new Date()))} hitSlop={6}>
                      <Text style={styles.todayChip}>Hôm nay</Text>
                    </TouchableOpacity>
                  }
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>SỐ TIỀN (₫)</Text>
                <TextInput
                  style={[styles.inputBox, styles.amountInputHighlight]}
                  value={amountStr}
                  onChangeText={handleAmountChange}
                  keyboardType="numeric"
                  placeholder="185.000"
                  placeholderTextColor={palette.slate[500]}
                />
              </View>
            </View>

            {/* EXPENSE CATEGORY DROPDOWN */}
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>DANH MỤC</Text>
              <View style={styles.splitChipsRow}>
                {(Object.keys(categories) as ExpenseCategory[]).map(key => (
                  <TouchableOpacity key={key} onPress={() => setCategory(key)}
                    accessibilityState={{ selected: key === category }}
                    style={[styles.splitChip, key === category ? styles.splitChipActive : styles.splitChipInactive]}>
                    <Text style={[styles.splitChipText, key === category ? styles.splitChipTextActive : styles.splitChipTextInactive]}>
                      {categories[key]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* SPLIT WITH FRIENDS */}
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>CHIA ĐỀU CHO</Text>
              <View style={styles.splitChipsRow}>
                {allFriends.map((friend) => {
                  const isChecked = selectedFriends.includes(friend);
                  return (
                    <TouchableOpacity
                      key={friend}
                      onPress={() => toggleFriend(friend)}
                      style={[
                        styles.splitChip,
                        isChecked ? styles.splitChipActive : styles.splitChipInactive,
                      ]}
                      activeOpacity={0.7}
                    >
                      <View style={styles.splitChipInner}>
                        {isChecked ? <CheckIcon size={12} color={palette.teal[700]} /> : null}
                        <Text
                          style={[
                            styles.splitChipText,
                            isChecked
                              ? styles.splitChipTextActive
                              : styles.splitChipTextInactive,
                          ]}
                        >
                          {isChecked ? '' : '+ '}
                          {friend === user?.uid ? 'Bạn' : memberLabels[friend] || friend}
                          {isChecked && numericAmount > 0 ? ' · ' + money(shares[friend]) : ''}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* COLLAPSIBLE RAW OCR TEXT INSPECTOR */}
            {scanData.rawText ? (
              <View style={styles.rawTextContainer}>
                <TouchableOpacity
                  style={styles.rawTextToggleBtn}
                  onPress={() => setShowRawText(!showRawText)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.rawTextToggleTitle}>
                    {showRawText ? '▾ Ẩn nội dung gốc' : '▸ Xem nội dung đã đọc'}
                  </Text>
                </TouchableOpacity>

                {showRawText && (
                  <View style={styles.rawTextBox}>
                    <Text style={styles.rawTextContent}>{scanData.rawText}</Text>
                  </View>
                )}
              </View>
            ) : null}

            {/* SAVE BUTTON */}
            <TouchableOpacity
              style={styles.saveTealButton}
              onPress={handleSave}
              disabled={isSaving}
              activeOpacity={0.85}
            >
              <Text style={styles.saveTealButtonText}>
                {isSaving ? 'Đang lưu...' : 'Lưu chi phí'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* BOTTOM NAV BAR WITH ICONS */}
    </View>
  );
};

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: palette.common.white,
    justifyContent: 'space-between',
  },
  scrollArea: {
    flex: 1,
  },
  contentPadding: {
    padding: 16,
    gap: 14,
  },
  alertBanner: {
    backgroundColor: '#E6F8F5',
    borderWidth: 1,
    borderColor: '#99E6D9',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  alertBannerText: {
    fontSize: 12,
    color: palette.teal[700],
    fontWeight: '500',
    lineHeight: 17,
  },
  photoPreviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.slate[50],
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: palette.slate[200],
    gap: 12,
  },
  photoThumbnail: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: palette.slate[200],
  },
  photoInfoColumn: {
    flex: 1,
  },
  photoInfoTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.slate[900],
  },
  photoInfoSub: {
    fontSize: 12,
    color: palette.slate[500],
    marginTop: 2,
  },
  formCard: {
    gap: 14,
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: palette.slate[500],
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  inputBoxBold: {
    backgroundColor: palette.slate[50],
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 46,
    fontSize: typography.fontSizes.base,
    fontWeight: '700',
    color: palette.slate[900],
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dateLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  todayChip: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.teal[700],
  },
  inputBox: {
    backgroundColor: palette.slate[50],
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 44,
    fontSize: typography.fontSizes.base,
    fontWeight: '600',
    color: palette.slate[800],
  },
  amountInputHighlight: {
    color: palette.teal[700],
    fontWeight: '800',
  },
  splitChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  splitChip: {
    maxWidth: '100%',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  splitChipInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  splitChipActive: {
    backgroundColor: palette.teal[100], // Teal 100
  },
  splitChipInactive: {
    backgroundColor: palette.slate[100],
  },
  splitChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  splitChipTextActive: {
    color: palette.teal[700], // Teal 700
  },
  splitChipTextInactive: {
    color: palette.slate[500],
  },
  rawTextContainer: {
    backgroundColor: palette.slate[50],
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.slate[200],
    overflow: 'hidden',
  },
  rawTextToggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: palette.slate[100],
  },
  rawTextToggleTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.slate[600],
  },
  rawTextBox: {
    padding: 12,
    backgroundColor: palette.common.white,
    maxHeight: 140,
  },
  rawTextContent: {
    fontSize: 12,
    color: palette.slate[700],
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    lineHeight: 16,
  },
  saveTealButton: {
    backgroundColor: palette.teal[700],
    minHeight: 48,
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    ...shadows.sm,
  },
  saveTealButtonText: {
    color: palette.common.white,
    fontSize: 14,
    fontWeight: '800',
  },
});
