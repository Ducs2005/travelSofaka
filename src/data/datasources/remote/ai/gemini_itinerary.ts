import { Activity } from '@/domain/entities/activity';

const GEMINI_TIMEOUT_MS = 20_000;

/** Chuẩn hóa chuỗi giờ LLM trả về sang định dạng 24h HH:MM */
export function normalizeActivityTime(value: unknown): string {
  if (typeof value !== 'string') return '09:00';
  const text = value.trim();
  const ampm = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(text);
  if (ampm) {
    let hour = Number(ampm[1]) % 12;
    if (ampm[3].toUpperCase() === 'PM') hour += 12;
    return `${String(hour).padStart(2, '0')}:${ampm[2]}`;
  }
  const vnHour = /^(\d{1,2})[hH:](\d{1,2})?$/.exec(text);
  if (vnHour) {
    const hour = Math.min(23, Math.max(0, Number(vnHour[1])));
    const min = Math.min(59, Math.max(0, Number(vnHour[2] ?? '0')));
    return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  return '09:00';
}

/** Cân đối tổng chi phí dự kiến của các hoạt động AI sao cho không vượt quá ngân sách chuyến đi */
export function capActivitiesToBudget(activities: Activity[], budget: number): Activity[] {
  if (!Number.isFinite(budget) || budget <= 0) return activities;
  const total = activities.reduce((sum, a) => sum + (a.estimatedCost ?? 0), 0);
  if (total <= budget) return activities;

  const ratio = budget / total;
  const step = budget >= activities.length * 1000 ? 1000 : 1;
  return activities.map((activity) => {
    const cost = activity.estimatedCost ?? 0;
    if (cost <= 0) return activity;
    const scaled = Math.floor((cost * ratio) / step) * step;
    return { ...activity, estimatedCost: Math.max(0, scaled) };
  });
}

export async function generateGeminiItinerary(
  destination: string,
  days: number,
  budget: number,
  preferences: string,
): Promise<Activity[]> {
  if (!destination.trim() || !Number.isInteger(days) || days < 1 || !Number.isFinite(budget) || budget <= 0) {
    throw new Error('Vui lòng nhập điểm đến, số ngày và ngân sách hợp lệ.');
  }
  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error('Chưa cấu hình EXPO_PUBLIC_GEMINI_API_KEY.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Tạo lịch trình thực tế cho chuyến đi ${days} ngày tại ${destination}, tổng ngân sách không vượt quá ${budget} VND. Ưu tiên: ${preferences.trim() || 'khám phá địa phương'}. Tạo 3 hoạt động mỗi ngày, sắp xếp theo giờ. Chỉ trả JSON array; mỗi hoạt động có dayIndex (integer từ 1 đến ${days}), time (HH:MM định dạng 24 giờ), title (string), locationName (string), estimatedCost (number VND).` }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });
  } catch (error) {
    if ((error as { name?: string } | null)?.name === 'AbortError') {
      throw new Error('Gemini phản hồi quá lâu. Vui lòng thử lại.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    if (response.status === 429) throw new Error('Gemini đang quá tải. Vui lòng thử lại sau ít phút.');
    throw new Error('Gemini không tạo được lịch trình. Kiểm tra API key hoặc thử lại sau.');
  }

  const payload = await response.json();
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== 'string') throw new Error('Gemini không trả về nội dung lịch trình. Vui lòng thử lại.');

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Gemini trả về dữ liệu không đọc được. Vui lòng thử lại.');
  }
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Gemini trả về lịch trình trống hoặc sai định dạng.');

  const normalized: Activity[] = parsed.map((raw: unknown, index: number) => {
    if (!raw || typeof raw !== 'object') throw new Error('Gemini trả về hoạt động sai định dạng.');
    const item = raw as Record<string, unknown>;
    const dayIndex = Number(item.dayIndex);
    const estimatedCost = Number(item.estimatedCost);
    if (!Number.isInteger(dayIndex) || dayIndex < 1 || dayIndex > days || typeof item.title !== 'string' || !item.title.trim()) {
      throw new Error('Gemini trả về hoạt động thiếu ngày hoặc tiêu đề hợp lệ.');
    }
    return {
      id: `ai_${Date.now()}_${index}`,
      tripId: '',
      dayIndex,
      time: normalizeActivityTime(item.time),
      title: item.title.trim(),
      locationName: typeof item.locationName === 'string' && item.locationName.trim() ? item.locationName.trim() : destination,
      estimatedCost: Number.isFinite(estimatedCost) && estimatedCost > 0 ? Math.round(estimatedCost) : 0,
    };
  });

  normalized.sort((a, b) => a.dayIndex - b.dayIndex || a.time.localeCompare(b.time));
  return capActivitiesToBudget(normalized, budget);
}
