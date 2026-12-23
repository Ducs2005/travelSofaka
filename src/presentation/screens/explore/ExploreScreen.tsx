import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { palette, typography, radii, spacing } from '@/core/theme';
import { Card, Input } from '@/presentation/components/common';
import { HeartIcon } from '@/presentation/components/common/MonochromeIcons';
import { defaultFilters, usePlaceStore } from '@/presentation/stores/placeStore';
import { categories, labels, exploreResults } from './destinations';
import { LibraryStatus, PlaceCard } from './PlaceCard';

export const ExploreScreen: React.FC = () => {
  const { entries, filters, filter } = usePlaceStore();
  const saved = entries.filter(e => e.savedAt);
  const results = exploreResults(filters, saved);
  const { category, query, cheapest, savedOnly } = filters;

  return (
    <View style={styles.container}>
      <Card style={styles.searchCard}>
        <Text style={styles.headerTitle}>Khám phá Việt Nam</Text>
        <Input
          accessibilityLabel="Tìm địa điểm theo tên hoặc vùng"
          placeholder="Tìm Hội An, miền Bắc, biển…"
          value={query}
          onChangeText={text => filter({ query: text })}
          autoCorrect={false}
        />
        <View style={styles.categoryRow}>
          {categories.map(cat => (
            <TouchableOpacity key={cat} accessibilityRole="button"
              accessibilityState={{ selected: category === cat }}
              onPress={() => filter({ category: cat })}
              style={[styles.categoryPill, category === cat && styles.categoryPillActive]}>
              <Text style={[styles.categoryText, category === cat && styles.categoryTextActive]}>{labels[cat]}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.categoryRow}>
          <TouchableOpacity onPress={() => filter({ savedOnly: !savedOnly })}
            accessibilityState={{ selected: savedOnly }}
            style={[styles.categoryPill, styles.categoryPillRow, savedOnly && styles.categoryPillActive]}>
            <HeartIcon
              size={13}
              filled={savedOnly}
              color={savedOnly ? '#EF4444' : palette.slate[600]}
            />
            <Text style={[styles.categoryText, savedOnly && styles.categoryTextActive]}>Đã lưu ({saved.length})</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => filter({ cheapest: !cheapest })}
            accessibilityState={{ selected: cheapest }}
            style={[styles.categoryPill, cheapest && styles.categoryPillActive]}>
            <Text style={[styles.categoryText, cheapest && styles.categoryTextActive]}>Giá thấp trước ↑</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.summary}>
          <Text accessibilityLiveRegion="polite" style={styles.categoryText}>{results.length} địa điểm</Text>
          {(query || category !== 'All' || cheapest || savedOnly) ? (
            <TouchableOpacity onPress={() => filter(defaultFilters)} hitSlop={8}>
              <Text style={styles.clear}>Xóa bộ lọc</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </Card>
      <LibraryStatus />
      {!results.length && (
        <Card>
          <Text style={styles.headerTitle}>{savedOnly && !saved.length ? 'Chưa lưu địa điểm nào' : 'Không tìm thấy địa điểm'}</Text>
          <Text style={styles.categoryText}>{savedOnly && !saved.length ? 'Xóa bộ lọc rồi nhấn trái tim ở nơi bạn muốn đến.' : 'Thử tên khác hoặc xóa bộ lọc.'}</Text>
        </Card>
      )}
      {results.map(item => <PlaceCard key={item.id} item={item} />)}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.base,
    paddingBottom: 24,
  },
  searchCard: {
    backgroundColor: palette.common.white,
  },
  headerTitle: {
    fontSize: typography.fontSizes.lg,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.slate[900],
    marginBottom: spacing.base,
  },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.base,
  },
  clear: {
    color: palette.teal[700],
    fontWeight: typography.fontWeights.bold,
  },
  categoryRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  categoryPill: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    backgroundColor: palette.slate[100],
  },
  categoryPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  categoryPillActive: {
    backgroundColor: palette.teal[700],
  },
  categoryText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[600],
  },
  categoryTextActive: {
    color: palette.common.white,
  },
});
