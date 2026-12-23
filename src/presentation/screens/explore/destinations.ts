export const destinations = [
  {
    id: 'dest_1',
    category: 'Beaches',
    regionVi: 'Miền Trung',
    title: 'Da Nang Coastal City',
    subtitle: 'My Khe Beach & Son Tra Peninsula',
    region: 'Central Vietnam',
    price: '850,000 VND/day',
    rating: '★ 4.9 (420)',
    duration: '3–4 Days',
    about: 'Famous for My Khe white-sand beach, vibrant night markets, Dragon Bridge fire show, and budget-friendly student seafood spots.',
    image: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=800',
  },
  {
    id: 'dest_2',
    category: 'Heritage',
    regionVi: 'Miền Trung',
    title: 'Hoi An Ancient Town',
    subtitle: 'Quang Nam • Lantern Heritage',
    region: 'Central Vietnam',
    price: '650,000 VND/day',
    rating: '★ 4.9 (310)',
    duration: '2–3 Days',
    about: 'Well-preserved ancient town with yellow historic houses, colorful silk lantern boats on Hoai River, and tasty Cao Lau.',
    image: 'https://images.unsplash.com/photo-1540611025311-01df3cef54b5?w=800',
  },
  {
    id: 'dest_3',
    category: 'Beaches',
    regionVi: 'Miền Bắc',
    title: 'Ha Long Bay',
    subtitle: 'Quang Ninh • Natural Wonder',
    region: 'Northern Vietnam',
    price: '1,200,000 VND/day',
    rating: '★ 4.9 (580)',
    duration: '2–3 Days',
    about: 'Emerald waters and thousands of towering limestone islands topped by rainforests. Amazing kayaking and boat tours.',
    image: 'https://images.unsplash.com/photo-1528127269322-539801943592?w=800',
  },
  {
    id: 'dest_4',
    category: 'Mountains',
    regionVi: 'Tây Nguyên',
    title: 'Da Lat Pine Hills',
    subtitle: 'Lam Dong • Pine forests & lakes',
    region: 'Central Highlands',
    price: '700,000 VND/day',
    rating: '★ 4.8 (250)',
    duration: '2–3 Days',
    about: 'Walk around Xuan Huong Lake, explore pine trails and stop for coffee overlooking the hills.',
    image: 'https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?w=800',
  },
] as const;

export const categories = ['All', 'Beaches', 'Mountains', 'Heritage'] as const;
export type Category = typeof categories[number];

export function normalizeSearch(text: string): string {
  return text.toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim().replace(/\s+/g, ' ');
}

export function filterDestinations(query: string, category: Category) {
  const term = normalizeSearch(query);
  return destinations.filter(item =>
    (category === 'All' || item.category === category) &&
    [item.title, item.region, item.regionVi, item.subtitle].some(field => normalizeSearch(field).includes(term))
  );
}
