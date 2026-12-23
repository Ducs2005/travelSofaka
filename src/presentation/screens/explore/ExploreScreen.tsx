import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { palette, radii, spacing } from '@/core/theme';
import { Input } from '@/presentation/components/common';
import { CloseIcon } from '@/presentation/components/common/MonochromeIcons';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';
import { usePlaceStore } from '@/presentation/stores/placeStore';
import { searchPlaces } from './destinations';

export const ExploreScreen: React.FC = () => {
  const { navigate } = useAppNavigation();
  const { query, setQuery } = usePlaceStore();
  const results = searchPlaces(query);

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.heading}>Bạn muốn đi đâu chơi?</Text>
      <Input
        accessibilityLabel="Tìm kiếm địa điểm"
        placeholder="Tìm kiếm địa điểm"
        containerStyle={styles.search}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        returnKeyType="search"
        rightElement={query ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm"
            hitSlop={12} onPress={() => setQuery('')}>
            <CloseIcon />
          </TouchableOpacity>
        ) : undefined}
      />
      {!results.length && <Text accessibilityLiveRegion="polite">Không tìm thấy địa điểm.</Text>}
      {results.map(place => (
        <TouchableOpacity key={place.id} accessibilityRole="button" accessibilityLabel={place.name}
          style={styles.card} onPress={() => navigate('DESTINATION_DETAILS', { ...place })}>
          <Image source={{ uri: place.image }} style={StyleSheet.absoluteFill} />
          <Text style={styles.name}>{place.name}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: spacing.base, paddingBottom: 24 },
  heading: { fontSize: 24, fontWeight: '800', color: palette.slate[900], marginTop: 6 },
  search: { marginBottom: 4 },
  card: {
    height: 174,
    overflow: 'hidden',
    borderRadius: radii['2xl'],
    backgroundColor: palette.teal[900],
    justifyContent: 'flex-end',
  },
  name: {
    color: palette.common.white,
    fontSize: 21,
    fontWeight: '800',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(7, 24, 38, 0.62)',
  },
});
