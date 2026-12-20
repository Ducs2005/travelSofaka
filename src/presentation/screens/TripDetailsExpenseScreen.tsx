import { useTripStore } from '../stores/tripStore';
import { useAppNavigation } from '../navigation/NavigationContext';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  Share,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, typography, radii, spacing, shadows } from '@/core/theme';
import { BottomNavBar, BottomNavTab } from '@/presentation/components/common/BottomNavBar';
import {
  ReceiptIcon,
  HomeIcon,
  MotorbikeIcon,
  TicketIcon,
  ShareIcon,
} from '@/presentation/components/common/MonochromeIcons';
import { useExpenseStore } from '@/presentation/stores/expenseStore';

interface TripDetailsExpenseScreenProps {
  onScanReceipt?: () => void;
  onEditPlan?: () => void;
  onNavTabPress?: (tab: BottomNavTab) => void;
}

export const TripDetailsExpenseScreen: React.FC<TripDetailsExpenseScreenProps> = ({
  onScanReceipt,
  onEditPlan,
  onNavTabPress,
}) => {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'ios' ? 44 : 20);

  const {
    expenses, remainingBudget, isLoading, error, startManualEntry,
    totalBudget,
    totalSpent,
    budgetUsagePercentage,
    budgetStatusColor,
  } = useExpenseStore();

  const { activeTrip, trips, selectTrip, isLoading: busy, error: tripError } = useTripStore();
  const { navigate } = useAppNavigation();
  const createTrip = () => navigate('TRIP_PLANNER', { newTrip: true });
  const handleShareTrip = () => {
    if (activeTrip) void Share.share({
      message: [activeTrip.title, activeTrip.startDate + ' – ' + activeTrip.endDate,
        ...activeTrip.activities.map(a => a.time + ' · ' + a.title)].join('\n'),
    }).catch(console.warn);
  };

  const renderMonochromeCategoryIcon = (category: string) => {
    switch (category) {
      case 'FOOD':
        return <ReceiptIcon size={16} color="#0D9488" />;
      case 'HOMESTAY':
      case 'ACCOMMODATION':
        return <HomeIcon size={16} color="#64748B" />;
      case 'TRANSPORT':
        return <MotorbikeIcon size={16} color="#64748B" />;
      case 'ENTERTAINMENT':
        return <TicketIcon size={16} color="#64748B" />;
      default:
        return <ReceiptIcon size={16} color="#64748B" />;
    }
  };

  return (
    <View style={styles.screenContainer}>
      <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>
        {!activeTrip && (
          <View style={[styles.contentPadding, { marginTop: topInset + 20 }]}>
            <Text style={styles.dailyScheduleTitle}>{busy ? 'Đang tải…' : 'Chuyến đi của bạn'}</Text>
            <Text style={styles.activityDesc}>{tripError || 'Tạo chuyến đi để lên lịch và theo dõi chi phí.'}</Text>
            <TouchableOpacity disabled={busy} style={styles.coralScanBtn} onPress={createTrip}>
              <Text style={styles.coralScanBtnText}>+ Tạo chuyến đi</Text>
            </TouchableOpacity>
          </View>
        )}
        {activeTrip && <>
        {/* HERO IMAGE HEADER (Supports Notch / Dynamic Island Safe Insets) */}
        <View style={[styles.heroContainer, { height: 180 + topInset }]}>
          <Image
            source={{
              uri: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=800',
            }}
            style={styles.heroImage}
          />
          <View style={styles.heroGradient}>
            {/* Top Action Pills padded safely below the camera / notch */}
            <View style={[styles.heroTopActions, { paddingTop: topInset + 4 }]}>
              <TouchableOpacity
                style={styles.blurPillBtn}
                onPress={onEditPlan}
                activeOpacity={0.8}
              >
                <Text style={styles.blurPillText}>Sửa lịch</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.tealPillBtn}
                onPress={handleShareTrip}
                activeOpacity={0.8}
              >
                <ShareIcon size={13} color="#FFFFFF" />
                <Text style={styles.tealPillText}>
                  Chia sẻ
                </Text>
              </TouchableOpacity>
            </View>

            {/* Title & Metadata on Image */}
            <View style={styles.heroBottomContent}>
              <Text style={styles.heroTitle}>{activeTrip.title}</Text>
              <Text style={styles.heroSubtitle}>
                {activeTrip.startDate} – {activeTrip.endDate} • {activeTrip.joinedMemberUids.length} thành viên
              </Text>
            </View>
          </View>
        </View>

        {/* BODY CARDS */}
        <View style={styles.contentPadding}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tripRow}>
            <TouchableOpacity style={styles.tripChip} onPress={createTrip} disabled={busy}>
              <Text style={styles.dayHeaderTeal}>+ Tạo mới</Text>
            </TouchableOpacity>
            {trips.map(trip => (
              <TouchableOpacity key={trip.id} disabled={busy || trip.id === activeTrip.id}
                accessibilityState={{ selected: trip.id === activeTrip.id }}
                style={[styles.tripChip, trip.id === activeTrip.id && styles.selectedChip]}
                onPress={() => void selectTrip(trip.id)}>
                <Text style={styles.dayHeaderTeal}>{trip.title}</Text>
                <Text>{trip.startDate}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {(error || tripError) && <Text style={styles.dayHeaderCoral}>{error || tripError}</Text>}
          {/* CARD 1: GROUP EXPENSE SUMMARY */}
          <View style={styles.card}>
            <View style={styles.summaryTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.overlineLabel}>{isLoading ? "Đang tải…" : "ĐÃ CHI"}</Text>
                <Text style={styles.spentAmountText}>
                  {totalSpent.toLocaleString()} VND
                </Text>
                <Text style={styles.budgetText}>
                  / {totalBudget.toLocaleString()} VND
                </Text>
                <Text style={styles.budgetText}>
                  {totalSpent > totalBudget ? 'Vượt ' + (totalSpent - totalBudget).toLocaleString() : 'Còn ' + remainingBudget.toLocaleString()} VND
                </Text>
              </View>

              <TouchableOpacity
                disabled={busy || isLoading}
                style={styles.coralScanBtn}
                onPress={onScanReceipt}
                activeOpacity={0.85}
              >
                <Text style={styles.coralScanBtnText}>Quét hóa đơn</Text>
              </TouchableOpacity>
            </View>

            {/* Thin Sleek Progress Bar */}
            <View style={styles.progressBarTrack}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${Math.min(100, Math.max(0, budgetUsagePercentage))}%`,
                    backgroundColor: budgetStatusColor || '#0D9488',
                  },
                ]}
              />
            </View>

            <TouchableOpacity disabled={busy || isLoading} onPress={() => {
              startManualEntry();
              navigate('OCR_REVIEW', { manual: true });
            }}>
              <Text style={styles.dayHeaderTeal}>+ Nhập chi phí thủ công</Text>
            </TouchableOpacity>
            <View style={styles.expensesList}>
              {expenses.map((item) => (
                <View key={item.id} style={styles.expenseItemRow}>
                  <View style={styles.expenseLeft}>
                    {renderMonochromeCategoryIcon(item.category)}
                    <Text style={styles.expenseNameText}>
                      {item.merchantName} · {item.date}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.expenseAmountText,
                      item.isFromOCR && styles.ocrAmountHighlight,
                    ]}
                  >
                    {item.amount.toLocaleString()} VND
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* CARD 2: DAILY SCHEDULE */}
          <View style={styles.card}>
            <Text style={styles.dailyScheduleTitle}>Lịch trình</Text>

            {activeTrip.activities.length === 0 && <Text style={styles.activityDesc}>Chưa có hoạt động. Chọn Sửa lịch để thêm.</Text>}
            {activeTrip.activities.map(a => (
              <View key={a.id} style={styles.scheduleSection}>
                <Text style={styles.dayHeaderTeal}>Ngày {a.dayIndex} · {a.time}</Text>
                <Text style={styles.activityDesc}>{a.title}</Text>
              </View>
            ))}
          </View>
        </View>
        </>}
      </ScrollView>

      {/* BOTTOM NAV BAR WITH ACTIVE TRIPS */}
      <BottomNavBar activeTab="trips" onTabPress={onNavTabPress} />
    </View>
  );
};

const styles = StyleSheet.create({
  tripRow: { gap: 8, paddingBottom: 14 },
  tripChip: { padding: 12, borderRadius: 12, backgroundColor: '#fff', justifyContent: 'center' },
  selectedChip: { backgroundColor: '#CCFBF1', borderColor: '#0D9488', borderWidth: 1 },
  screenContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'space-between',
  },
  scrollArea: {
    flex: 1,
  },
  heroContainer: {
    height: 180,
    width: '100%',
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  heroGradient: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'space-between',
    padding: 16,
  },
  heroTopActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  blurPillBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
  },
  blurPillText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  tealPillBtn: {
    backgroundColor: '#0D9488', // Teal
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    ...shadows.sm,
  },
  tealPillText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  heroBottomContent: {
    paddingBottom: 4,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
  },
  heroSubtitle: {
    color: '#E2E8F0',
    fontSize: 11,
    marginTop: 2,
    fontWeight: '500',
  },
  contentPadding: {
    padding: 16,
    gap: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    borderRadius: 20,
    padding: 16,
    gap: 14,
    ...shadows.sm,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  overlineLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  spentAmountText: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  budgetText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  coralScanBtn: {
    backgroundColor: '#FF6B6B', // Exact Coral
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 14,
    ...shadows.sm,
  },
  coralScanBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  progressBarTrack: {
    width: '100%',
    height: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 10,
  },
  expensesList: {
    gap: 10,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
  },
  expenseItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  expenseLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  expenseNameText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  expenseAmountText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  ocrAmountHighlight: {
    color: '#0D9488', // Teal highlight like screenshot
  },
  dailyScheduleTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  scheduleSection: {
    gap: 3,
  },
  dayHeaderTeal: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0D9488',
    letterSpacing: 0.5,
  },
  dayHeaderCoral: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FF6B6B',
    letterSpacing: 0.5,
  },
  activityDesc: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '500',
  },
});
