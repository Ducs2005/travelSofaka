import {
  LayoutDashboard,
  Users,
  MapPinned,
  MapPin,
  Wallet,
  MessagesSquare,
  Newspaper,
  History,
} from 'lucide-react';
import { labels, normalizeSearch } from '../../src/presentation/screens/explore/destinations';
import { tripStatus } from '../../src/domain/usecases/trip/tripDates';
import type { Command, Data, Destination } from '../shared';

export const pages = {
  home: ['Tổng quan', LayoutDashboard],
  accounts: ['Người dùng', Users],
  destinations: ['Điểm đến', MapPin],
  trips: ['Chuyến đi', MapPinned],
  expenses: ['Chi phí', Wallet],
  posts: ['Bài viết', Newspaper],
  comments: ['Bình luận', MessagesSquare],
  audit: ['Nhật ký quản trị', History],
} as const;
export type Page = keyof typeof pages;
export type Kind = keyof Omit<Data, 'limited'>;
export const kinds = Object.keys(pages).slice(1) as Kind[];
export const fmt = (n: number) => n.toLocaleString('vi-VN');
export const money = (n: number) => fmt(n) + ' ₫';
export const date = (ms: number) =>
  ms && !isNaN(+new Date(ms)) ? new Date(ms).toLocaleDateString('vi-VN') : '—';
export const when = (ms: number) => (ms ? new Date(ms).toLocaleString('vi-VN') : '—');
export const normalize = normalizeSearch;
export const headings = {
  accounts: ['Họ tên', 'Email', 'Ngày tạo', 'Trạng thái'],
  trips: ['Chuyến đi', 'Người tạo', 'Thành viên', 'Ngân sách', 'Trạng thái'],
  expenses: ['Đơn vị', 'Chuyến đi', 'Số tiền', 'Ngày chi', 'Nguồn'],
  posts: ['Nội dung', 'Tác giả', 'Điểm đến', 'Ngày đăng', 'Hiển thị'],
  comments: ['Nội dung', 'Tác giả', 'Mã bài viết', 'Ngày đăng', 'Hiển thị'],
  destinations: ['Điểm đến', 'Khu vực', 'Loại hình', 'Chi phí / ngày', 'Hiển thị'],
  audit: ['Thao tác', 'Đối tượng', 'Lý do / tên', 'Thời gian', 'Người thực hiện'],
};
export type Row = {
  id: string;
  cells: string[];
  image?: string;
  amount?: number;
  details: Record<string, string>;
  place?: Destination;
  cmd?: Exclude<Command, { kind: 'destinations' }>;
  blocked?: string;
};
const status = (hidden: boolean) => (hidden ? 'Đã ẩn' : 'Công khai');
const category: Record<string, string> = {
  FOOD: 'Ăn uống',
  HOMESTAY: 'Homestay',
  TRANSPORT: 'Di chuyển',
  OTHER: 'Khác',
  ACCOMMODATION: 'Lưu trú',
  ENTERTAINMENT: 'Giải trí',
};
const sorted = <T extends { createdAt: number }>(items: T[]) =>
  [...items].sort((a, b) => b.createdAt - a.createdAt);

export function rows(data: Data): Record<Kind, Row[]> {
  const users = new Map(data.accounts.map((a) => [a.id, a.name]));
  const trips = new Map(data.trips.map((t) => [t.id, t.title]));
  const posts = new Map(data.posts.map((p) => [p.id, p]));
  const photos = new Map(data.destinations.map((d) => [normalize(d.name), d.image]));
  return {
    accounts: sorted(data.accounts).map((a) => ({
      id: a.id,
      cells: [
        a.name,
        a.email,
        date(a.createdAt),
        a.disabled ? 'Đã khóa' : a.admin ? 'Quản trị viên' : 'Hoạt động',
      ],
      details: { 'Đăng nhập gần nhất': when(a.lastLogin) },
      cmd: a.admin ? undefined : { kind: 'accounts', id: a.id, hide: !a.disabled, reason: '' },
    })),
    destinations: data.destinations.map((p) => ({
      id: p.id,
      image: p.image,
      place: p,
      cells: [p.name, p.regionVi, labels[p.category], money(p.dailyBudget), status(p.hidden)],
      details: { 'Tên tiếng Anh': p.title, 'Giới thiệu': p.about, 'Thời lượng': p.duration },
    })),
    trips: sorted(data.trips).map((t) => ({
      id: t.id,
      image: photos.get(normalize(t.destinations[0] || '')),
      cells: [t.title, users.get(t.creator) || t.creator, fmt(t.members), money(t.budget), tripStatus(t)],
      details: {
        'Điểm đến': t.destinations.join(', '),
        'Ngày đi': t.startDate,
        'Ngày về': t.endDate,
        'Đã chi': money(t.spent),
        'UID người tạo': t.creator,
        'Ngày tạo': when(t.createdAt),
      },
    })),
    expenses: sorted(data.expenses).map((e) => ({
      id: e.id,
      amount: e.amount,
      cells: [
        e.merchant,
        trips.get(e.tripId) || e.tripId,
        money(e.amount),
        e.date,
        e.ocr ? 'Quét OCR' : 'Nhập tay',
      ],
      details: {
        'Mã chuyến đi': e.tripId,
        'Loại chi phí': Object.hasOwn(category, e.category) ? category[e.category] : e.category,
        'Ngày tạo': when(e.createdAt),
      },
    })),
    posts: sorted(data.posts).map((p) => ({
      id: p.id,
      image: p.image,
      cells: [p.text || 'Bài đăng ảnh', p.author, p.location, date(p.createdAt), status(p.hidden)],
      details: { 'UID tác giả': p.uid, 'Lượt thích': fmt(p.likes), 'Bình luận': fmt(p.comments) },
      cmd: { kind: 'posts', id: p.id, hide: !p.hidden, reason: '' },
    })),
    comments: sorted(data.comments).map((c) => ({
      id: c.id,
      cells: [c.text, c.author, c.postId, date(c.createdAt), status(c.hidden)],
      details: { 'UID tác giả': c.uid, 'Bài viết': posts.get(c.postId)?.text || '—' },
      blocked:
        !posts.get(c.postId) || posts.get(c.postId)?.hidden
          ? 'Bài viết đã ẩn hoặc không còn tồn tại.'
          : undefined,
      cmd: { kind: 'comments', id: c.id, postId: c.postId, hide: !c.hidden, reason: '' },
    })),
    audit: data.audit.map((a) => ({
      id: a.id,
      cells: [a.action, a.target, a.reason, when(a.createdAt), a.actor],
      details: {},
    })),
  };
}

export function download(title: string, lines: string[][]) {
  const csv = lines
    .map((line) =>
      line
        .map((v) => {
          const cell = /^[\s]*[=+@-]/.test(v) ? "'" + v : v;
          return '"' + cell.replaceAll('"', '""') + '"';
        })
        .join(','),
    )
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = title + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
