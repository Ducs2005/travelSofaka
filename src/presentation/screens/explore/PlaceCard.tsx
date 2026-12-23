import React, { useState } from 'react';
import { Alert, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Card } from '@/presentation/components/common';
import { HeartIcon, StarIcon } from '@/presentation/components/common/MonochromeIcons';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';
import { usePlaceStore } from '@/presentation/stores/placeStore';
import { resolvePlace, type CatalogPlace, type Place } from './destinations';

export function LibraryStatus() {
  const { error, loading, restore } = usePlaceStore();
  if (loading) return <Text style={s.sub}>Đang tải danh sách đã lưu…</Text>;
  return error ? (
    <TouchableOpacity onPress={() => void restore()}>
      <Text style={s.action}>{error} Thử lại</Text>
    </TouchableOpacity>
  ) : null;
}

export function SavePlace({ place }: { place: Place }) {
  const { entries, pending, toggle, loading, error, uid } = usePlaceStore();
  const saved = entries.some(e => e.id === place.id && e.savedAt);
  const busy = pending.includes(place.id);
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: saved, busy }}
      accessibilityLabel={(saved ? 'Bỏ lưu ' : 'Lưu ') + ('name' in place ? place.name : place.title)}
      disabled={loading || !!error || busy} style={s.heart}
      onPress={async () => {
        if (!uid) return Alert.alert('Hãy đăng nhập để lưu địa điểm.');
        try { await toggle(place); }
        catch { Alert.alert('Không thể thay đổi danh sách đã lưu. Vui lòng thử lại.'); }
      }}>
      {busy ? (
        <Text style={s.icon}>…</Text>
      ) : (
        <HeartIcon size={20} filled={saved} color={saved ? '#EF4444' : '#475569'} />
      )}
    </TouchableOpacity>
  );
}

export function PlaceCard({ item }: { item: Place }) {
  const { navigate } = useAppNavigation();
  const place = (resolvePlace(item) ?? item) as Place | CatalogPlace;
  const [failed, setFailed] = useState(false);
  const stars = usePlaceStore(state => state.entries.find(e => e.id === place.id)?.stars);
  return (
    <Card padding="none">
      <TouchableOpacity accessibilityRole="button" onPress={() => navigate('DESTINATION_DETAILS', { ...place })}>
        <View style={s.cover}>
          {!!place.image && !failed && <Image source={{ uri: place.image }} style={StyleSheet.absoluteFill} onError={() => setFailed(true)} />}
          <View style={s.caption}>
            <Text style={s.kicker}>{'regionVi' in place ? place.regionVi : 'Từ bảng tin'}</Text>
            <Text style={s.title}>{'name' in place ? place.name : place.title}</Text>
          </View>
        </View>
        <View style={s.info}>
          {'dailyBudget' in place && <>
            <Text style={s.sub}>{place.subtitle}</Text>
            <Text style={s.action}>~ {place.dailyBudget.toLocaleString('vi-VN')} ₫/ngày · {place.duration}</Text>
          </>}
          {stars ? (
            <View style={s.ratingRow}>
              <Text style={s.sub}>Bạn đã đánh giá {stars}/5</Text>
              <StarIcon size={13} filled color="#0F766E" />
            </View>
          ) : null}
          {!('dailyBudget' in place) && <Text style={s.action}>Xem địa điểm →</Text>}
        </View>
      </TouchableOpacity>
      <View style={s.corner}><SavePlace place={place} /></View>
    </Card>
  );
}

const s = StyleSheet.create({
  heart: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  icon: { fontSize: 25, color: '#334155' },
  saved: { color: '#DC3658' },
  cover: { height: 166, backgroundColor: '#115E59', justifyContent: 'flex-end' },
  caption: { paddingVertical: 10, paddingHorizontal: 16, backgroundColor: 'rgba(9, 32, 43, 0.62)' },
  kicker: { fontSize: 11, color: '#CCFBF1', textTransform: 'uppercase', letterSpacing: 1, fontWeight: '700' },
  title: { fontSize: 18, color: '#fff', fontWeight: '800' },
  info: { padding: 14, gap: 6 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sub: { fontSize: 13, color: '#475569' },
  action: { fontSize: 13, fontWeight: '700', color: '#0F766E' },
  corner: { position: 'absolute', top: 12, right: 12 },
});
