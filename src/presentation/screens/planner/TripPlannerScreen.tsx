import { FormHeader } from '@/presentation/components/common/FormHeader';
import {
  displayError,
  displayDate,
  displayTime,
  formatVndInput,
  parseVndInput,
} from '@/core/utils/display';
import { tripDate } from '@/domain/usecases/trip/tripDates';
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { palette, typography, radii, spacing } from '@/core/theme';
import {
  Card,
  Button,
  Input,
  DatePickerField,
  DestinationAutocomplete,
} from '@/presentation/components/common';
import { useTripStore } from '@/presentation/stores/tripStore';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';
import { Activity } from '@/domain/entities/activity';
import { plannerDraft } from './plannerDraft';

function resolvePlannerError(error: unknown, fallback: string): string {
  const mapped = displayError(error, '');
  if (mapped) return mapped;
  if (error instanceof Error) {
    const msg = error.message.trim();
    if (
      msg &&
      /Gemini|EXPO_PUBLIC_GEMINI_API_KEY|ngân sách|điểm đến|đăng nhập|chuyến đi|hợp lệ/i.test(msg)
    ) {
      return msg;
    }
  }
  return fallback;
}

export const TripPlannerScreen: React.FC = () => {
  const { goBack, navigate, params } = useAppNavigation();
  const {
    activeTrip: current,
    selectedDayIndex,
    setSelectedDayIndex,
    addActivity,
    updateActivity,
    removeActivity,
    savePlan,
    isLoading,
  } = useTripStore();
  const [draft] = useState(() => plannerDraft(params, current));
  const { editId } = draft;
  const activeTrip = current?.id === editId ? current : null;
  const [newActivityTitle, setNewActivityTitle] = useState('');
  const [newActivityTime, setNewActivityTime] = useState('09:00');
  const [newActivityLocation, setNewActivityLocation] = useState('');
  const [newActivityCost, setNewActivityCost] = useState('');
  const [draftActivities, setDraftActivities] = useState<Activity[]>([]);
  const [tripTitle, setTripTitle] = useState(draft.title);
  const [destinations, setDestinations] = useState<string[]>(() =>
    Array.from(
      new Set(
        draft.destination
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      )
    )
  );
  const [days, setDays] = useState(
    activeTrip
      ? String(
          Math.max(
            1,
            Math.round(
              (tripDate(activeTrip.endDate).getTime() - tripDate(activeTrip.startDate).getTime()) /
                86400000
            ) + 1
          )
        )
      : '3'
  );
  const [budget, setBudget] = useState(() => formatVndInput(activeTrip?.budgetTotal ?? 3000000));
  const [startDate, setStartDate] = useState(displayDate(activeTrip?.startDate ?? new Date()));
  const [preferences, setPreferences] = useState('Ẩm thực địa phương, văn hóa và thiên nhiên');
  const [plannerError, setPlannerError] = useState('');
  const [retryAI, setRetryAI] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [editingActivityTitle, setEditingActivityTitle] = useState('');
  const [editingActivityTime, setEditingActivityTime] = useState('09:00');
  const [editingActivityCost, setEditingActivityCost] = useState('');

  const currentActivities = activeTrip ? activeTrip.activities : draftActivities;
  const totalEstimated = currentActivities.reduce((sum, a) => sum + (a.estimatedCost ?? 0), 0);
  const numericBudget = parseVndInput(budget);

  const handleAddActivity = async () => {
    if (!newActivityTitle.trim()) return;
    const parsedCost = parseVndInput(newActivityCost);
    const normalizedTime = /^\d{1,2}:\d{2}$/.test(newActivityTime.trim())
      ? newActivityTime.trim().padStart(5, '0')
      : '09:00';
    const activity: Activity = {
      id: 'act_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      tripId: activeTrip?.id ?? '',
      dayIndex: selectedDayIndex,
      time: normalizedTime,
      title: newActivityTitle.trim(),
      locationName: newActivityLocation.trim() || destinations[0] || '',
      estimatedCost: parsedCost,
      isCompleted: false,
    };

    if (!activeTrip) {
      setDraftActivities((prev) => [...prev, activity]);
      setNewActivityTitle('');
      setNewActivityLocation('');
      setNewActivityCost('');
      return;
    }

    try {
      await addActivity(activity);
      setNewActivityTitle('');
      setNewActivityLocation('');
      setNewActivityCost('');
    } catch {
      Alert.alert('Lưu chưa thành công', 'Không thể lưu hoạt động vào chuyến đi.');
    }
  };

  const commitSave = async (withAI: boolean, count: number, amount: number, start: Date) => {
    const end = new Date(start);
    end.setDate(end.getDate() + count - 1);
    setPlannerError('');
    try {
      await savePlan(
        {
          title: tripTitle.trim(),
          destinations,
          budgetTotal: amount,
          startDate: displayDate(start),
          endDate: displayDate(end),
        },
        editId,
        withAI
          ? { days: count, preferences, useAI: true }
          : !editId && draftActivities.length > 0
          ? { draftActivities }
          : undefined
      );
      navigate('TRIP_DETAILS');
    } catch (error) {
      setRetryAI(withAI);
      setPlannerError(resolvePlannerError(error, 'Không lưu được chuyến đi.'));
    }
  };

  const save = async (withAI: boolean) => {
    if (isLoading) return;
    const count = Number(days);
    const amount = parseVndInput(budget);
    const start = tripDate(startDate);
    setRetryAI(false);
    if (
      !tripTitle.trim() ||
      !destinations.length ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 14 ||
      Number.isNaN(start.getTime())
    ) {
      setPlannerError(
        'Kiểm tra tên, điểm đến, ngày khởi hành (ngày/tháng/năm), số ngày (1–14) và ngân sách dương.'
      );
      return;
    }

    const overflowCount = !withAI
      ? currentActivities.filter((a) => a.dayIndex > count).length
      : 0;
    if (overflowCount > 0) {
      Alert.alert(
        'Rút ngắn số ngày chuyến đi?',
        `Có ${overflowCount} hoạt động nằm sau Ngày ${count} sẽ được lược bỏ khi lưu. Bạn muốn tiếp tục?`,
        [
          { text: 'Hủy', style: 'cancel' },
          {
            text: 'Tiếp tục lưu',
            style: 'destructive',
            onPress: () => void commitSave(false, count, amount, start),
          },
        ]
      );
      return;
    }
    await commitSave(withAI, count, amount, start);
  };

  const handleEditActivity = async (activity: Activity) => {
    if (editingActivityId === activity.id) {
      if (!editingActivityTitle.trim()) return;
      const parsedCost = parseVndInput(editingActivityCost);
      const normalizedTime = /^\d{1,2}:\d{2}$/.test(editingActivityTime.trim())
        ? editingActivityTime.trim().padStart(5, '0')
        : activity.time;
      const updated: Activity = {
        ...activity,
        title: editingActivityTitle.trim(),
        time: normalizedTime,
        estimatedCost: parsedCost,
      };
      if (!activeTrip) {
        setDraftActivities((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
        setEditingActivityId(null);
        setEditingActivityTitle('');
        return;
      }
      try {
        await updateActivity(updated);
        setEditingActivityId(null);
        setEditingActivityTitle('');
      } catch {
        Alert.alert('Lưu chưa thành công', 'Không thể cập nhật hoạt động.');
      }
      return;
    }
    setEditingActivityId(activity.id);
    setEditingActivityTitle(activity.title);
    setEditingActivityTime(activity.time);
    setEditingActivityCost(formatVndInput(activity.estimatedCost ?? 0));
  };

  const visibleDayCount = Math.max(
    Math.min(Number(days) || 1, 14),
    ...currentActivities.map((activity) => activity.dayIndex),
    1
  );

  return (
    <View style={styles.container}>
      <FormHeader onBack={goBack} title={editId ? 'Sửa chuyến đi' : 'Tạo chuyến đi'} />

      <View style={styles.scroll}>
        {/* Trip Meta Card */}
        <Card style={styles.metaCard}>
          {!editId && (
            <Text style={styles.helperText}>
              Bản nháp chuyến mới. Chuyến đang mở sẽ được giữ nguyên.
            </Text>
          )}
          <Input
            label="TÊN CHUYẾN ĐI"
            value={tripTitle}
            onChangeText={setTripTitle}
            placeholder="Chuyến đi mùa hè"
          />

          <DestinationAutocomplete
            label="ĐIỂM ĐẾN (tìm trên bản đồ, chọn nhiều điểm)"
            placeholder="Nhập tên thành phố / địa điểm…"
            multiple
            values={destinations}
            onChangeValues={setDestinations}
          />

          <DatePickerField
            label="NGÀY BẮT ĐẦU"
            value={startDate}
            onChange={setStartDate}
            placeholder="Chọn ngày bắt đầu"
          />

          <View style={styles.rowGrid}>
            <View style={styles.gridBox}>
              <Input
                label="SỐ NGÀY"
                value={days}
                onChangeText={(text) => setDays(text.replace(/[^\d]/g, ''))}
                keyboardType="number-pad"
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
            <View style={styles.gridBox}>
              <Input
                label="NGÂN SÁCH (₫)"
                value={budget}
                onChangeText={(text) => setBudget(formatVndInput(text))}
                keyboardType="number-pad"
                placeholder="3.000.000"
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
          </View>

          <Input
            label="SỞ THÍCH"
            value={preferences}
            onChangeText={setPreferences}
            multiline
            placeholder="Ẩm thực, thiên nhiên..."
          />
          <Button
            title={retryAI ? 'Thử lại với AI' : 'Tạo lịch trình với AI'}
            variant="primary"
            isLoading={isLoading}
            onPress={() => void save(true)}
          />
          {plannerError ? (
            <Text style={styles.errorText}>{plannerError}</Text>
          ) : (
            <Text style={styles.helperText}>
              AI Gemini sẽ tạo lịch trình cho các điểm đến đã chọn.
              {editId ? ' Lịch mới sẽ thay thế các hoạt động hiện tại.' : ''}
            </Text>
          )}
        </Card>

        {/* Day Selector (hoạt động cho cả chuyến mới lẫn chuyến đang sửa) */}
        <View style={styles.daySelector}>
          {Array.from({ length: visibleDayCount }, (_, index) => index + 1).map((day) => (
            <TouchableOpacity
              key={day}
              onPress={() => setSelectedDayIndex(day)}
              style={[styles.dayButton, selectedDayIndex === day && styles.dayButtonActive]}
            >
              <Text
                style={[
                  styles.dayButtonText,
                  selectedDayIndex === day && styles.dayButtonTextActive,
                ]}
              >
                Ngày {day}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Day Activities */}
        <Card style={styles.activitiesCard}>
          <Text style={styles.sectionTitle}>Lịch trình ngày {selectedDayIndex}</Text>
          {totalEstimated > 0 && (
            <Text
              style={
                numericBudget > 0 && totalEstimated > numericBudget
                  ? styles.warningText
                  : styles.helperText
              }
            >
              Tổng chi phí dự kiến: {formatVndInput(totalEstimated)} ₫
              {numericBudget > 0 && totalEstimated > numericBudget
                ? ` (vượt ngân sách ${formatVndInput(numericBudget)} ₫)`
                : ''}
            </Text>
          )}
          {currentActivities
            .filter((a) => a.dayIndex === selectedDayIndex)
            .map((act) => (
              <View key={act.id} style={styles.activityItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.activityTime}>
                    {displayTime(act.time)} · {act.locationName || destinations[0] || ''}
                  </Text>
                  {editingActivityId === act.id ? (
                    <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                      <Input
                        value={editingActivityTitle}
                        onChangeText={setEditingActivityTitle}
                        placeholder="Tên hoạt động"
                        containerStyle={{ marginBottom: 0 }}
                      />
                      <View style={styles.rowGrid}>
                        <View style={styles.gridBox}>
                          <Input
                            value={editingActivityTime}
                            onChangeText={setEditingActivityTime}
                            placeholder="09:00"
                            containerStyle={{ marginBottom: 0 }}
                          />
                        </View>
                        <View style={styles.gridBox}>
                          <Input
                            value={editingActivityCost}
                            onChangeText={(text) => setEditingActivityCost(formatVndInput(text))}
                            keyboardType="number-pad"
                            placeholder="Chi phí (₫)"
                            containerStyle={{ marginBottom: 0 }}
                          />
                        </View>
                      </View>
                    </View>
                  ) : (
                    <Text style={styles.activityTitle}>{act.title}</Text>
                  )}
                  {typeof act.estimatedCost === 'number' && act.estimatedCost > 0 && (
                    <Text style={styles.activityCost}>
                      {formatVndInput(act.estimatedCost)} ₫
                    </Text>
                  )}
                </View>
                <View style={styles.activityActions}>
                  <TouchableOpacity onPress={() => void handleEditActivity(act)}>
                    <Text style={styles.activityAction}>
                      {editingActivityId === act.id ? 'Lưu' : 'Sửa'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() =>
                      Alert.alert('Xóa hoạt động?', act.title, [
                        { text: 'Hủy', style: 'cancel' },
                        {
                          text: 'Xóa',
                          style: 'destructive',
                          onPress: async () => {
                            if (!activeTrip) {
                              setDraftActivities((prev) =>
                                prev.filter((item) => item.id !== act.id)
                              );
                              return;
                            }
                            try {
                              await removeActivity(act.id);
                            } catch {
                              Alert.alert('Không thể xóa hoạt động.');
                            }
                          },
                        },
                      ])
                    }
                  >
                    <Text style={styles.removeAction}>Xóa</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}

          <Input
            placeholder="Nhập tên hoạt động"
            value={newActivityTitle}
            onChangeText={setNewActivityTitle}
            containerStyle={{ marginTop: spacing.md }}
          />
          <View style={styles.rowGrid}>
            <View style={styles.gridBox}>
              <Input
                label="GIỜ (HH:MM)"
                placeholder="09:00"
                value={newActivityTime}
                onChangeText={setNewActivityTime}
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
            <View style={styles.gridBox}>
              <Input
                label="CHI PHÍ DỰ KIẾN (₫)"
                placeholder="100.000"
                value={newActivityCost}
                onChangeText={(text) => setNewActivityCost(formatVndInput(text))}
                keyboardType="number-pad"
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
          </View>
          <DestinationAutocomplete
            label="ĐỊA ĐIỂM (tùy chọn)"
            placeholder={destinations[0] || 'Tìm kiếm địa điểm cụ thể'}
            multiple={false}
            value={newActivityLocation}
            onChangeText={setNewActivityLocation}
          />
          <Button
            title="+ Thêm hoạt động"
            variant="outline"
            size="sm"
            onPress={() => void handleAddActivity()}
          />
        </Card>
        <Button
          title={isLoading ? 'Đang lưu…' : 'Lưu và mở chuyến đi'}
          variant="secondary"
          size="lg"
          onPress={() => void save(false)}
          style={{ marginTop: spacing.base }}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.base,
    paddingBottom: 24,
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
    marginBottom: spacing.xs,
  },
  warningText: {
    color: '#B45309',
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    marginBottom: spacing.xs,
  },
  scroll: {
    gap: spacing.base,
  },
  metaCard: {
    backgroundColor: palette.common.white,
  },
  rowGrid: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.base,
  },
  gridBox: {
    flexGrow: 1,
    flexBasis: 125,
  },
  daySelector: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  dayButton: {
    minWidth: 76,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    backgroundColor: palette.slate[200],
    borderRadius: radii.md,
    alignItems: 'center',
  },
  dayButtonActive: {
    backgroundColor: palette.teal[700],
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
