import type { TripPlan } from '../../entities/trip';

// Parse calendar days in local time, including the older English dates in SQLite.
export function tripDate(value: string): Date {
  const text = value.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const vn = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const en = /^([a-z]{3}) (\d{1,2}), (\d{4})$/i.exec(text);
  if (!iso && !vn && !en) return new Date(NaN);
  const year = Number(iso?.[1] ?? vn?.[3] ?? en?.[3]);
  const month = en ? 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(en[1].toLowerCase())
    : Number(iso?.[2] ?? vn?.[2]) - 1;
  const day = Number(iso?.[3] ?? vn?.[1] ?? en?.[2]);
  const date = new Date(year, month, day);
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day
    ? date : new Date(NaN);
}

export function tripStatus(trip: Pick<TripPlan, 'startDate' | 'endDate'>, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = tripDate(trip.startDate);
  const end = tripDate(trip.endDate);
  if (!(start <= end)) return 'Chưa rõ ngày';
  if (today < start) return 'Sắp đi';
  if (today > end) return 'Đã kết thúc';
  return 'Đang đi';
}
