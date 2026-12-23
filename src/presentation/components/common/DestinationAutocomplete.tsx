import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { palette, radii, shadows, spacing, typography } from '@/core/theme';
import {
  MapPlaceSuggestion,
  searchMapPlaces,
} from '@/data/datasources/remote/map/placeSearch';
import { PinIcon, CloseIcon } from './MonochromeIcons';

export interface DestinationAutocompleteProps {
  label?: string;
  placeholder?: string;
  /** Chế độ nhiều điểm đến (dùng cho TripPlanner) */
  multiple?: boolean;
  /** Dùng khi multiple = true */
  values?: string[];
  onChangeValues?: (next: string[]) => void;
  /** Dùng khi multiple = false */
  value?: string;
  onChangeText?: (next: string) => void;
  containerStyle?: ViewStyle;
}

export const DestinationAutocomplete: React.FC<DestinationAutocompleteProps> = ({
  label,
  placeholder = 'Tìm kiếm điểm đến trên bản đồ…',
  multiple = false,
  values = [],
  onChangeValues,
  value = '',
  onChangeText,
  containerStyle,
}) => {
  const [query, setQuery] = useState(multiple ? '' : value);
  const [suggestions, setSuggestions] = useState<MapPlaceSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const skipNextFetchRef = useRef(false);

  // Đồng bộ khi parent cập nhật value (single mode)
  useEffect(() => {
    if (!multiple && value !== query) {
      skipNextFetchRef.current = true;
      setQuery(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, multiple]);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    setIsSearching(true);

    const timer = setTimeout(() => {
      void searchMapPlaces(trimmed, controller.signal)
        .then((results) => {
          if (!controller.signal.aborted) {
            setSuggestions(results);
            setDropdownOpen(true);
            setIsSearching(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setIsSearching(false);
          }
        });
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const addDestination = (name: string) => {
    const cleaned = name.trim();
    if (!cleaned) return;
    if (multiple) {
      const exists = values.some((item) => item.toLowerCase() === cleaned.toLowerCase());
      if (!exists) {
        onChangeValues?.([...values, cleaned]);
      }
      skipNextFetchRef.current = true;
      setQuery('');
      setSuggestions([]);
      setDropdownOpen(false);
    } else {
      skipNextFetchRef.current = true;
      setQuery(cleaned);
      onChangeText?.(cleaned);
      setSuggestions([]);
      setDropdownOpen(false);
    }
  };

  const removeDestination = (target: string) => {
    if (!multiple) return;
    onChangeValues?.(values.filter((item) => item !== target));
  };

  const handleInputChange = (text: string) => {
    setQuery(text);
    setDropdownOpen(true);
    if (!multiple) {
      onChangeText?.(text);
    }
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel={label || 'Tìm điểm đến'}
          style={styles.input}
          value={query}
          onChangeText={handleInputChange}
          onFocus={() => {
            if (suggestions.length > 0) setDropdownOpen(true);
          }}
          onSubmitEditing={() => {
            if (multiple && query.trim()) addDestination(query);
          }}
          returnKeyType={multiple ? 'done' : 'search'}
          placeholder={placeholder}
          placeholderTextColor={palette.slate[500]}
        />

        {isSearching ? (
          <ActivityIndicator size="small" color={palette.teal[600]} style={styles.spinner} />
        ) : multiple && query.trim().length > 0 ? (
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => addDestination(query)}
            activeOpacity={0.8}
          >
            <Text style={styles.addBtnText}>+ Thêm</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Dropdown gợi ý từ Map API */}
      {dropdownOpen && suggestions.length > 0 ? (
        <View style={styles.dropdown}>
          {suggestions.map((item, idx) => (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.dropdownItem,
                idx < suggestions.length - 1 && styles.dropdownItemBorder,
              ]}
              activeOpacity={0.75}
              onPress={() => addDestination(item.name)}
            >
              <View style={styles.dropdownTextCol}>
                <View style={styles.dropdownNameRow}>
                  <PinIcon size={14} color={palette.teal[700]} />
                  <Text style={styles.dropdownName} numberOfLines={1}>
                    {item.name}
                  </Text>
                </View>
                {item.subtitle ? (
                  <Text style={styles.dropdownSub} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.sourceBadge}>
                {item.source === 'map' ? 'Bản đồ' : 'Gợi ý'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {/* Danh sách nhiều điểm đến đã chọn */}
      {multiple && values.length > 0 ? (
        <View style={styles.chipsRow}>
          {values.map((item) => (
            <View key={item} style={styles.chip}>
              <PinIcon size={12} color={palette.teal[700]} />
              <Text style={styles.chipText}>{item}</Text>
              <TouchableOpacity
                accessibilityLabel={`Xóa điểm đến ${item}`}
                onPress={() => removeDestination(item)}
                hitSlop={6}
              >
                <CloseIcon size={12} color={palette.teal[700]} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: spacing.base,
  },
  label: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.semibold,
    color: palette.slate[600],
    marginBottom: spacing.xs,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.slate[50],
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderRadius: radii.lg,
    paddingHorizontal: spacing.lg,
    minHeight: 46,
    gap: spacing.xs,
  },
  input: {
    flex: 1,
    fontSize: typography.fontSizes.base,
    color: palette.slate[800],
    paddingVertical: spacing.md,
  },
  spinner: {
    marginLeft: spacing.xs,
  },
  addBtn: {
    backgroundColor: palette.teal[700],
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.md,
  },
  addBtnText: {
    color: palette.common.white,
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
  },
  dropdown: {
    marginTop: 4,
    backgroundColor: palette.common.white,
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderRadius: radii.md,
    overflow: 'hidden',
    ...shadows.sm,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    gap: spacing.sm,
  },
  dropdownItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: palette.slate[100],
  },
  dropdownTextCol: {
    flex: 1,
    gap: 2,
  },
  dropdownNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dropdownName: {
    flex: 1,
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[900],
  },
  dropdownSub: {
    fontSize: typography.fontSizes['2xs'],
    color: palette.slate[500],
  },
  sourceBadge: {
    fontSize: 10,
    fontWeight: typography.fontWeights.bold,
    color: palette.teal[700],
    backgroundColor: palette.teal[50],
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.sm,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: palette.teal[50],
    borderWidth: 1,
    borderColor: palette.teal[200],
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  chipText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: palette.teal[700],
  },
  chipRemove: {
    fontSize: 11,
    fontWeight: typography.fontWeights.bold,
    color: palette.teal[700],
  },
});
