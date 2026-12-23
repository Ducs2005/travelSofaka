import React from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { palette, typography, radii, spacing, shadows } from '@/core/theme';
import { Badge, Button, Card } from '@/presentation/components/common';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';
import { useTripStore } from '@/presentation/stores/tripStore';
import { destinations, normalizeSearch } from './destinations';

export const DestinationDetailsScreen: React.FC = () => {
  const { params, goBack, navigate } = useAppNavigation();
  const { activeTrip, updateTrip, saveActiveTrip } = useTripStore();

  const place = destinations.find(item => item.id === params.id)
    ?? destinations.find(item => normalizeSearch(item.title) === normalizeSearch(params.title ?? ''));
  const title = place?.title ?? params.title;
  const image = place?.image ?? params.image;

  const handleAddToTrip = async () => {
    if (!activeTrip) {
      Alert.alert('Chưa có chuyến đi', 'Hãy tạo hoặc mở một chuyến đi trước.');
      return;
    }

    const alreadyAdded = activeTrip.destinations.some(
      (destination) => normalizeSearch(destination) === normalizeSearch(title),
    );
    if (!alreadyAdded) {
      updateTrip({ destinations: [...activeTrip.destinations, title] });
    }

    try {
      await saveActiveTrip();
      navigate('TRIP_PLANNER');
    } catch {
      if (!alreadyAdded) updateTrip({ destinations: activeTrip.destinations });
      Alert.alert('Thêm chưa thành công', 'Không thể lưu điểm đến vào chuyến đi. Vui lòng thử lại.');
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Top Hero Image */}
        <View style={styles.heroWrapper}>
          <Image source={{ uri: image }} style={styles.heroImage} />
          
          {/* Top Actions */}
          <View style={styles.topNav}>
            <TouchableOpacity style={styles.circleBtn} onPress={goBack}>
              <Text style={styles.backArrow}>←</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.circleBtn, { backgroundColor: palette.coral[500] }]}>
              <Text style={{ color: palette.common.white }}>♥</Text>
            </TouchableOpacity>
          </View>

          {/* Hero Content */}
          <View style={styles.heroOverlay}>
            {place && <Badge label={place.region.toUpperCase()} variant="coral" style={{ marginBottom: 4 }} />}
            <Text style={styles.heroTitle}>{title}</Text>
            {place && <Text style={styles.heroSubtitle}>{place.subtitle}</Text>}
          </View>
        </View>

        {place && (
          <>
            {/* Info Grid */}
            <View style={styles.infoGrid}>
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>EST. BUDGET</Text>
                <Text style={[styles.infoVal, { color: palette.teal[600] }]}>{place.price}</Text>
              </View>
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>RATING</Text>
                <Text style={[styles.infoVal, { color: palette.amber[500] }]}>{place.rating}</Text>
              </View>
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>DURATION</Text>
                <Text style={styles.infoVal}>{place.duration}</Text>
              </View>
            </View>

            {/* About Section */}
            <Card style={styles.sectionCard}>
              <Text style={styles.sectionHeader}>About Destination</Text>
              <Text style={styles.bodyText}>{place.about}</Text>
            </Card>
          </>
        )}
      </ScrollView>

      {/* Sticky Bottom Action Bar */}
      <View style={styles.bottomBar}>
        {activeTrip && (
          <Button
            title="+ Add to Trip"
            variant="outline"
            size="sm"
            fullWidth={false}
            onPress={handleAddToTrip}
          />
        )}
        <Button
          title="Plan trip →"
          variant="secondary"
          size="sm"
          fullWidth={false}
          onPress={() => navigate('TRIP_PLANNER', { destinationTitle: title })}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.slate[50],
  },
  scroll: {
    paddingBottom: 90,
  },
  heroWrapper: {
    height: 260,
    position: 'relative',
    backgroundColor: palette.teal[900],
    borderRadius: radii['2xl'],
    overflow: 'hidden',
    marginBottom: spacing.base,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  topNav: {
    position: 'absolute',
    top: spacing.base,
    left: spacing.base,
    right: spacing.base,
    flexDirection: 'row',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.full,
    backgroundColor: palette.common.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  backArrow: {
    fontSize: 18,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[900],
  },
  heroOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: spacing.base,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
  },
  heroTitle: {
    fontSize: typography.fontSizes.xl,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.common.white,
  },
  heroSubtitle: {
    fontSize: typography.fontSizes.xs,
    color: palette.slate[200],
    marginTop: 2,
  },
  infoGrid: {
    flexDirection: 'row',
    backgroundColor: palette.common.white,
    borderRadius: radii.lg,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: palette.slate[100],
    marginBottom: spacing.base,
  },
  infoCol: {
    flex: 1,
    alignItems: 'center',
  },
  infoLabel: {
    fontSize: typography.fontSizes['2xs'],
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[400],
    marginBottom: 2,
  },
  infoVal: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.slate[800],
  },
  sectionCard: {
    backgroundColor: palette.common.white,
    marginBottom: spacing.base,
  },
  sectionHeader: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[900],
    marginBottom: spacing.xs,
  },
  bodyText: {
    fontSize: typography.fontSizes.xs,
    color: palette.slate[600],
    lineHeight: typography.lineHeights.base,
  },
  bottomBar: {
    flexWrap: 'wrap',
    gap: spacing.sm,
    backgroundColor: palette.common.white,
    borderTopWidth: 1,
    borderTopColor: palette.slate[100],
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.base,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: radii.lg,
  },
});
