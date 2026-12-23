import { destinations } from '@/presentation/screens/explore/destinations';

export interface MapPlaceSuggestion {
  id: string;
  name: string;
  subtitle: string;
  lat?: number;
  lon?: number;
  source: 'map' | 'local';
}

const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const MAP_SEARCH_TIMEOUT_MS = 6_000;

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim();
}

interface NominatimItem {
  place_id?: number;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    county?: string;
    country?: string;
  };
}

function searchLocalPlaces(query: string): MapPlaceSuggestion[] {
  const q = normalizeText(query);
  if (!q) return [];
  return destinations
    .filter(
      (d) =>
        normalizeText(d.name).includes(q) ||
        normalizeText(d.title).includes(q) ||
        normalizeText(d.subtitle).includes(q) ||
        normalizeText(d.regionVi).includes(q)
    )
    .slice(0, 5)
    .map((d) => ({
      id: `local_${d.id}`,
      name: d.name,
      subtitle: `${d.subtitle} · ${d.regionVi}`,
      source: 'local',
    }));
}

function extractShortName(item: NominatimItem): string {
  const explicit = item.name?.trim();
  if (explicit) return explicit;
  const firstPart = item.display_name?.split(',')[0]?.trim();
  return firstPart || '';
}

function extractSubtitle(item: NominatimItem, shortName: string): string {
  const parts = (item.display_name ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p.toLowerCase() !== shortName.toLowerCase());
  return parts.slice(0, 3).join(', ');
}

/**
 * Tìm kiếm điểm đến trực tiếp qua OpenStreetMap Nominatim Map API (hỗ trợ tiếng Việt, miễn phí, không cần key),
 * kết hợp danh mục địa điểm cục bộ để luôn mượt ngay cả khi ngoại tuyến.
 */
export async function searchMapPlaces(
  query: string,
  signal?: AbortSignal
): Promise<MapPlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const localMatches = searchLocalPlaces(trimmed);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MAP_SEARCH_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort);

  try {
    const url =
      `${NOMINATIM_ENDPOINT}?format=jsonv2&addressdetails=1&limit=6&accept-language=vi` +
      `&q=${encodeURIComponent(trimmed)}`;

    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'vi,en;q=0.8',
        'User-Agent': 'TravelSofaka/1.0 (https://travelsofaka.app)',
      },
    });

    if (!response.ok) return localMatches;
    const data = (await response.json()) as unknown;
    if (!Array.isArray(data)) return localMatches;

    const mapSuggestions: MapPlaceSuggestion[] = [];
    const seen = new Set<string>();

    for (const raw of data as NominatimItem[]) {
      const name = extractShortName(raw);
      if (!name) continue;
      const key = normalizeText(name);
      if (seen.has(key)) continue;
      seen.add(key);

      mapSuggestions.push({
        id: `map_${raw.place_id ?? key}`,
        name,
        subtitle: extractSubtitle(raw, name),
        lat: raw.lat ? Number(raw.lat) : undefined,
        lon: raw.lon ? Number(raw.lon) : undefined,
        source: 'map',
      });
    }

    // Gộp địa điểm cục bộ chưa trùng tên vào cuối để tăng độ phủ khi tìm nhanh
    for (const local of localMatches) {
      const key = normalizeText(local.name);
      if (!seen.has(key)) {
        seen.add(key);
        mapSuggestions.push(local);
      }
    }

    return mapSuggestions.slice(0, 6);
  } catch {
    return localMatches;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}
