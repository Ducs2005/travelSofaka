/// <reference types="node" />
import { strict as assert } from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, existsSync, copyFileSync, statSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import type { UserProfile } from '../src/domain/entities/user';
import type { TravelPost } from '../src/domain/entities/post';
import { useAuthStore } from '../src/presentation/stores/authStore';
const dir = mkdtempSync(join(tmpdir(), 'integrity-'));
const file = join(dir, 'test.db');
let db = new DatabaseSync(file);
type Args = (string | number | null)[];
const sqlite = {
  execAsync: async (sql: string) => db.exec(sql),
  runAsync: async (sql: string, args: Args = []) => db.prepare(sql).run(...args),
  getAllAsync: async (sql: string, args: Args = []) => db.prepare(sql).all(...args),
  getFirstAsync: async (sql: string, args: Args = []) => db.prepare(sql).get(...args),
  async withExclusiveTransactionAsync(task: (tx: unknown) => Promise<void>) {
    db.exec('BEGIN');
    try {
      await task(sqlite);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },
};

// Use the app's database initialization, queries, repositories and stores.
// Only native APIs, network services are substituted.
function stub(name: string, exports: object) {
  const filename = require.resolve(name);
  require.cache[filename] = { filename, loaded: true, exports } as NodeModule;
}
const base = '../src/data/datasources/';
const auth: { currentUser: { uid: string } | null } = { currentUser: null };
stub('expo-sqlite', { openDatabaseAsync: async () => sqlite });
stub('../src/core/firebase/firebaseConfig', { auth });
stub('expo-file-system/legacy', {
  documentDirectory: dir + '/',
  copyAsync: async ({ from, to }: { from: string; to: string }) => copyFileSync(from, to),
  getInfoAsync: async (uri: string) => ({ exists: existsSync(uri), size: statSync(uri).size }),
  deleteAsync: async (uri: string) => rmSync(uri, { force: true }),
});
let network: (state: { isConnected: boolean }) => void;
stub('@react-native-community/netinfo', {
  fetch: async () => ({ isConnected: false }),
  addEventListener: (listener: typeof network) => { network = listener; return () => {}; },
});
const uploaded = 'https://example.org/post.jpg';
const sent: string[] = [];
const reactions: string[] = [];
let upload = async () => uploaded;
let failPublish = false;
let uploadCount = 0;
let feed = async (): Promise<unknown[]> => [];
const publishedPosts = new Map<string, TravelPost>();
stub(base + 'remote/storage/PostImageStorage', { createPostImageStorage: () => ({
  uploadPostImage: async (uri: string) => {
    uploadCount++;
    assert.equal(readFileSync(uri, 'utf8'), 'photo');
    return upload();
  },
}) });
stub(base + 'remote/firestore/PostRemoteDataSource', { PostRemoteDataSource: class {
  async getFeedPosts() { return [...await feed(), ...publishedPosts.values()]; }
  async upsertPost(post: TravelPost) {
    assert.equal(post.authorUid, auth.currentUser?.uid);
    assert.equal(post.imageUrl, uploaded);
    assert.ok(!('localImageUri' in post));
    assert.ok(!('uploadedUrl' in post) && !('preserved' in post));
    if (failPublish) throw Error('offline');
    publishedPosts.set(post.id, post);
    sent.push(post.id);
  }
  async likePost(id: string) { reactions.push(auth.currentUser?.uid + '/' + id); }
  async deletePost(id: string) { publishedPosts.delete(id); }
} });
stub(base + 'remote/firestore/ExpenseRemoteDataSource', { ExpenseRemoteDataSource: class {} });
stub(base + 'remote/firestore/TripRemoteDataSource', { TripRemoteDataSource: class {} });

const { useSocialStore } = require('../src/presentation/stores/socialStore') as typeof import('../src/presentation/stores/socialStore');
const { syncEngine } = require(base + 'sync') as typeof import('../src/data/datasources/sync');
const { getDatabase, initDatabase } = require(base + 'local/sqlite/database') as typeof import('../src/data/datasources/local/sqlite/database');
const { SyncQueueLocalDataSource } = require(base + 'local/sqlite/SyncQueueLocalDataSource') as typeof import('../src/data/datasources/local/sqlite/SyncQueueLocalDataSource');
const { PostLocalDataSource } = require(base + 'local/sqlite/PostLocalDataSource') as typeof import('../src/data/datasources/local/sqlite/PostLocalDataSource');
const queue = new SyncQueueLocalDataSource();
const social = useSocialStore.getState;
const pick = join(dir, 'picker.jpg');
const input = { localImageUri: pick, caption: 'Bài đang chờ', destinationTag: 'Huế' };
const copies = () => readdirSync(dir).filter(name => name.startsWith('pending-'));
const settle = () => new Promise<void>(resolve => setImmediate(resolve));
async function login(uid?: string) {
  auth.currentUser = uid ? { uid } : null;
  useAuthStore.getState().setUser(uid ? { uid, displayName: uid } as UserProfile : null);
  await settle();
}

test('Cách ly tài khoản và bảo vệ ảnh trong SQLite', async t => {
  const stop = syncEngine.start();
  t.after(() => { stop(); db.close(); rmSync(dir, { recursive: true, force: true }); });
  await t.test('Nâng cấp hàng đợi cũ, không lấy tác giả làm người thích', async () => {
    db.exec(`CREATE TABLE sync_queue (id TEXT PRIMARY KEY, table_name TEXT, action TEXT,
      payload_json TEXT, created_at INTEGER, retry_count INTEGER);
      INSERT INTO sync_queue VALUES ('i','posts','INSERT','{"authorUid":"A"}',1,5),
      ('u','posts','UPDATE','{"authorUid":"A"}',2,1),
      ('t','trips','UPDATE','{"creatorUid":"B"}',3,0)`);
    await initDatabase(await getDatabase());
    assert.equal((await queue.getPending()).length, 0);
    await login('A');
    assert.deepEqual((await queue.getPaused()).map(x => x.id), ['i']);
    assert.equal((await queue.getPending()).length, 0);
    await login('B');
    await queue.remove('i');
    await queue.incrementRetry('i');
    assert.equal(db.prepare("SELECT retry_count FROM sync_queue WHERE id='i'").get()?.retry_count, 5);
    assert.deepEqual((await queue.getPending()).map(x => x.id), ['t']);
    assert.equal(db.prepare("SELECT owner_uid FROM sync_queue WHERE id='u'").get()?.owner_uid, null);
    db.exec('DELETE FROM sync_queue');
  });
  await login('A');
  await t.test('Chuyển ảnh tồn từ phiên bản cũ một lần, giữ ảnh gốc và số lần thử', async () => {
    writeFileSync(pick, 'old');
    const legacy = { id: 'post_123_abc', authorUid: 'A', localImageUri: pick };
    db.prepare("INSERT INTO sync_queue VALUES ('old','posts','INSERT',?,0,5,NULL)").run(JSON.stringify(legacy));
    await initDatabase(await getDatabase());
    await initDatabase(await getDatabase());
    const [paused] = await queue.getPaused();
    assert.equal(paused.retryCount, 5);
    assert.equal(copies().length, 1);
    assert.equal(readFileSync(JSON.parse(paused.payloadJson).localImageUri, 'utf8'), 'old');
    assert.ok(existsSync(pick));
    db.exec('DELETE FROM sync_queue');
    rmSync(join(dir, copies()[0]));
    rmSync(pick);
  });
  await t.test('Thiếu ảnh hoặc lỗi ghi hàng đợi không để bài hay bản sao mồ côi', async () => {
    await assert.rejects(social().publishPost(input));
    writeFileSync(pick, 'photo');
    db.exec("CREATE TRIGGER fail BEFORE INSERT ON sync_queue BEGIN SELECT RAISE(ABORT,'blocked'); END");
    await assert.rejects(social().publishPost(input), /blocked/);
    db.exec('DROP TRIGGER fail');
    assert.equal(db.prepare('SELECT COUNT(*) n FROM posts_cache').get()?.n, 0);
    assert.deepEqual(copies(), []);
    assert.ok(existsSync(pick));
  });
  const post = await social().publishPost(input);
  await t.test('Xóa ảnh tạm, đóng và mở lại SQLite vẫn đọc được ảnh', async () => {
    assert.notEqual(post.imageUrl, pick);
    rmSync(pick);
    db.close();
    db = new DatabaseSync(file);
    await initDatabase(await getDatabase());
    assert.equal(readFileSync(post.imageUrl, 'utf8'), 'photo');
    assert.equal(JSON.parse((await queue.getPending())[0].payloadJson).localImageUri, post.imageUrl);
  });
  db.exec('UPDATE sync_queue SET retry_count=5');
  await t.test('Đổi tài khoản khi đang tải, kết quả cũ không được nhập vào phiên mới', async () => {
    let resolve!: (rows: unknown[]) => void;
    feed = () => new Promise(done => { resolve = done; });
    const pending = social().loadFeed();
    await settle();
    await login('B');
    resolve([]);
    await pending;
    assert.deepEqual(social().posts, []);
    feed = async () => { throw Error('offline'); };
    await social().loadFeed();
    assert.ok(!social().posts.some(p => p.id === post.id));
    assert.equal(social().pausedCount, 0);
    assert.equal((await queue.getPaused()).length, 0);
    network({ isConnected: true });
    await settle();
    await syncEngine.retryPaused();
    assert.deepEqual(sent, []);
    network({ isConnected: false });
  });
  const publicPost = {
    id: 'public-post', authorUid: 'remote', authorName: 'Remote',
    authorAvatar: '', destinationTag: 'Huế', caption: 'Từ Firestore',
    imageUrl: uploaded, likesCount: 2, commentsCount: 0,
    createdAt: 1, timeAgo: '', isSynced: true,
  };
  await t.test('Bảng tin trống từ Firestore loại bài cũ và dữ liệu mẫu khỏi cache bảng tin', async () => {
    const local = new PostLocalDataSource();
    await local.savePost({ ...publicPost, id: 'post_seed_hoian' });
    await initDatabase(await getDatabase());
    assert.equal(db.prepare("SELECT id FROM posts_cache WHERE id='post_seed_hoian'").get(), undefined);

    feed = async () => [publicPost];
    await social().loadFeed();
    assert.deepEqual(social().posts.map(item => item.id), [publicPost.id]);

    feed = async () => { throw Error('offline'); };
    await social().loadFeed();
    assert.deepEqual(social().posts.map(item => item.id), [publicPost.id]);

    feed = async () => [];
    await social().loadFeed();
    assert.deepEqual(social().posts, []);
    assert.deepEqual((await local.getByAuthor(publicPost.authorUid)).map(item => item.id), [publicPost.id]);

    feed = async () => { throw Error('offline'); };
    await social().loadFeed();
    assert.deepEqual(social().posts, []);
    assert.equal(social().error, 'Không tải được bảng tin.');
  });
  await t.test('Lượt thích gắn với người thao tác, đăng xuất xóa trạng thái và chặn gửi', async () => {
    feed = async () => [publicPost];
    await social().loadFeed();
    const id = social().posts[0].id;
    const likes = social().posts[0].likesCount;
    await social().toggleLike(id);
    assert.equal((await queue.getPending()).length, 1);
    await login();
    assert.deepEqual(social().likedPostIds, []);
    assert.equal(await queue.countPending(), 0);
    await assert.rejects(social().publishPost(input));
    await login('A');
    await social().loadFeed();
    assert.deepEqual(social().likedPostIds, []);
    assert.equal(social().posts.find(p => p.id === id)?.likesCount, likes);
    assert.ok(social().posts.some(p => p.id === post.id));
    await login('B');
    await social().loadFeed();
    assert.deepEqual(social().likedPostIds, [id]);
    assert.equal(social().posts.find(p => p.id === id)?.likesCount, likes + 1);
    network({ isConnected: true });
    await settle();
    assert.deepEqual(reactions, ['B/' + id]);
    assert.deepEqual(sent, []);
  });
  await t.test('Đổi tài khoản trong lúc tải ảnh, giữ nguyên bản sao và số lần thử', async () => {
    await login('A');
    let finish!: (url: string) => void;
    upload = () => new Promise(done => { finish = done; });
    const run = syncEngine.retryPaused();
    await settle();
    await login('B');
    finish(uploaded);
    await run;
    await settle();
    assert.deepEqual(sent, []);
    assert.ok(existsSync(post.imageUrl));
    await login('A');
    assert.equal((await queue.getPaused())[0].retryCount, 5);
  });
  await t.test('Nhấn thử lại hai lần, đúng một bài được gửi, thay URI và dọn bản sao', async () => {
    upload = async () => uploaded;
    await Promise.all([syncEngine.retryPaused(), syncEngine.retryPaused()]);
    await settle();
    assert.deepEqual(sent, [post.id]);
    assert.equal(uploadCount, 1);
    assert.deepEqual(copies(), []);
    assert.equal((await queue.getPaused()).length, 0);
    await login('B');
    await social().loadFeed();
    assert.equal(social().posts.find(p => p.id === post.id)?.imageUrl, uploaded);
  });
  await t.test('Lỗi sau khi tải ảnh vẫn giữ ảnh và URL để thử lại mà không tải hai lần', async () => {
    network({ isConnected: false });
    writeFileSync(pick, 'photo');
    const next = await social().publishPost(input);
    failPublish = true;
    const warn = console.warn;
    try {
      console.warn = () => {};
      network({ isConnected: true });
      await settle();
    } finally { console.warn = warn; }
    const [item] = await queue.getPending();
    assert.equal(item.retryCount, 1);
    assert.equal(JSON.parse(item.payloadJson).uploadedUrl, uploaded);
    assert.ok(existsSync(next.imageUrl));
    failPublish = false;
    await syncEngine.syncNow();
    await settle();
    assert.equal(uploadCount, 2);
    assert.deepEqual(sent, [post.id, next.id]);
    assert.deepEqual(copies(), []);
    assert.ok(existsSync(pick));
  });
  await t.test('Xóa bài viết chính chủ: dọn bản nháp offline và chặn xóa bài người khác', async () => {
    network({ isConnected: false });
    await login('A');
    writeFileSync(pick, 'photo');
    const draft = await social().publishPost(input);
    assert.equal(copies().length, 1);
    // Đổi sang B không được xóa bài của A
    await login('B');
    await assert.rejects(social().deletePost(draft.id), /tác giả/);
    // A xóa bản nháp chưa đồng bộ -> dọn sạch cả ảnh copy lẫn sync_queue
    await login('A');
    await social().deletePost(draft.id);
    assert.deepEqual(copies(), []);
    assert.equal((await queue.getPending()).length, 0);
    // A xóa bài đã đồng bộ khi offline -> xếp lệnh DELETE và không hiện lại khi reload
    await social().deletePost(post.id);
    assert.ok(!social().posts.some(p => p.id === post.id));
    const delItems = await queue.getPending();
    assert.equal(delItems.length, 1);
    assert.equal(delItems[0].action, 'DELETE');
    network({ isConnected: true });
    await settle();
    assert.equal((await queue.getPending()).length, 0);
    assert.ok(!publishedPosts.has(post.id));
  });
});
