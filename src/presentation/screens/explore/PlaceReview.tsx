import React, { useState } from 'react';
import { Alert, Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import { Button, Card } from '@/presentation/components/common';
import { StarIcon } from '@/presentation/components/common/MonochromeIcons';
import { usePlaceStore } from '@/presentation/stores/placeStore';
import type { Place } from './destinations';

export function PlaceReview({ place }: { place: Place }) {
  const { uid, entries, pending, loading, error, review } = usePlaceStore();
  const previous = entries.find(e => e.id === place.id);
  const [draft, setDraft] = useState<{ stars: number; note: string } | null>(null);
  const busy = pending.includes(place.id);
  if (!uid || loading || error) return null;
  const stars = draft?.stars ?? previous?.stars ?? 0;
  const note = draft?.note ?? previous?.note ?? '';
  const save = async (rating: number, text: string) => {
    try {
      if (await review(place, rating, text)) setDraft(null);
    } catch { Alert.alert('Không lưu được đánh giá. Hãy thử lại.'); }
  };
  return (
    <Card style={s.card}>
      <Text style={s.heading}>Đánh giá của bạn</Text>
      <Text style={s.hint}>Chỉ lưu trên thiết bị này, trong tài khoản của bạn.</Text>
      <View style={s.row}>
        {[1, 2, 3, 4, 5].map(n => (
          <TouchableOpacity key={n} disabled={busy} onPress={() => setDraft({ stars: n, note })}
            style={s.starBtn}
            accessibilityRole="button" accessibilityLabel={n + ' sao'} accessibilityState={{ selected: stars === n }}>
            <StarIcon size={24} filled={n <= stars} color={n <= stars ? '#0F766E' : '#94A3B8'} />
          </TouchableOpacity>
        ))}
      </View>
      <TextInput multiline maxLength={500} value={note} editable={!busy}
        accessibilityLabel="Ghi chú cá nhân" placeholder="Bạn muốn ghi nhớ điều gì ở đây?"
        style={s.input} onChangeText={text => setDraft({ stars, note: text })} />
      {draft ? (
        <View style={s.row}>
          <Button size="sm" fullWidth={false} title="Hủy" variant="outline" disabled={busy} onPress={() => setDraft(null)} />
          <Button size="sm" fullWidth={false} title="Lưu đánh giá" isLoading={busy}
            disabled={!stars && !note.trim()} onPress={() => void save(stars, note)} />
        </View>
      ) : previous && (stars || note) ? (
        <TouchableOpacity disabled={busy} onPress={() => Alert.alert('Xóa đánh giá và ghi chú?', place.title, [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Xóa', style: 'destructive', onPress: () => void save(0, '') },
        ])}><Text style={s.remove}>Xóa đánh giá</Text></TouchableOpacity>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  card: { gap: 8, marginBottom: 16 },
  heading: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  hint: { fontSize: 12, color: '#475569' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  starBtn: { padding: 5 },
  input: { borderRadius: 10, padding: 12, backgroundColor: '#F1F5F9', minHeight: 72, textAlignVertical: 'top', color: '#0F172A', fontSize: 14 },
  remove: { color: '#B91C1C', paddingVertical: 8 },
});
