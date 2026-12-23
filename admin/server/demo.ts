import { mergeCatalog } from '../../src/presentation/screens/explore/destinations';
import type { Command, Data } from '../shared';
import { auditEntry, conflict } from './actions';

export function demoStore() {
  const destinations = mergeCatalog([]);
  const names = [
    'Nguyễn Minh Anh',
    'Lê Quốc Bảo',
    'Trần Hà My',
    'Võ Gia Huy',
    'Đỗ Thanh Trúc',
    'Phạm Hoàng Nam',
    'Hồ Minh Tú',
    'Lý Ngọc Lan',
  ];
  const day = 86400000;
  const now = Date.now();
  const date = (offset: number) => new Date(now - offset * day).toLocaleDateString('sv-SE');
  const data: Data = {
    accounts: [],
    trips: [],
    posts: [],
    comments: [],
    audit: [],
    destinations,
    expenses: [],
    limited: false,
  };
  let seed = 47;
  const rand = (n: number) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
  const time = (i: number) => now - i * day - rand(3600000);
  for (let i = 0; i < 60; i++) {
    const scale = i < 30 ? 1 : 0.8;
    for (let n = 0; n < (11 + rand(22)) * scale; n++) {
      const id = 'user_' + (data.accounts.length + 1);
      data.accounts.push({
        id,
        name: names[rand(8)],
        email: id + '@example.com',
        createdAt: time(i),
        lastLogin: time(i) + 3600000,
        disabled: rand(20) === 0,
        admin: false,
      });
    }
  }
  for (let i = 0; i < 60; i++) {
    const total = Math.round((i < 30 ? 1 : 0.82) * (8 + rand(15) + 3 * Math.cos(i * 1.4)));
    const count = Math.round((i < 30 ? 1 : 0.8) * (4 + rand(8) + 2 * Math.sin(i)));
    for (let n = 0; n < total; n++) {
      const index = data.trips.length;
      const p = destinations[index < 8 ? index : [0, 0, 0, 0, 3, 3, 3, 1, 1, 2, 2, 4, 5, 6, 7][rand(15)]];
      const start = i + rand(9) - 6;
      const id = 'trip_' + (index + 1);
      const spent = (2 + rand(23)) * 100000;
      data.trips.push({
        id,
        createdAt: now - i * day - n * 600000,
        title: ['Khám phá ', 'Cuối tuần ở ', 'Hẹn nhau tại ', 'Vi vu '][index % 4] + p.name,
        creator: data.accounts[rand(100)].id,
        destinations: [p.name],
        members: 2 + rand(6),
        budget: p.dailyBudget * 4,
        spent,
        startDate: date(start),
        endDate: date(start - 3),
      });
      const cat = rand(4);
      data.expenses.push({
        id: 'expense_' + index,
        createdAt: time(i),
        tripId: id,
        date: date(i),
        amount: spent,
        category: ['FOOD', 'HOMESTAY', 'TRANSPORT', 'ENTERTAINMENT'][cat],
        merchant: ['Nhà hàng Bếp Việt', 'Homestay Mộc', 'Xe khách', 'Vé tham quan'][cat],
        ocr: rand(3) === 0,
      });
    }
    for (let n = 0; n < count; n++) {
      const p = destinations[rand(8)];
      const u = data.accounts[rand(100)];
      const id = 'post_' + data.posts.length;
      const replies = 1 + (data.posts.length % 4);
      data.posts.push({
        id,
        createdAt: time(i),
        author: u.name,
        uid: u.id,
        location: p.name,
        text: p.about,
        image: p.image,
        likes: rand(80),
        comments: replies,
        hidden: rand(25) === 0,
      });
      const author = data.accounts[rand(100)];
      for (let r = 0; r < replies; r++)
        data.comments.push({
          id: 'comment_' + id + '_' + r,
          postId: id,
          author: author.name,
          uid: author.id,
          text: [
            'Bạn đi vào tháng mấy vậy?',
            'Mình vừa tới đây tuần rồi!',
            'Chi phí khoảng bao nhiêu bạn ơi?',
            'Cảm ơn bạn đã chia sẻ.',
          ][r],
          hidden: false,
          createdAt: now - i * day - r * 10000,
        });
    }
  }
  async function change(actor: string, cmd: Command) {
    if (cmd.kind === 'destinations') {
      const found = destinations.find((p) => p.id === cmd.place.id);
      if (found) Object.assign(found, cmd.place);
      else destinations.unshift(cmd.place);
    } else if (cmd.kind === 'accounts') {
      const user = data.accounts.find((a) => a.id === cmd.id) ?? conflict();
      user.disabled = cmd.hide;
    } else if (cmd.kind === 'comments') {
      const post = data.posts.find((p) => p.id === cmd.postId && !p.hidden) ?? conflict();
      const c =
        data.comments.find((c) => c.id === cmd.id && c.postId === post.id && c.hidden !== cmd.hide) ??
        conflict();
      c.hidden = cmd.hide;
      post.comments += cmd.hide ? -1 : 1;
    } else {
      const item = data.posts.find((p) => p.id === cmd.id && p.hidden !== cmd.hide) ?? conflict();
      item.hidden = cmd.hide;
    }
    data.audit.unshift(auditEntry(actor, cmd));
  }
  return { snapshot: async () => data, change, identify: async () => 'demo' };
}
