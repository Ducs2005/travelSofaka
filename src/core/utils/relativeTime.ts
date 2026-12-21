/** Chuyển mốc thời gian (ms) thành nhãn tương đối: "5 phút trước", "3 giờ trước", "2 ngày trước" */
export function formatRelativeTime(createdAtMs: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - createdAtMs);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.floor(hours / 24)} ngày trước`;
}
