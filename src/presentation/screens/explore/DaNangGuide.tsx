import React, { useRef, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { palette, radii } from '@/core/theme';
import { CalendarIcon, LightbulbIcon, StarIcon } from '@/presentation/components/common/MonochromeIcons';
import { attractions, introduction, travelFacts, trends } from './daNang';

const pageSize = 8;
const pageCount = Math.ceil(attractions.length / pageSize);

export function DaNangGuide({ budget, onPageChange }: { budget: number; onPageChange: (offset: number) => void }) {
  const gridTop = useRef(0);
  const [page, setPage] = useState(0);
  const items = attractions.slice(page * pageSize, (page + 1) * pageSize);
  const suggestions = [budget.toLocaleString('vi-VN') + ' ₫/ngày', '3 ngày', 'Tắm biển Mỹ Khê', 'Ăn mì Quảng'];

  return (
    <View style={s.section}>
      <Text accessibilityRole="header" style={s.title}>Đà Nẵng</Text>
      <Text style={s.intro}>{introduction}</Text>
      <Text style={s.heading}>Gợi ý trải nghiệm</Text>
      <View style={s.badges}>
        {suggestions.map(value => <Text key={value} style={s.badge}>{value}</Text>)}
      </View>
      <Text onLayout={event => { gridTop.current = event.nativeEvent.layout.y; }}
        accessibilityRole="header" style={s.heading}>Địa điểm du lịch nổi tiếng</Text>
      <View style={s.grid}>
        {items.map(item => (
          <View key={item.name} style={s.tile}>
            <Image source={{ uri: item.image }} style={s.image} />
            <View style={s.rating} accessibilityLabel={item.rating + ' trên 5 sao'}>
              <StarIcon size={13} color={palette.amber[500]} filled />
              <Text style={s.score}>{item.rating}</Text>
            </View>
            <View style={s.caption}>
              <Text style={s.name}>{item.name}</Text>
              <Text style={s.type}>{item.type}</Text>
              <Text style={s.description}>{item.description}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={s.pages}>
        {Array.from({ length: pageCount }, (_, index) => (
          <TouchableOpacity key={index} accessibilityRole="button" accessibilityLabel={'Trang ' + (index + 1)}
            accessibilityState={{ selected: page === index }}
            style={[s.page, page === index && s.selected]}
            onPress={() => {
              setPage(index);
              onPageChange(gridTop.current);
            }}>
            <Text style={[s.name, page === index && s.activeText]}>{index + 1}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function FactTable({ title, rows, icon }: { title: string; rows: string[][]; icon: React.ReactNode }) {
  return (
    <View style={s.table}>
      <View style={s.tableHeader}>
        {icon}
        <Text style={s.name}>{title}</Text>
      </View>
      {rows.map(([label, ...values]) => (
        <View key={label} style={[s.row, values.length > 1 && s.weather]}>
          <Text style={[s.label, values.length === 1 && s.labelColumn]}>{label}</Text>
          <View style={[s.values, values.length === 1 && s.valueColumn]}>
            {values.map(value => <Text key={value} style={s.value}>{value}</Text>)}
          </View>
        </View>
      ))}
    </View>
  );
}

export function DaNangTravelInfo() {
  return (
    <View style={s.section}>
      <Text accessibilityRole="header" style={s.heading}>Thông tin du lịch Đà Nẵng</Text>
      <FactTable title="Bạn nên biết" rows={travelFacts} icon={<LightbulbIcon color={palette.teal[700]} />} />
      <FactTable title="Xu hướng du lịch Đà Nẵng" rows={trends} icon={<CalendarIcon color={palette.teal[700]} />} />
    </View>
  );
}

const s = StyleSheet.create({
  section: { gap: 12, marginBottom: 16 },
  title: { fontSize: 28, fontWeight: '800', color: palette.slate[900] },
  intro: { fontSize: 15, lineHeight: 24, color: palette.slate[700] },
  heading: { fontSize: 19, fontWeight: '800', color: palette.slate[900], marginTop: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: {
    borderRadius: radii.full, paddingHorizontal: 12, paddingVertical: 8,
    color: palette.teal[800], backgroundColor: palette.teal[50], fontSize: 13, fontWeight: '700',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: {
    width: '48.5%', borderRadius: radii.lg, overflow: 'hidden',
    borderColor: palette.slate[200], borderWidth: 1, backgroundColor: 'white',
  },
  image: { width: '100%', aspectRatio: 1.36, backgroundColor: palette.teal[50] },
  rating: {
    position: 'absolute', right: 7, top: 7, flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'white', borderRadius: radii.full, paddingVertical: 4, paddingHorizontal: 7,
  },
  score: { fontSize: 12, fontWeight: '800', color: palette.slate[900] },
  caption: { padding: 10, gap: 5 },
  name: { fontSize: 15, fontWeight: '800', color: palette.slate[900], flexShrink: 1 },
  type: { fontSize: 12, fontWeight: '700', color: palette.teal[700] },
  description: { fontSize: 13, lineHeight: 19, color: palette.slate[600] },
  pages: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  page: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: palette.slate[100] },
  selected: { backgroundColor: palette.teal[700] },
  activeText: { color: 'white' },
  table: { borderRadius: radii.lg, overflow: 'hidden', backgroundColor: 'white' },
  tableHeader: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: palette.teal[50], padding: 14 },
  row: { flexDirection: 'row', gap: 12, padding: 14, borderTopWidth: 1, borderColor: palette.slate[100] },
  weather: { flexDirection: 'column' },
  labelColumn: { flex: 2 },
  valueColumn: { flex: 3 },
  label: { fontSize: 13, lineHeight: 20, color: palette.slate[600] },
  values: { gap: 12 },
  value: { fontSize: 14, lineHeight: 21, fontWeight: '700', color: palette.slate[900] },
});
