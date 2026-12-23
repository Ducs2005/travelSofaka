import { tripDate } from '../../domain/usecases/trip/tripDates';

export function displayDate(value: string | Date): string {
  const date = typeof value === 'string' ? tripDate(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return [date.getDate(), date.getMonth() + 1, date.getFullYear()].map(n => String(n).padStart(2, '0')).join('/');
}

export function displayTime(value: string): string {
  const match = /^(0?[1-9]|1[0-2]):([0-5]\d) (AM|PM)$/i.exec(value.trim());
  if (!match) return value;
  const hour = Number(match[1]) % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  return String(hour).padStart(2, '0') + ':' + match[2];
}

/**
 * Định dạng chuỗi số tiền VND với dấu chấm ngăn cách mỗi 3 chữ số (VD: 1000000 -> "1.000.000").
 * Dùng regex thay vì toLocaleString để luôn ổn định dấu "." trên mọi nền tảng (Android Hermes / iOS / Web).
 */
export function formatVndInput(value: string | number): string {
  const raw = typeof value === 'number'
    ? (Number.isFinite(value) && value > 0 ? String(Math.round(value)) : '')
    : value;
  const digits = raw.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseVndInput(value: string): number {
  const digits = value.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function displayError(error: unknown, fallback: string): string {
  const code = String((error as { code?: unknown } | null)?.code ?? error);
  if (/invalid-credential|wrong-password|user-not-found/.test(code)) return 'Email hoặc mật khẩu không đúng.';
  if (code.includes('email-already-in-use')) return 'Email đã được sử dụng.';
  if (code.includes('invalid-email')) return 'Địa chỉ email không hợp lệ.';
  if (code.includes('weak-password')) return 'Mật khẩu cần ít nhất 6 ký tự.';
  if (code.includes('network-request-failed')) return 'Kiểm tra kết nối mạng rồi thử lại.';
  if (code.includes('too-many-requests')) return 'Có quá nhiều yêu cầu. Vui lòng thử lại sau.';
  if (code.includes('permission-denied')) return 'Bạn chưa có quyền thực hiện thao tác này.';
  return fallback;
}
