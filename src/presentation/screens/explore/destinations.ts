export const bundledDestinations = [
  {
    id: 'dest_1', name: 'Đà Nẵng', dailyBudget: 850000,
    category: 'Beaches',
    regionVi: 'Miền Trung',
    title: 'Da Nang Coastal City',
    subtitle: 'Biển Mỹ Khê và bán đảo Sơn Trà',
    region: 'Central Vietnam',
    duration: '3–4 ngày',
    about: 'Đón bình minh ở Mỹ Khê, lên bán đảo Sơn Trà rồi trở về trung tâm dạo bờ sông Hàn và ngắm cầu Rồng.',
    image: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=800',
  },
  {
    id: 'dest_2', name: 'Hội An', dailyBudget: 650000,
    category: 'Heritage',
    regionVi: 'Miền Trung',
    title: 'Hoi An Ancient Town',
    subtitle: 'Quảng Nam · Phố đèn lồng',
    region: 'Central Vietnam',
    duration: '2–3 ngày',
    about: 'Ghé những ngôi nhà cổ trong phố, thử cao lầu và đi bộ dọc sông Hoài khi đèn lồng lên màu.',
    image: 'https://images.unsplash.com/photo-1540611025311-01df3cef54b5?w=800',
  },
  {
    id: 'dest_3', name: 'Vịnh Hạ Long', dailyBudget: 1200000,
    category: 'Beaches',
    regionVi: 'Miền Bắc',
    title: 'Ha Long Bay',
    subtitle: 'Quảng Ninh · Vịnh biển và đảo đá',
    region: 'Northern Vietnam',
    duration: '2–3 ngày',
    about: 'Đi thuyền giữa các đảo đá vôi, khám phá hang động và dành thời gian chèo kayak trên vịnh.',
    image: 'https://images.unsplash.com/photo-1528127269322-539801943592?w=800',
  },
  {
    id: 'dest_4', name: 'Đà Lạt', dailyBudget: 700000,
    category: 'Mountains',
    regionVi: 'Tây Nguyên',
    title: 'Da Lat Pine Hills',
    subtitle: 'Lâm Đồng · Rừng thông và hồ nước',
    region: 'Central Highlands',
    duration: '2–3 ngày',
    about: 'Đi bộ quanh hồ Xuân Hương, khám phá thác nước và ghé quán cà phê giữa đồi thông.',
    image: 'https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?w=800',
  },
  // Photo links and travel references: Vietnam Tourism (vietnam.travel).
  {
    id: 'dest_5', name: 'Sa Pa', title: 'Sapa', category: 'Mountains',
    regionVi: 'Miền Bắc', region: 'Northern Vietnam', dailyBudget: 800000,
    subtitle: 'Lào Cai · Thung lũng Mường Hoa', duration: '2–3 ngày',
    about: 'Dành một ngày đi bộ qua những thửa ruộng bậc thang ở thung lũng Mường Hoa và nghỉ tại bản làng.',
    image: 'https://images.vietnam.travel/2021-05/Sapa%20Travel%20Guide%20Vietnam%20Tourism.jpg',
  },
  {
    id: 'dest_6', name: 'Phú Quốc', title: 'Phu Quoc Island', category: 'Beaches',
    regionVi: 'Miền Nam', region: 'Southern Vietnam', dailyBudget: 1100000,
    subtitle: 'Đảo ngọc · Bãi Sao và Dương Đông', duration: '3–4 ngày',
    about: 'Tắm biển ở Bãi Sao, tìm hiểu nghề làm nước mắm và ngắm hoàng hôn ở bờ tây đảo.',
    image: 'https://images.vietnam.travel/2021-05/Phu%20Quoc%20Travel%20Guide%20Vietnam%20Tourism_0.jpg',
  },
  {
    id: 'dest_7', name: 'Ninh Bình', title: 'Ninh Binh', category: 'Heritage',
    regionVi: 'Miền Bắc', region: 'Northern Vietnam', dailyBudget: 600000,
    subtitle: 'Tràng An · Cố đô Hoa Lư', duration: '2 ngày',
    about: 'Khám phá Tràng An bằng thuyền, ghé cố đô Hoa Lư rồi đạp xe giữa những cánh đồng ở Tam Cốc.',
    image: 'https://images.vietnam.travel/2026-12/Ninh%20B%C3%ACnh-tienhungnb35%40gmail.com__1.jpg',
  },
  {
    id: 'dest_8', name: 'Cần Thơ', title: 'Can Tho', category: 'Rivers',
    regionVi: 'Miền Nam', region: 'Southern Vietnam', dailyBudget: 550000,
    subtitle: 'Miền Tây · Chợ nổi Cái Răng', duration: '1–2 ngày',
    about: 'Đi thuyền đến chợ nổi Cái Răng từ sáng sớm, ghé vườn cây và đi dạo ở bến Ninh Kiều.',
    image: 'https://images.vietnam.travel/2026-12/C%E1%BA%A7n%20Th%C6%A1-dzungnguyen1954%40gmail.com__1.jpg',
  },
] as const;

export const categories = ['All', 'Beaches', 'Mountains', 'Heritage', 'Rivers'] as const;
export type Category = typeof categories[number];
export const labels: Record<Category, string> = {
  All: 'Tất cả', Beaches: 'Biển', Mountains: 'Núi', Heritage: 'Di sản', Rivers: 'Sông nước',
};

export type Place = { id: string; title: string; image: string };
export type CatalogPlace = {
  id: string; name: string; dailyBudget: number; category: Exclude<Category, 'All'>;
  regionVi: string; title: string; subtitle: string; region: string; duration: string;
  about: string; image: string;
};
export const destinations: CatalogPlace[] = [...bundledDestinations];

export function mergeCatalog(overrides: (CatalogPlace & { hidden: boolean })[]) {
  const entries = new Map<string, CatalogPlace & { hidden: boolean }>(
    bundledDestinations.map(item => [item.id, { ...item, hidden: false }])
  );
  for (const item of overrides) entries.set(item.id, item);
  return [...entries.values()];
}

export function applyCatalog(overrides: (CatalogPlace & { hidden: boolean })[]) {
  const visible = mergeCatalog(overrides).filter(item => !item.hidden);
  destinations.splice(0, destinations.length, ...visible);
}

export function resolvePlace(params: Partial<Place>): Place | CatalogPlace | undefined {
  const title = params.title?.replace(/^📍\s*/, '').trim() ?? '';
  const name = normalizeSearch(title.split(',')[0]);
  const match = destinations.find(d => d.id === params.id) ??
    destinations.find(d => [d.name, d.title].some(alias => normalizeSearch(alias) === name));
  if (match) return match;
  if (title) return { id: 'tag:' + normalizeSearch(title), title, image: params.image ?? '' };
}

export function destinationLabel(title: string): string {
  const place = resolvePlace({ title });
  return place && 'name' in place ? place.name : place?.title ?? title;
}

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
    [item.name, item.title, labels[item.category], item.region, item.regionVi, item.subtitle].some(field => normalizeSearch(field).includes(term))
  );
}

export function exploreResults(
  filters: { query: string; category: Category; savedOnly: boolean; cheapest: boolean },
  saved: Place[],
): (CatalogPlace | Place)[] {
  const { query, category, savedOnly, cheapest } = filters;
  const results = filterDestinations(query, category)
    .filter(item => !savedOnly || saved.some(s => s.id === item.id));
  if (cheapest) results.sort((a,b) => a.dailyBudget - b.dailyBudget);
  if (!savedOnly || category !== 'All') return results;
  const custom = saved.filter(item => item.id.startsWith('tag:') &&
    normalizeSearch(item.title).includes(normalizeSearch(query)));
  return [...results, ...custom];
}
