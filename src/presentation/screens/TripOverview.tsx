import { palette } from '@/core/theme';
import { displayDate } from '@/core/utils/display';
import { CheckIcon } from '@/presentation/components/common/MonochromeIcons';
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { tripDate, tripStatus } from '@/domain/usecases/trip/tripDates';
import { CalculateBudgetUseCase } from '@/domain/usecases/expense/CalculateBudgetUseCase';
import type { ExpenseItem, ExpenseCategory } from '@/domain/entities/expense';
import { useTripStore } from '../stores/tripStore';
import { useAuthStore } from '../stores/authStore';

export const money = (amount: number) => amount.toLocaleString('vi-VN') + ' ₫';
export const categories: Record<ExpenseCategory, string> = {
  FOOD: 'Ăn uống', ACCOMMODATION: 'Lưu trú', HOMESTAY: 'Homestay',
  TRANSPORT: 'Di chuyển', ENTERTAINMENT: 'Giải trí', OTHER: 'Khác',
};

export function TripPicker({ createTrip }: { createTrip: () => void }) {
  const { activeTrip, trips, selectTrip, isLoading } = useTripStore();
  const [filter, setFilter] = useState('Tất cả');
  const groups = ['Tất cả', 'Đang đi', 'Sắp đi', 'Đã kết thúc'];
  const visible = trips.filter(t => filter === 'Tất cả' || tripStatus(t) === filter);
  if (filter !== 'Tất cả') visible.sort((a, b) =>
    (tripDate(a.startDate).getTime() - tripDate(b.startDate).getTime()) * (filter === 'Đã kết thúc' ? -1 : 1));
  return (
    <View style={s.section}>
      <View style={s.row}>
        <Text style={s.heading}>Chuyến đi ({trips.length})</Text>
        <TouchableOpacity disabled={isLoading} onPress={createTrip} style={s.action}>
          <Text style={s.teal}>+ Tạo mới</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail}>
        {groups.map(group => (
          <TouchableOpacity key={group} onPress={() => setFilter(group)}
            accessibilityState={{ selected: filter === group }}
            style={[s.action, filter === group && s.active]}>
            <Text style={filter === group ? s.white : s.label}>{group}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      {!visible.length && <Text style={s.muted}>Không có chuyến đi trong nhóm này.</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail}>
        {visible.map(trip => {
          const selected = activeTrip?.id === trip.id;
          return (
            <TouchableOpacity key={trip.id} disabled={isLoading || selected}
              accessibilityState={{ selected }} style={[s.trip, selected && s.selected]}
              onPress={() => void selectTrip(trip.id)}>
              <View style={s.statusRow}>
                {selected ? <CheckIcon size={13} color={palette.teal[700]} /> : null}
                <Text style={s.teal}>{tripStatus(trip)}</Text>
              </View>
              <Text style={s.label} numberOfLines={2}>{trip.title}</Text>
              <Text style={s.muted}>{displayDate(trip.startDate)} · {money(trip.spentTotal)}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const budget = new CalculateBudgetUseCase();
export function SpendingBreakdown({ expenses }: { expenses: ExpenseItem[] }) {
  const uid = useAuthStore(state => state.user?.uid);
  const memberLabels = useTripStore(state => state.memberLabels);
  const { categoryBreakdown, memberSplitSummary, totalSpent } = budget.execute(0, expenses);
  const rows = Object.entries(categoryBreakdown).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
  if (!totalSpent) return <Text style={s.muted}>Chưa có khoản chi nào cho chuyến này.</Text>;
  return (
    <View style={s.section}>
      <Text style={s.heading}>Chi theo danh mục</Text>
      {rows.map(([key, value]) => {
        const percent = value / totalSpent * 100;
        return (
          <View key={key}>
            <View style={s.row}>
              <Text style={s.label}>{categories[key as ExpenseCategory]} · {Math.round(percent)}%</Text>
              <Text style={s.label}>{money(value)}</Text>
            </View>
            <View style={s.track}><View style={[s.fill, { width: `${percent}%` }]} /></View>
          </View>
        );
      })}
      <Text style={s.heading}>Phần chi của từng người</Text>
      {Object.entries(memberSplitSummary).map(([member, value]) => (
        <View style={s.row} key={member}>
          <Text style={[s.label, s.member]} selectable>
            {member === uid ? 'Bạn' : memberLabels[member] || member}
          </Text>
          <Text style={s.teal}>{money(value)}</Text>
        </View>
      ))}
      <Text style={s.muted}>Mỗi khoản chia đều cho người được chọn. Số đồng dư được chia theo thứ tự chọn.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  section: { gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  rail: { gap: 8 },
  trip: { padding: 12, borderRadius: 14, borderWidth: 1, borderColor: palette.slate[200], maxWidth: 230, gap: 4 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  selected: { backgroundColor: palette.teal[50], borderColor: palette.teal[700] },
  action: { paddingHorizontal: 12, paddingVertical: 10, backgroundColor: palette.slate[100], borderRadius: 18 },
  active: { backgroundColor: palette.teal[700] },
  heading: { fontSize: 15, fontWeight: '800', color: palette.slate[900] },
  label: { fontSize: 13, fontWeight: '600', color: palette.slate[700] },
  member: { flexShrink: 1 },
  teal: { color: palette.teal[700], fontSize: 13, fontWeight: '700' },
  white: { color: 'white', fontSize: 13, fontWeight: '700' },
  muted: { color: '#526278', fontSize: 12, lineHeight: 18 },
  track: { height: 7, borderRadius: 4, backgroundColor: palette.slate[200], marginTop: 6 },
  fill: { height: 7, borderRadius: 4, backgroundColor: palette.teal[700] },
});
