/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { useAuthStore } from '../src/presentation/stores/authStore';
import { destinations, resolvePlace } from '../src/presentation/screens/explore/destinations';

test('Thư viện cá nhân trên SQLite', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'sofaka-library-'));
  const path = join(dir, 'places.db');
  let db = new DatabaseSync(path);
  t.after(() => { db.close(); rmSync(dir, { recursive: true }); });
  type Args = (number | string | null)[];
  const sqlite = {
    execAsync: async (sql: string) => db.exec(sql),
    getAllAsync: async (sql: string, args: Args = []) => db.prepare(sql).all(...args),
    runAsync: async (sql: string, args: Args) => db.prepare(sql).run(...args),
    async withExclusiveTransactionAsync(task: (tx: unknown) => Promise<void>) {
      db.exec('BEGIN');
      try { await task(sqlite); db.exec('COMMIT'); }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
  const filename = require.resolve('expo-sqlite');
  require.cache[filename] = { filename, loaded: true, exports: { openDatabaseAsync: async () => sqlite } } as NodeModule;
  const { usePlaceStore } = require('../src/presentation/stores/placeStore') as typeof import('../src/presentation/stores/placeStore');
  const { PostLocalDataSource } = require('../src/data/datasources/local/sqlite/PostLocalDataSource') as typeof import('../src/data/datasources/local/sqlite/PostLocalDataSource');
  const library = usePlaceStore.getState;
  const switchTo = (uid: string) => useAuthStore.getState().setUser({
    uid, displayName: uid, email: uid + '@example.com', tripsCount: 0, friendsCount: 0, savedCount: 0, createdAt: 1,
  });
  const settle = () => new Promise<void>(resolve => setImmediate(resolve));
  const [danang, hoian] = destinations;
  const saved = () => library().entries.filter(e => e.savedAt);
  switchTo('A');
  await settle();

  await t.test('Nhấn tim hai lần nhanh chỉ ghi một hàng, lưu địa điểm khác song song', async () => {
    const results = await Promise.all([library().toggle(danang), library().toggle(danang), library().toggle(hoian)]);
    assert.deepEqual(results, [true, false, true]);
    assert.equal(saved().length, 2);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM place_library').get()?.n, 2);
  });
  await t.test('Đánh giá cá nhân độc lập với nút tim và còn sau khi mở lại SQLite', async () => {
    assert.equal(await library().review(hoian, 6, 'ngoài thang điểm'), false);
    assert.equal(await library().review(hoian, 3, 'x'.repeat(501)), false);
    await library().review(hoian, 5, '  Đi bộ buổi tối  ');
    await library().toggle(hoian);
    db.close();
    db = new DatabaseSync(path);
    await library().restore();
    assert.equal(saved().length, 1);
    const entry = library().entries.find(e => e.id === hoian.id);
    assert.equal(entry?.note, 'Đi bộ buổi tối');
    assert.equal(entry?.stars, 5);
    await library().toggle(hoian);
    await library().review(hoian, 0, '');
    assert.equal(saved().length, 2);
    await library().toggle(hoian);
    assert.equal(library().entries.length, 1);
  });
  await t.test('Đổi tài khoản khi thao tác chưa xong không rò dữ liệu hay bộ lọc', async () => {
    library().filter({ savedOnly: true, query: 'Biển' });
    library().setTab('saved');
    const late = library().toggle(resolvePlace({ title: 'Mũi Né' })!);
    switchTo('B');
    assert.equal(library().entries.length, 0);
    await late;
    await settle();
    assert.equal(library().entries.length, 0);
    assert.equal(library().tab, 'posts');
    assert.equal(library().filters.query, '');
    await library().toggle(danang);
    await library().review(danang, 3, 'B');
    switchTo('A');
    await settle();
    assert.equal(saved().length, 2);
    assert.ok(!library().entries.some(e => e.note === 'B'));
    useAuthStore.getState().logout();
    assert.equal(await library().toggle(hoian), false);
    assert.equal(library().entries.length, 0);
  });
  await t.test('Lỗi SQLite không làm tăng số đã lưu, mở khóa cho lần thử lại', async () => {
    switchTo('B');
    await settle();
    db.exec("CREATE TRIGGER block_save BEFORE INSERT ON place_library BEGIN SELECT RAISE(ABORT, 'full'); END");
    await assert.rejects(library().toggle(hoian), /full/);
    assert.equal(saved().length, 1);
    assert.deepEqual(library().pending, []);
    db.exec('DROP TRIGGER block_save');
    assert.equal(await library().toggle(hoian), true);
    assert.equal(saved().length, 2);
  });
  await t.test('Profile đọc đúng bài của chủ tài khoản gồm cả bài đang chờ gửi', async () => {
    const cache = new PostLocalDataSource();
    for (const uid of ['A', 'B']) {
      await cache.savePost({
        id: uid, authorUid: uid, authorName: uid, authorAvatar: '', createdAt: Date.now(),
        imageUrl: '', likesCount: 0, commentsCount: 0, isSynced: false,
        timeAgo: 'now', destinationTag: 'Hội An', caption: 'Test',
      });
    }
    assert.deepEqual((await cache.getByAuthor('A')).map(p => p.id), ['A']);
    assert.equal((await cache.getByAuthor('B'))[0].isSynced, false);
  });
});
