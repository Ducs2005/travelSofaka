import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity } from 'react-native';
import { palette, typography, radii, spacing } from '@/core/theme';
import { Card, Badge, Input } from '@/presentation/components/common';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';
import { categories, Category, filterDestinations } from './destinations';

export const ExploreScreen: React.FC = () => {
  const { navigate } = useAppNavigation();
  const [selectedCategory, setSelectedCategory] = useState<Category>('All');
  const [query, setQuery] = useState('');
  const results = filterDestinations(query, selectedCategory);
  const clearFilters = () => {
    setQuery('');
    setSelectedCategory('All');
  };

  return (
    <View style={styles.container}>
      <Card style={styles.searchCard}>
        <Text style={styles.headerTitle}>Explore Vietnam 🇻🇳</Text>
        <Input
          accessibilityLabel="Search destinations by name or region"
          placeholder="Search by name or region"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
        />

        {/* Category Pills */}
        <View style={styles.categoryRow}>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedCategory === cat }}
              onPress={() => setSelectedCategory(cat)}
              style={[
                styles.categoryPill,
                selectedCategory === cat && styles.categoryPillActive,
              ]}
            >
              <Text
                style={[
                  styles.categoryText,
                  selectedCategory === cat && styles.categoryTextActive,
                ]}
              >
                {cat === 'Beaches' ? '🏖️ Beaches' : cat === 'Mountains' ? '⛰️ Mountains' : cat}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {(query.length > 0 || selectedCategory !== 'All') && (
          <View style={styles.summary}>
            <Text accessibilityLiveRegion="polite" style={styles.categoryText}>
              {results.length === 1 ? '1 destination' : results.length + ' destinations'}
            </Text>
            <TouchableOpacity accessibilityRole="button" onPress={clearFilters} hitSlop={8}>
              <Text style={styles.clear}>Clear filters</Text>
            </TouchableOpacity>
          </View>
        )}
      </Card>

      {results.length === 0 && (
        <Card>
          <Text style={styles.headerTitle}>No destinations found</Text>
          <Text style={styles.destSubtitle}>Try another name or region, or clear the filters.</Text>
        </Card>
      )}
      {results.map((item) => (
        <TouchableOpacity
          key={item.id}
          activeOpacity={0.88}
          onPress={() => navigate('DESTINATION_DETAILS', item)}
        >
          <Card padding="none" style={styles.destCard}>
            <View style={styles.imageWrapper}>
              <Image source={{ uri: item.image }} style={styles.destImage} />
              <Badge label={item.price} variant="teal" style={styles.priceBadge} />
            </View>
            <View style={styles.cardInfo}>
              <View style={{ flex: 1 }}>
                <Text style={styles.destTitle}>{item.title}</Text>
                <Text style={styles.destSubtitle}>{item.subtitle}</Text>
              </View>
              <Text style={styles.ratingText}>{item.rating.split(' ')[0]} {item.rating.split(' ')[1]}</Text>
            </View>
          </Card>
        </TouchableOpacity>
      ))}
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
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radii.full,
    backgroundColor: palette.slate[100],
  },
  categoryPillActive: {
    backgroundColor: palette.teal[600],
  },
  categoryText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[600],
  },
  categoryTextActive: {
    color: palette.common.white,
  },
  destCard: {
    backgroundColor: palette.common.white,
  },
  imageWrapper: {
    height: 140,
    width: '100%',
    position: 'relative',
  },
  destImage: {
    width: '100%',
    height: '100%',
  },
  priceBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
  },
  cardInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.base,
  },
  destTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.slate[900],
  },
  destSubtitle: {
    fontSize: typography.fontSizes['2xs'],
    color: palette.slate[500],
    marginTop: 2,
  },
  ratingText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.amber[500],
  },
});
