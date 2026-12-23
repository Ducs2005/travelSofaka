import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { palette, radii, spacing, typography } from '@/core/theme';
import { displayDate } from '@/core/utils/display';
import { tripDate } from '@/domain/usecases/trip/tripDates';
import { CalendarIcon } from './MonochromeIcons';

export interface DatePickerFieldProps {
  label?: string;
  value: string;
  onChange: (formattedDate: string) => void;
  placeholder?: string;
  rightHeader?: React.ReactNode;
  containerStyle?: ViewStyle;
  compact?: boolean;
  minimumDate?: Date;
  maximumDate?: Date;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateOrToday(value: string): Date {
  if (value.trim()) {
    const parsed = tripDate(value.trim());
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  label,
  value,
  onChange,
  placeholder = 'Chọn ngày (ngày/tháng/năm)',
  rightHeader,
  containerStyle,
  compact = false,
  minimumDate,
  maximumDate,
}) => {
  const [showPicker, setShowPicker] = useState(false);
  const currentDate = useMemo(() => parseDateOrToday(value), [value]);
  const [iosDraft, setIosDraft] = useState<Date>(currentDate);

  const openPicker = () => {
    setIosDraft(currentDate);
    setShowPicker(true);
  };

  const handleAndroidChange = (event: DateTimePickerEvent, selected?: Date) => {
    setShowPicker(false);
    if (event.type === 'set' && selected) {
      onChange(displayDate(selected));
    }
  };

  const handleIosChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (selected) setIosDraft(selected);
  };

  const confirmIos = () => {
    setShowPicker(false);
    onChange(displayDate(iosDraft));
  };

  if (Platform.OS === 'web') {
    const isoValue = value.trim() ? toIsoDate(currentDate) : '';
    return (
      <View style={[styles.container, compact && styles.containerCompact, containerStyle]}>
        {(label || rightHeader) ? (
          <View style={styles.headerRow}>
            {label ? <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text> : <View />}
            {rightHeader}
          </View>
        ) : null}
        <View style={[styles.fieldBox, compact && styles.fieldBoxCompact]}>
          {React.createElement('input', {
            type: 'date',
            value: isoValue,
            onChange: (e: { target?: { value?: string } }) => {
              const next = e?.target?.value ?? '';
              if (!next) {
                onChange('');
                return;
              }
              const parsed = tripDate(next);
              if (!Number.isNaN(parsed.getTime())) {
                onChange(displayDate(parsed));
              }
            },
            style: {
              width: '100%',
              border: 'none',
              outline: 'none',
              background: 'transparent',
              fontSize: compact ? 13 : 14,
              fontWeight: 600,
              color: palette.slate[800],
              fontFamily: 'inherit',
            },
          })}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, compact && styles.containerCompact, containerStyle]}>
      {(label || rightHeader) ? (
        <View style={styles.headerRow}>
          {label ? <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text> : <View />}
          {rightHeader}
        </View>
      ) : null}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${value || placeholder}` : value || placeholder}
        activeOpacity={0.75}
        onPress={openPicker}
        style={[styles.fieldBox, compact && styles.fieldBoxCompact]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.valueText,
            compact && styles.valueTextCompact,
            !value.trim() && styles.placeholderText,
          ]}
        >
          {value.trim() ? displayDate(value) : placeholder}
        </Text>
        <CalendarIcon size={16} color={palette.slate[500]} />
      </TouchableOpacity>

      {showPicker && Platform.OS === 'android' ? (
        <DateTimePicker
          value={currentDate}
          mode="date"
          display="default"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={handleAndroidChange}
        />
      ) : null}

      {showPicker && Platform.OS === 'ios' ? (
        <Modal transparent animationType="fade" onRequestClose={() => setShowPicker(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.iosSheet}>
              <View style={styles.iosHeader}>
                <TouchableOpacity onPress={() => setShowPicker(false)} hitSlop={8}>
                  <Text style={styles.iosCancel}>Hủy</Text>
                </TouchableOpacity>
                <Text style={styles.iosTitle}>{label || 'Chọn ngày'}</Text>
                <TouchableOpacity onPress={confirmIos} hitSlop={8}>
                  <Text style={styles.iosConfirm}>Xong</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={iosDraft}
                mode="date"
                display="spinner"
                locale="vi-VN"
                minimumDate={minimumDate}
                maximumDate={maximumDate}
                onChange={handleIosChange}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: spacing.base,
  },
  containerCompact: {
    marginBottom: 0,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  label: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.semibold,
    color: palette.slate[600],
  },
  labelCompact: {
    fontSize: 12,
    fontWeight: '800',
    color: palette.slate[500],
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: palette.slate[50],
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderRadius: radii.lg,
    paddingHorizontal: spacing.xl,
    minHeight: 46,
    gap: spacing.sm,
  },
  fieldBoxCompact: {
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  valueText: {
    flex: 1,
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.semibold,
    color: palette.slate[800],
  },
  valueTextCompact: {
    fontSize: 12.5,
  },
  placeholderText: {
    color: palette.slate[500],
    fontWeight: typography.fontWeights.regular,
  },
  calendarIcon: {
    fontSize: 15,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  iosSheet: {
    backgroundColor: palette.common.white,
    borderTopLeftRadius: radii['2xl'],
    borderTopRightRadius: radii['2xl'],
    paddingBottom: 24,
  },
  iosHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: palette.slate[100],
  },
  iosTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[900],
  },
  iosCancel: {
    fontSize: typography.fontSizes.sm,
    color: palette.slate[500],
    fontWeight: typography.fontWeights.semibold,
  },
  iosConfirm: {
    fontSize: typography.fontSizes.sm,
    color: palette.teal[700],
    fontWeight: typography.fontWeights.bold,
  },
});
