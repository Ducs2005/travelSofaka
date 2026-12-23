import { displayDate, displayTime } from '@/core/utils/display';
import { TripPicker, SpendingBreakdown, money, categories } from './TripOverview';
import { resolvePlace } from './explore/destinations';
import { useAuthStore } from '../stores/authStore';
import type { ExpenseItem } from '@/domain/entities/expense';
import { useTripStore } from '../stores/tripStore';
import { useAppNavigation } from '../navigation/NavigationContext';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Share, Alert,
} from 'react-native';
import { palette, typography, radii, spacing, shadows } from '@/core/theme';
import { Badge, TripMembersModal } from '@/presentation/components/common';
import {
  ReceiptIcon,
  HomeIcon,
  MotorbikeIcon,
  TicketIcon,
  ShareIcon,
  CheckCircleIcon,
  CircleOutlineIcon,
} from '@/presentation/components/common/MonochromeIcons';
import { useExpenseStore } from '@/presentation/stores/expenseStore';

interface TripDetailsExpenseScreenProps {
  onScanReceipt?: () => void;
  onEditPlan?: () => void;
}

export const TripDetailsExpenseScreen: React.FC<TripDetailsExpenseScreenProps> = ({
  onScanReceipt,
  onEditPlan,
}) => {

  const {
    expenses, remainingBudget, isLoading, error, startManualEntry, deleteExpense, isSaving,
    totalBudget,
    totalSpent,
    budgetUsagePercentage,
    budgetStatus,
    budgetStatusColor,
  } = useExpenseStore();

  const uid = useAuthStore(state => state.user?.uid);
  const { activeTrip, memberLabels, deleteTrip, restore, updateActivity, isLoading: busy, error: tripError } = useTripStore();
  const { navigate } = useAppNavigation();
  const [membersVisible, setMembersVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const createTrip = () => navigate('TRIP_PLANNER', { newTrip: true });
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await restore();
    } finally {
      setRefreshing(false);
    }
  };
  const heroPlace = activeTrip?.destinations[0] ? resolvePlace({ title: activeTrip.destinations[0] }) : undefined;
  const heroCoverUri = heroPlace?.image || 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=800';
  const budgetBadge =
    totalBudget <= 0 && totalSpent === 0
      ? { label: 'Chưa đặt hạn mức', variant: 'slate' as const }
      : budgetStatus === 'EXCEEDED'
      ? { label: `Vượt ngân sách (${budgetUsagePercentage}%)`, variant: 'coral' as const }
      : budgetStatus === 'WARNING'
      ? { label: `Cảnh báo (${budgetUsagePercentage}%)`, variant: 'amber' as const }
      : { label: `An toàn (${budgetUsagePercentage}%)`, variant: 'teal' as const };
  const confirmDelete = (item?: ExpenseItem) => {
    if (!activeTrip) return;
    Alert.alert(item ? 'Xóa khoản chi?' : 'Xóa chuyến đi?', item
      ? 'Xóa ' + item.merchantName + ' (' + money(item.amount) + ') khỏi ' + activeTrip.title + '?'
      : 'Xóa “' + activeTrip.title + '” cùng toàn bộ lịch trình và chi phí của mọi thành viên? Không thể hoàn tác.',
    [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Xóa', style: 'destructive', onPress: async () => {
        try {
          if (item) await deleteExpense(item.id);
          else await deleteTrip(activeTrip.id);
        } catch { Alert.alert('Không thể xóa', 'Kiểm tra chuyến đang mở và thử lại.'); }
      } },
    ]);
  };
  const handleShareTrip = () => {
    if (!activeTrip) return;
    const memberNames = activeTrip.joinedMemberUids
      .map(id => (id === uid ? 'Bạn' : memberLabels[id] || id))
      .join(', ');
    void Share.share({
      message: [
        activeTrip.title,
        `${displayDate(activeTrip.startDate)} – ${displayDate(activeTrip.endDate)}`,
        `Thành viên: ${memberNames}`,
        `Đã chi: ${money(totalSpent)} / ${money(totalBudget)}`,
        ...activeTrip.activities.map(a => `Ngày ${a.dayIndex} · ${displayTime(a.time)} · ${a.title}`),
      ].join('\n'),
    }).catch(console.warn);
  };

  const renderMonochromeCategoryIcon = (category: string) => {
    switch (category) {
      case 'FOOD':
        return <ReceiptIcon size={16} color={palette.teal[700]} />;
      case 'HOMESTAY':
      case 'ACCOMMODATION':
        return <HomeIcon size={16} color={palette.slate[500]} />;
      case 'TRANSPORT':
        return <MotorbikeIcon size={16} color={palette.slate[500]} />;
      case 'ENTERTAINMENT':
        return <TicketIcon size={16} color={palette.slate[500]} />;
      default:
        return <ReceiptIcon size={16} color={palette.slate[500]} />;
    }
  };

  return (
    <View style={styles.screenContainer}>
      <ScrollView
        style={styles.scrollArea}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={palette.teal[700]}
          />
        }
      >
        {!activeTrip && (
          <View style={[styles.contentPadding, { marginTop: 20 }]}>
            <Text style={styles.dailyScheduleTitle}>{busy ? 'Đang tải…' : 'Chuyến đi của bạn'}</Text>
            {!busy && (
              <>
                <Text style={styles.activityDesc}>{tripError || 'Tạo chuyến đi để lên lịch và theo dõi chi phí.'}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.coralScanBtn}
                  onPress={tripError ? () => void restore() : createTrip}
                >
                  <Text style={styles.coralScanBtnText}>{tripError ? 'Thử tải lại' : '+ Tạo chuyến đi'}</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
        {activeTrip && <>
        {/* HERO IMAGE HEADER (Supports Notch / Dynamic Island Safe Insets) */}
        <View style={[styles.heroContainer, { height: 192 }]}>
          <Image
            source={{ uri: heroCoverUri }}
            style={styles.heroImage}
          />
          <View style={styles.heroGradient}>
            {/* Top Action Pills padded safely below the camera / notch */}
            <View style={[styles.heroTopActions, { paddingTop: 12 }]}>
              <View style={styles.heroLeftActions}>
                <TouchableOpacity
                  style={styles.blurPillBtn}
                  onPress={onEditPlan}
                  activeOpacity={0.8}
                >
                  <Text style={styles.blurPillText}>Sửa lịch</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.blurPillBtn}
                  onPress={() => setMembersVisible(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.blurPillText}>Thành viên ({activeTrip.joinedMemberUids.length})</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.tealPillBtn}
                onPress={handleShareTrip}
                activeOpacity={0.8}
              >
                <ShareIcon size={13} color={palette.common.white} />
                <Text style={styles.tealPillText}>
                  Chia sẻ
                </Text>
              </TouchableOpacity>
            </View>

            {/* Title & Metadata on Image */}
            <View style={styles.heroBottomContent}>
              <Text numberOfLines={2} style={styles.heroTitle}>{activeTrip.title}</Text>
              <Text style={styles.heroSubtitle}>
                {displayDate(activeTrip.startDate)} – {displayDate(activeTrip.endDate)} • {activeTrip.joinedMemberUids.length} thành viên
              </Text>
            </View>
          </View>
        </View>

        {/* BODY CARDS */}
        <View style={styles.contentPadding}>
          <TripPicker createTrip={createTrip} />
          {(error || tripError) && <Text style={styles.dayHeaderCoral}>{error || tripError}</Text>}
          {/* CARD 1: GROUP EXPENSE SUMMARY */}
          <View style={styles.card}>
            <View style={styles.summaryTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.overlineLabel}>{isLoading ? "Đang tải…" : "ĐÃ CHI"}</Text>
                <Text style={styles.spentAmountText}>
                  {money(totalSpent)}
                </Text>
                <Text style={styles.budgetText}>
                  / {money(totalBudget)}
                </Text>
                <Text style={styles.budgetText}>
                  {totalSpent > totalBudget ? 'Vượt ' + money(totalSpent - totalBudget) : 'Còn ' + money(remainingBudget)}
                </Text>
                <Badge label={budgetBadge.label} variant={budgetBadge.variant} style={{ marginTop: 6 }} />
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
                    backgroundColor: budgetStatusColor || palette.teal[700],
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
            {!isLoading && <SpendingBreakdown expenses={expenses} />}
            {expenses.length > 0 && <Text style={styles.dailyScheduleTitle}>Khoản chi ({expenses.length})</Text>}
            <View style={styles.expensesList}>
              {expenses.map((item) => (
                <View key={item.id} style={styles.receipt}>
                  <View style={styles.expenseItemRow}>
                    <View style={styles.expenseLeft}>
                      {renderMonochromeCategoryIcon(item.category)}
                      <Text style={[styles.expenseNameText, { flex: 1 }]}>{item.merchantName}</Text>
                    </View>
                    <Text style={styles.expenseAmountText}>{money(item.amount)}</Text>
                  </View>
                  <View style={styles.actions}>
                    <Text style={[styles.budgetText, { flex: 1 }]}>{displayDate(item.date)} · {categories[item.category]} · {item.splitMemberUids.length} người</Text>
                    <TouchableOpacity disabled={busy || isSaving} style={styles.action} onPress={() => {
                      startManualEntry();
                      navigate('OCR_REVIEW', { manual: true, editId: item.id });
                    }}>
                      <Text style={styles.dayHeaderTeal}>Sửa</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.action} disabled={busy || isSaving} onPress={() => confirmDelete(item)}>
                      <Text style={styles.danger}>Xóa</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* CARD 2: DAILY SCHEDULE */}
          <View style={styles.card}>
            <Text style={styles.dailyScheduleTitle}>Lịch trình</Text>

            {activeTrip.activities.length === 0 && <Text style={styles.activityDesc}>Chưa có hoạt động. Chọn Sửa lịch để thêm.</Text>}
            {activeTrip.activities.map(a => (
              <TouchableOpacity
                key={a.id}
                disabled={busy}
                onPress={() => void updateActivity({ ...a, isCompleted: !a.isCompleted }).catch(() => undefined)}
                style={styles.scheduleSection}
              >
                <View style={styles.scheduleHeaderRow}>
                  {a.isCompleted ? (
                    <CheckCircleIcon size={15} color={palette.teal[700]} />
                  ) : (
                    <CircleOutlineIcon size={15} color={palette.slate[400]} />
                  )}
                  <Text style={styles.dayHeaderTeal}>
                    Ngày {a.dayIndex} · {displayTime(a.time)}
                    {typeof a.estimatedCost === 'number' && a.estimatedCost > 0 ? ` · ${money(a.estimatedCost)}` : ''}
                  </Text>
                </View>
                <Text style={[styles.activityDesc, a.isCompleted && styles.activityCompleted]}>
                  {a.title}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {uid === activeTrip.creatorUid && (
            <TouchableOpacity style={styles.action} disabled={busy || isSaving} onPress={() => confirmDelete()}>
              <Text style={styles.danger}>Xóa chuyến đi</Text>
            </TouchableOpacity>
          )}
        </View>
        </>}
      </ScrollView>

      {/* BOTTOM NAV BAR WITH ACTIVE TRIPS */}
      <TripMembersModal visible={membersVisible} onClose={() => setMembersVisible(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  receipt: { borderTopWidth: 1, borderTopColor: palette.slate[200], paddingTop: 12 },
  actions: { flexDirection: 'row', alignItems: 'center' },
  action: { padding: 12, alignItems: 'center' },
  danger: { fontWeight: '700', fontSize: 13, color: '#B91C1C' },
  screenContainer: {
    flex: 1,
    backgroundColor: palette.common.white,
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
    gap: 8,
  },
  heroLeftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  blurPillBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
  },
  blurPillText: {
    color: palette.common.white,
    fontSize: 12,
    fontWeight: '700',
  },
  tealPillBtn: {
    backgroundColor: palette.teal[700], // Teal
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    ...shadows.sm,
  },
  tealPillText: {
    color: palette.common.white,
    fontSize: 12,
    fontWeight: '700',
  },
  heroBottomContent: {
    paddingBottom: 4,
  },
  heroTitle: {
    color: palette.common.white,
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
  },
  heroSubtitle: {
    color: palette.slate[200],
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  contentPadding: {
    padding: 16,
    gap: 16,
  },
  card: {
    backgroundColor: palette.common.white,
    borderWidth: 1,
    borderColor: palette.slate[100],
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
    fontSize: 12,
    fontWeight: '800',
    color: palette.slate[500],
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  spentAmountText: {
    fontSize: 20,
    fontWeight: '800',
    color: palette.slate[900],
    marginTop: 2,
  },
  budgetText: {
    fontSize: 12,
    color: palette.slate[500],
    marginTop: 1,
  },
  coralScanBtn: {
    backgroundColor: palette.coral[800],
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    ...shadows.sm,
  },
  coralScanBtnText: {
    color: palette.common.white,
    fontSize: typography.fontSizes.sm,
    fontWeight: '800',
  },
  progressBarTrack: {
    width: '100%',
    height: 6,
    backgroundColor: palette.slate[100],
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
    borderTopColor: palette.slate[50],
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
    fontSize: typography.fontSizes.base,
    fontWeight: '700',
    color: palette.slate[800],
  },
  expenseAmountText: {
    fontSize: typography.fontSizes.base,
    fontWeight: '800',
    color: palette.slate[900],
  },
  ocrAmountHighlight: {
    color: palette.teal[700],
  },
  dailyScheduleTitle: {
    fontSize: typography.fontSizes.md,
    fontWeight: '800',
    color: palette.slate[900],
  },
  scheduleSection: {
    gap: 4,
  },
  scheduleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dayHeaderTeal: {
    fontSize: 12,
    fontWeight: '800',
    color: palette.teal[700],
    letterSpacing: 0.5,
  },
  dayHeaderCoral: {
    fontSize: 12,
    fontWeight: '800',
    color: palette.coral[800],
    letterSpacing: 0.5,
  },
  activityDesc: {
    fontSize: typography.fontSizes.base,
    color: palette.slate[700],
    fontWeight: '500',
  },
  activityCompleted: {
    textDecorationLine: 'line-through',
    color: palette.slate[400],
  },
});
