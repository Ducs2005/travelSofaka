import { DaNangGuide, DaNangTravelInfo } from './DaNangGuide';
import React, { useRef } from 'react';
import { ScrollView, View, Text, StyleSheet, Image, TouchableOpacity, Alert } from 'react-native';
import { palette, typography, radii, spacing, shadows } from '@/core/theme';
import { Badge, Button, Card } from '@/presentation/components/common';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';
import { useTripStore } from '@/presentation/stores/tripStore';
import { labels, resolvePlace } from './destinations';
import { LibraryStatus, SavePlace } from './PlaceCard';
import { PlaceReview } from './PlaceReview';
import { usePlaceStore } from '@/presentation/stores/placeStore';
import { useSocialStore } from '@/presentation/stores/socialStore';
import { appendDestination } from '../planner/plannerDraft';

export const DestinationDetailsScreen: React.FC = () => {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const guideTop = useRef(0);
  const { params, goBack, navigate } = useAppNavigation();
  const { activeTrip, savePlan, isLoading } = useTripStore();

  const uid = usePlaceStore(state => state.uid);
  const posts = useSocialStore(state => state.posts);
  const destination = resolvePlace(params);
  if (!destination) return (
    <Card><Text>Không tìm thấy địa điểm.</Text><Button title="Quay lại" onPress={goBack} /></Card>
  );
  const place = 'dailyBudget' in destination ? destination : undefined;
  const isDaNang = place?.id === 'dest_1';
  const title = place?.name ?? destination.title;
  const { image } = destination;
  const related = posts.filter(post => resolvePlace({ title: post.destinationTag })?.id === destination.id);
  const handleAddToTrip = async () => {
    if (!activeTrip) {
      Alert.alert('Chưa có chuyến đi', 'Hãy tạo hoặc mở một chuyến đi trước.');
      return;
    }

    try {
      const draft = appendDestination(activeTrip, title);
      if (draft) await savePlan(draft, activeTrip.id);
      navigate('TRIP_PLANNER');
    } catch {
      Alert.alert('Thêm chưa thành công', 'Không thể lưu điểm đến vào chuyến đi. Vui lòng thử lại.');
    }
  };

  return (
    <ScrollView ref={scroll} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.scroll}>
        {/* Top Hero Image */}
        <View style={styles.heroWrapper}>
          {!!image && <Image source={{ uri: image }} style={styles.heroImage} />}
          
          {/* Top Actions */}
          <View style={styles.topNav}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Quay lại" style={styles.circleBtn} onPress={goBack}>
              <Text style={styles.backArrow}>←</Text>
            </TouchableOpacity>
            <SavePlace place={destination} />
          </View>

          {!isDaNang && <View style={styles.heroOverlay}>
            {place && <Badge label={place.regionVi.toUpperCase()} variant="coral" style={{ marginBottom: 4 }} />}
            <Text style={styles.heroTitle}>{title}</Text>
            {place && <Text style={styles.heroSubtitle}>{place.subtitle}</Text>}
          </View>}
        </View>

        {isDaNang && place && (
          <View onLayout={event => { guideTop.current = event.nativeEvent.layout.y; }}>
            <DaNangGuide budget={place.dailyBudget}
              onPageChange={offset => scroll.current?.scrollTo({ y: guideTop.current + offset })} />
          </View>
        )}
        {place && !isDaNang && (
          <>
            {/* Info Grid */}
            <View style={styles.infoGrid}>
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>ƯỚC TÍNH/NGÀY</Text>
                <Text style={[styles.infoVal, { color: palette.teal[700] }]}>{place.dailyBudget.toLocaleString('vi-VN')} ₫</Text>
              </View>
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>LOẠI HÌNH</Text>
                <Text style={[styles.infoVal, { color: palette.amber[500] }]}>{labels[place.category]}</Text>
              </View>
              <View style={styles.infoCol}>
                <Text style={styles.infoLabel}>GỢI Ý</Text>
                <Text style={styles.infoVal}>{place.duration}</Text>
              </View>
            </View>

            {/* About Section */}
            <Card style={styles.sectionCard}>
              <Text style={styles.sectionHeader}>Gợi ý trải nghiệm</Text>
              <Text style={styles.bodyText}>{place.about}</Text>
            </Card>
          </>
        )}
        <LibraryStatus />
        <PlaceReview key={uid + destination.id} place={destination} />
        {related.length > 0 && (
          <Card style={styles.sectionCard}>
            <Text style={styles.sectionHeader}>Chia sẻ từ bảng tin</Text>
            {related.slice(0, 4).map(post => (
              <View key={post.id} style={{ marginTop: 10 }}>
                <Text style={styles.infoVal}>{post.authorName} · {post.timeAgo}</Text>
                <Text style={styles.bodyText}>{post.caption}</Text>
              </View>
            ))}
          </Card>
        )}
      </View>

      {/* Actions */}
      <View style={styles.bottomBar}>
        {activeTrip && (
          <Button
            title={appendDestination(activeTrip, title) ? "+ Thêm vào chuyến" : "Mở lịch trình"}
            disabled={isLoading}
            variant="outline"
            size="sm"
            fullWidth={false}
            onPress={handleAddToTrip}
          />
        )}
        <Button
          title="Tạo chuyến mới →"
          disabled={isLoading}
          variant="secondary"
          size="sm"
          fullWidth={false}
          onPress={() => navigate('TRIP_PLANNER', { destinationTitle: title })}
        />
      </View>
      {isDaNang && <DaNangTravelInfo />}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: spacing.base,
    backgroundColor: palette.slate[50],
  },
  scroll: {
    paddingBottom: 4,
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
    color: palette.slate[500],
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
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.base,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: radii.lg,
  },
});
