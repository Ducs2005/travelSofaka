import { tripDate } from '@/domain/usecases/trip/tripDates';
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { palette, typography, radii, spacing } from '@/core/theme';
import { Card, Badge, Button, Input } from '@/presentation/components/common';
import { useTripStore } from '@/presentation/stores/tripStore';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';
import { Activity } from '@/domain/entities/activity';
import { plannerDraft } from './plannerDraft';

export const TripPlannerScreen: React.FC = () => {
  const { goBack, navigate, params } = useAppNavigation();
  const { activeTrip: current, selectedDayIndex, setSelectedDayIndex, addActivity, updateActivity, removeActivity, savePlan, isLoading } = useTripStore();
  const [draft] = useState(() => plannerDraft(params, current));
  const { editId } = draft;
  const activeTrip = current?.id === editId ? current : null;
  const [newActivityTitle, setNewActivityTitle] = useState('');
  const [tripTitle, setTripTitle] = useState(draft.title);
  const [destination, setDestination] = useState(draft.destination);
  const destinations = Array.from(new Set(destination.split(',').map(item => item.trim()).filter(Boolean)));
  const [days, setDays] = useState(activeTrip
    ? String(Math.max(1, Math.round((tripDate(activeTrip.endDate).getTime() - tripDate(activeTrip.startDate).getTime()) / 86400000) + 1))
    : '3');
  const [budget, setBudget] = useState(String(activeTrip?.budgetTotal ?? 3000000));
  const [startDate, setStartDate] = useState(activeTrip?.startDate ?? new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }));
  const [preferences, setPreferences] = useState('Ẩm thực địa phương, văn hóa và thiên nhiên');
  const [plannerError, setPlannerError] = useState('');
  const [retryAI, setRetryAI] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [editingActivityTitle, setEditingActivityTitle] = useState('');

  const handleAddActivity = async () => {
    if (!newActivityTitle.trim() || !activeTrip) return;
    try {
      await addActivity({
        id: 'act_' + Date.now(),
        tripId: activeTrip.id,
        dayIndex: selectedDayIndex,
        time: '10:00 AM',
        title: newActivityTitle.trim(),
        locationName: activeTrip.destinations[0],
        estimatedCost: 100000,
        isCompleted: false,
      });
      setNewActivityTitle('');
    } catch {
      Alert.alert('Lưu chưa thành công', 'Không thể lưu hoạt động vào chuyến đi.');
    }
  };

  const save = async (withAI: boolean) => {
    if (isLoading) return;
    const count = Number(days);
    const amount = Number(budget.replace(/[\s,]/g, ''));
    const start = tripDate(startDate);
    setRetryAI(false);
    if (!tripTitle.trim() || !destinations.length || !Number.isSafeInteger(amount) || amount <= 0 ||
        !Number.isInteger(count) || count < 1 || count > 14 || Number.isNaN(start.getTime())) {
      setPlannerError('Kiểm tra tên, điểm đến, ngày khởi hành (DD/MM/YYYY), số ngày (1–14) và ngân sách dương.');
      return;
    }
    const end = new Date(start);
    end.setDate(end.getDate() + count - 1);
    const format = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    setPlannerError('');
    try {
      await savePlan({
        title: tripTitle.trim(), destinations, budgetTotal: amount,
        startDate: format(start), endDate: format(end),
      }, editId, withAI ? { days: count, preferences } : undefined);
      navigate('TRIP_DETAILS');
    } catch (error) {
      setRetryAI(withAI);
      setPlannerError(error instanceof Error ? error.message : 'Không lưu được chuyến đi.');
    }
  };

  const handleEditActivity = async (activity: Activity) => {
    if (editingActivityId === activity.id) {
      if (!editingActivityTitle.trim()) return;
      try {
        await updateActivity({ ...activity, title: editingActivityTitle.trim() });
        setEditingActivityId(null);
        setEditingActivityTitle('');
      } catch {
        Alert.alert('Lưu chưa thành công', 'Không thể cập nhật hoạt động.');
      }
      return;
    }
    setEditingActivityId(activity.id);
    setEditingActivityTitle(activity.title);
  };

  const visibleDayCount = Math.max(
    Math.min(Number(days) || 1, 14),
    ...(activeTrip?.activities ?? []).map((activity) => activity.dayIndex),
    1,
  );

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity onPress={goBack}>
          <Text style={styles.backBtnText}>← Quay lại</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{editId ? 'Sửa chuyến đi' : 'Tạo chuyến đi'}</Text>
        <TouchableOpacity disabled={isLoading} onPress={() => void save(false)}>
          <Text style={styles.saveBtnText}>Lưu</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Trip Meta Card */}
        <Card style={styles.metaCard}>
          {!editId && <Text style={styles.helperText}>Bản nháp chuyến mới. Chuyến đang mở sẽ được giữ nguyên.</Text>}
          <Input label="TÊN CHUYẾN ĐI" value={tripTitle} onChangeText={setTripTitle} placeholder="Summer trip" />
          <Input label="ĐIỂM ĐẾN (cách nhau bằng dấu phẩy)" value={destination} onChangeText={setDestination} placeholder="Da Nang, Hoi An" />
          <Input label="NGÀY BẮT ĐẦU" value={startDate} onChangeText={setStartDate} placeholder="DD/MM/YYYY" />

          <View style={styles.rowGrid}>
            <View style={styles.gridBox}>
              <Input label="SỐ NGÀY" value={days} onChangeText={setDays} keyboardType="number-pad" containerStyle={{ marginBottom: 0 }} />
            </View>
            <View style={styles.gridBox}><Input label="NGÂN SÁCH (VND)" value={budget} onChangeText={setBudget} keyboardType="number-pad" containerStyle={{ marginBottom: 0 }} /></View>
          </View>

          <Input label="SỞ THÍCH" value={preferences} onChangeText={setPreferences} multiline placeholder="Ẩm thực, thiên nhiên..." />
          <Button title={retryAI ? 'Thử lại với AI' : 'Tạo lịch trình với AI'} variant="primary" isLoading={isLoading} onPress={() => void save(true)} />
          {plannerError ? <Text style={styles.errorText}>{plannerError}</Text> : <Text style={styles.helperText}>
            AI sẽ tạo lịch cho điểm đến đầu tiên.{editId ? ' Lịch mới sẽ thay thế các hoạt động hiện tại.' : ''}
          </Text>}

          <View style={styles.badgeRow}>
            {destinations.map((item) => <Badge key={item} label={`📍 ${item}`} variant="teal" />)}
          </View>
        </Card>

        {activeTrip && <>
        {/* Day Selector */}
        <View style={styles.daySelector}>
          {Array.from({ length: visibleDayCount }, (_, index) => index + 1).map((day) => (
            <TouchableOpacity
              key={day}
              onPress={() => setSelectedDayIndex(day)}
              style={[
                styles.dayButton,
                selectedDayIndex === day && styles.dayButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.dayButtonText,
                  selectedDayIndex === day && styles.dayButtonTextActive,
                ]}
              >
                Day {day}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Day Activities */}
        <Card style={styles.activitiesCard}>
          <Text style={styles.sectionTitle}>Daily Schedule (Day {selectedDayIndex})</Text>
          {(activeTrip?.activities ?? [])
            .filter((a) => a.dayIndex === selectedDayIndex)
            .map((act) => (
              <View key={act.id} style={styles.activityItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.activityTime}>{act.time} · {act.locationName ?? destination}</Text>
                  {editingActivityId === act.id ? <Input value={editingActivityTitle} onChangeText={setEditingActivityTitle} containerStyle={{ marginTop: spacing.xs, marginBottom: 0 }} /> : <Text style={styles.activityTitle}>{act.title}</Text>}
                  {typeof act.estimatedCost === 'number' && <Text style={styles.activityCost}>{act.estimatedCost.toLocaleString()} VND</Text>}
                </View>
                <View style={styles.activityActions}>
                  <TouchableOpacity onPress={() => void handleEditActivity(act)}><Text style={styles.activityAction}>{editingActivityId === act.id ? 'Save' : 'Edit'}</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => Alert.alert('Xóa hoạt động?', act.title, [
                    { text: 'Hủy', style: 'cancel' },
                    { text: 'Xóa', style: 'destructive', onPress: async () => {
                      try { await removeActivity(act.id); }
                      catch { Alert.alert('Không thể xóa hoạt động.'); }
                    } },
                  ])}><Text style={styles.removeAction}>Xóa</Text></TouchableOpacity>
                </View>
              </View>
            ))}

          <Input
            placeholder="Thêm hoạt động mới vào Day..."
            value={newActivityTitle}
            onChangeText={setNewActivityTitle}
            containerStyle={{ marginTop: spacing.md }}
          />
          <Button
            title="+ Add Activity to Day"
            variant="outline"
            size="sm"
            onPress={handleAddActivity}
          />
        </Card>

        </>}
        <Button
          title={isLoading ? "Đang lưu…" : "Lưu và mở chuyến đi"}
          variant="secondary"
          size="lg"
          onPress={() => void save(false)}
          style={{ marginTop: spacing.base }}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.base,
    paddingBottom: 24,
  },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: palette.common.white,
    padding: spacing.base,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: palette.slate[100],
  },
  backBtnText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[700],
  },
  headerTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.slate[900],
  },
  saveBtnText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: palette.teal[600],
  },
  errorText: {
    color: palette.rose[500],
    fontSize: typography.fontSizes.xs,
    marginTop: spacing.xs,
  },
  helperText: {
    color: palette.slate[500],
    fontSize: typography.fontSizes['2xs'],
    marginTop: spacing.xs,
  },
  scroll: {
    gap: spacing.base,
  },
  metaCard: {
    backgroundColor: palette.common.white,
  },
  rowGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.base,
  },
  gridBox: {
    flex: 1,
    backgroundColor: palette.slate[50],
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderRadius: radii.md,
    padding: spacing.base,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  daySelector: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  dayButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    backgroundColor: palette.slate[200],
    borderRadius: radii.md,
    alignItems: 'center',
  },
  dayButtonActive: {
    backgroundColor: palette.teal[600],
  },
  dayButtonText: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[700],
  },
  dayButtonTextActive: {
    color: palette.common.white,
  },
  activitiesCard: {
    backgroundColor: palette.common.white,
  },
  sectionTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[900],
    marginBottom: spacing.base,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.slate[50],
    borderWidth: 1,
    borderColor: palette.slate[100],
    borderRadius: radii.md,
    padding: spacing.base,
    marginBottom: spacing.sm,
  },
  activityTime: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: palette.teal[700],
  },
  activityTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.semibold,
    color: palette.slate[800],
    marginTop: 2,
  },
  activityCost: {
    fontSize: typography.fontSizes['2xs'],
    color: palette.slate[500],
    marginTop: spacing.xs,
  },
  activityActions: {
    gap: spacing.md,
    alignItems: 'flex-end',
  },
  activityAction: {
    color: palette.teal[700],
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
  },
  removeAction: {
    color: palette.rose[500],
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.semibold,
  },
});
