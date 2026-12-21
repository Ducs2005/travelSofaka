import { drainSyncQueue, MAX_RETRY_COUNT } from '../src/data/datasources/sync/drainSyncQueue';
import { mergeFeedPosts } from '../src/data/repositories/feedMerge';
import { formatRelativeTime } from '../src/core/utils/relativeTime';
import type { SyncQueueItem } from '../src/domain/entities/sync';
import type { TravelPost } from '../src/domain/entities/post';

/** Hàng đợi giả lập bảng sync_queue của SQLite (chạy thuần Node, không cần thiết bị) */
function createFakeQueue(initial: SyncQueueItem[]) {
  let items = [...initial];
  return {
    items: () => items,
    getPending: async (limit: number = 50) => items.filter(item => item.retryCount < MAX_RETRY_COUNT).slice(0, limit),
    remove: async (id: string) => {
      items = items.filter((item) => item.id !== id);
    },
    incrementRetry: async (id: string) => {
      items = items.map((item) =>
        item.id === id ? { ...item, retryCount: item.retryCount + 1 } : item
      );
    },
    countPending: async () => items.filter(item => item.retryCount < MAX_RETRY_COUNT).length,
  };
}

function makeQueuedItem(
  id: string,
  createdAt: number,
  retryCount = 0,
  tableName: SyncQueueItem['tableName'] = 'posts'
): SyncQueueItem {
  return {
    id,
    tableName,
    action: 'INSERT',
    payloadJson: JSON.stringify({ id, createdAt, authorUid: 'user_lam_nguyen' }),
    createdAt,
    retryCount,
  };
}

function makePost(id: string, createdAt: number, isSynced = true): TravelPost {
  return {
    id,
    authorUid: 'user_lam_nguyen',
    authorName: 'Tùng Lâm',
    authorAvatar: 'https://example.com/avatar.jpg',
    destinationTag: 'Hoi An Ancient Town',
    imageUrl: 'https://example.com/image.jpg',
    caption: 'Cafe sáng bên sông Hoài',
    likesCount: 0,
    commentsCount: 0,
    timeAgo: 'Vừa xong',
    createdAt,
    isSynced,
  };
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 TESTING OFFLINE-FIRST SYNC ENGINE (Nguyễn Tùng Lâm)');
  console.log('====================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, desc: string) {
    total++;
    if (condition) {
      console.log(`✅ [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${desc}`);
    }
  }

  // TEST 1: Bài viết tạo lúc ngoại tuyến được đẩy lên cloud khi có mạng
  console.log('--- Test 1: Đồng bộ thành công bài viết đang chờ ---');
  const queue1 = createFakeQueue([makeQueuedItem('sync_1', 1000)]);
  const pushedIds: string[] = [];
  const result1 = await drainSyncQueue(queue1, async (item) => {
    pushedIds.push(item.id);
  });
  assert(result1.pushed === 1, `Đẩy được 1 bản ghi: pushed=${result1.pushed}`);
  assert(result1.failed === 0, `Không có bản ghi lỗi: failed=${result1.failed}`);
  assert(result1.remaining === 0, `Hàng đợi rỗng sau đồng bộ: remaining=${result1.remaining}`);
  assert(pushedIds[0] === 'sync_1', `Đúng bản ghi được đẩy lên: ${pushedIds[0]}`);

  // TEST 2: Mất mạng -> bản ghi vẫn nằm trong hàng đợi và tăng retry_count
  console.log('\n--- Test 2: Đồng bộ thất bại (mất mạng) ---');
  const queue2 = createFakeQueue([makeQueuedItem('sync_2', 2000)]);
  const result2 = await drainSyncQueue(queue2, async () => {
    throw new Error('Network request failed');
  });
  assert(result2.pushed === 0, `Không đẩy được bản ghi nào: pushed=${result2.pushed}`);
  assert(result2.failed === 1, `Ghi nhận 1 lần thất bại: failed=${result2.failed}`);
  assert(result2.remaining === 1, `Bản ghi vẫn nằm trong hàng đợi: remaining=${result2.remaining}`);
  assert(queue2.items()[0].retryCount === 1, `retry_count tăng lên 1: ${queue2.items()[0].retryCount}`);

  console.log('--- Test 3: Tạm dừng sau 5 lần lỗi ---');
  const queue3 = createFakeQueue([makeQueuedItem('sync_3', 3000, MAX_RETRY_COUNT - 1)]);
  const result3 = await drainSyncQueue(queue3, async () => {
    throw new Error('Permission denied');
  });
  assert(result3.failed === 1, `Ghi nhận thất bại: failed=${result3.failed}`);
  assert(result3.remaining === 0 && queue3.items()[0]?.retryCount === 5, 'Tạm dừng và giữ bản ghi');

  // TEST 4: Xử lý tuần tự nhiều bảng, một bản ghi lỗi không chặn bản ghi sau
  console.log('\n--- Test 4: Đồng bộ tuần tự posts → trips → expenses ---');
  const queue4 = createFakeQueue([
    makeQueuedItem('a_post', 4000, 0, 'posts'),
    makeQueuedItem('b_trip', 5000, 0, 'trips'),
    makeQueuedItem('c_expense', 6000, 0, 'expenses'),
  ]);
  const order: string[] = [];
  const result4 = await drainSyncQueue(queue4, async (item) => {
    order.push(item.id);
    if (item.id === 'a_post') throw new Error('Firestore unavailable');
  });
  assert(
    order.join(' → ') === 'a_post → b_trip → c_expense',
    `Thứ tự FIFO theo created_at: ${order.join(' → ')}`
  );
  assert(result4.pushed === 2, `Hai bản ghi sau vẫn đồng bộ được: pushed=${result4.pushed}`);
  assert(result4.failed === 1, `Một bản ghi lỗi: failed=${result4.failed}`);
  assert(result4.remaining === 1, `Chỉ còn bản ghi lỗi trong hàng đợi: remaining=${result4.remaining}`);

  // TEST 5: Gộp bảng tin offline-first
  console.log('\n--- Test 5: Gộp bảng tin SQLite + Firestore (offline-first) ---');
  const cachedPosts = [makePost('local_pending', 9000, false), makePost('remote_old', 1000, true)];
  const remotePosts = [makePost('remote_old', 1000, true), makePost('remote_new', 5000, true)];
  const merged = mergeFeedPosts(cachedPosts, remotePosts);
  assert(merged.length === 3, `Không nhân đôi bài đã có ở cả 2 nguồn: ${merged.length} bài`);
  assert(merged[0].id === 'local_pending', `Bài chờ đồng bộ luôn hiện đầu bảng tin: ${merged[0].id}`);
  assert(
    merged[1].id === 'remote_new' && merged[2].id === 'remote_old',
    `Sắp xếp mới nhất trước: ${merged.map((post) => post.id).join(' → ')}`
  );

  // TEST 6: Nhãn thời gian tương đối
  console.log('\n--- Test 6: Nhãn thời gian tương đối ---');
  const now = 1_700_000_000_000;
  assert(formatRelativeTime(now - 30_000, now) === 'Vừa xong', 'Under 1 minute -> "Vừa xong"');
  assert(formatRelativeTime(now - 5 * 60_000, now) === '5 phút trước', '5 minutes -> "5 phút trước"');
  assert(formatRelativeTime(now - 3 * 3_600_000, now) === '3 giờ trước', '3 hours -> "3 giờ trước"');
  assert(formatRelativeTime(now - 2 * 86_400_000, now) === '2 ngày trước', '2 days -> "2 ngày trước"');

  console.log('\n====================================================');
  await testRecovery(assert);
  console.log(`🎉 TEST SUMMARY: ${passed}/${total} assertions passed!`);
  console.log('====================================================');

  if (passed !== total) {
    process.exitCode = 1;
  }
}

// Run the production SQL and engine against a file. Replace native and cloud
// dependencies only in this standalone test process.
async function testRecovery(assert: (ok: boolean, label: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'sofaka-sync-'));
  const path = join(dir, 'test.db');
  let db = new DatabaseSync(path);
  const base = '../src/data/datasources/';
  const stub = (name: string, exports: object) => {
    const filename = require.resolve(name);
    require.cache[filename] = { filename, loaded: true, exports } as NodeModule;
  };
  try {
    db.exec(CREATE_SYNC_QUEUE_TABLE);
    type Params = (string | number)[];
    stub(base + 'local/sqlite/database', { getDatabase: async () => ({
      runAsync: async (sql: string, args: Params) => db.prepare(sql).run(...args),
      getAllAsync: async (sql: string, args: Params) => db.prepare(sql).all(...args),
      getFirstAsync: async (sql: string, args: Params) => db.prepare(sql).get(...args),
    }) });
    stub('../src/core/authStore', { useAuthStore: { getState: () => ({ user: { uid: 'user_lam_nguyen' } }) } });
    stub('../src/core/firebase/firebaseConfig', { auth: { currentUser: { uid: 'user_lam_nguyen' } } });
    stub(base + 'local/postImages', { discardCopy: async () => {} });
    stub('@react-native-community/netinfo', {});
    stub(base + 'remote/storage/PostImageStorage', { createPostImageStorage: () => ({
      uploadPostImage: async () => 'https://example.com/uploaded.jpg',
    }) });
    const sent: TravelPost[] = [];
    let fail = true;
    stub(base + 'remote/firestore/PostRemoteDataSource', {
      PostRemoteDataSource: class {
        async upsertPost(post: TravelPost) {
          sent.push(post);
          if (fail) throw Error('Simulated failure');
        }
      },
    });
    const deleted: string[] = [];
    stub(base + 'remote/firestore/TripRemoteDataSource', { TripRemoteDataSource: class {
      async deleteTrip(id: string, uid: string) { deleted.push(id + '/' + uid); }
    } });
    stub(base + 'remote/firestore/ExpenseRemoteDataSource', { ExpenseRemoteDataSource: class {
      async deleteExpense(id: string, tripId: string) { deleted.push(id + '/' + tripId); }
    } });
    stub(base + 'local/sqlite/PostLocalDataSource', {
      PostLocalDataSource: class { async markSynced() {} },
    });
    const { SyncQueueLocalDataSource } = require(base + 'local/sqlite/SyncQueueLocalDataSource') as
      typeof import('../src/data/datasources/local/sqlite/SyncQueueLocalDataSource');
    const { SyncEngine } = require(base + 'sync/SyncEngine') as
      typeof import('../src/data/datasources/sync/SyncEngine');
    const queue = new SyncQueueLocalDataSource();
    const original = await queue.enqueue('posts', 'INSERT', {
      ...makePost('stable', 100, false), localImageUri: 'file:///photo.jpg',
    });
    const reject = async () => { throw Error('Simulated failure'); };
    for (let i = 0; i < 5; i++) await drainSyncQueue(queue, reject);
    db.close();
    db = new DatabaseSync(path);
    const restarted = new SyncQueueLocalDataSource();
    const [paused] = await restarted.getPaused();
    assert(paused?.id === original.id && paused.retryCount === 5 &&
      paused.payloadJson === original.payloadJson, 'Mở lại SQLite giữ nguyên ID, ảnh và nội dung');
    const next = await restarted.enqueue('posts', 'INSERT', makePost('next', 101));
    assert((await restarted.getPending(1))[0]?.id === next.id, 'Lọc trước LIMIT');
    let connect!: (state: { isConnected: boolean }) => void;
    const engine = new SyncEngine(restarted, undefined, undefined, undefined, undefined, undefined, {
      fetch: async () => ({ isConnected: false }),
      addEventListener: listener => { connect = listener; return () => {}; },
    });
    const stop = engine.start();
    await engine.retryPaused();
    assert(!sent.length && (await restarted.getPaused())[0].retryCount === 5, 'Không gửi khi offline');
    const automatic = new Promise<void>(resolve => engine.subscribe(() => resolve()));
    fail = false;
    connect({ isConnected: true });
    const deadline = setTimeout(() => { throw Error('Automatic sync timed out'); }, 5000);
    await automatic;
    clearTimeout(deadline);
    assert(sent.length === 1 && sent[0].id === 'next', 'Lần tự động thứ 6 chỉ gửi mục sau');
    const counts = await engine.getCounts();
    assert(counts.pausedCount === 1 && counts.pendingCount === 0, 'Đếm riêng mục tạm dừng');
    fail = true;
    const warn = console.warn;
    try {
      console.warn = () => {};
      const failed = await engine.retryPaused();
      assert(failed.failed === 1 && (await restarted.getPaused())[0]?.id === original.id,
        'Thử lại thất bại giữ nguyên bản ghi');
    } finally { console.warn = warn; }
    await engine.syncNow();
    assert(sent.length === 2, 'Không tự gửi lại mục vẫn đang lỗi');
    fail = false;
    const first = engine.retryPaused();
    assert(engine.getStatus().isSyncing, 'Khóa ngay khi bắt đầu gửi');
    await Promise.all([first, engine.retryPaused(), engine.syncNow()]);
    assert(sent.length === 3 && sent[2].id === 'stable' && sent[2].imageUrl.endsWith('uploaded.jpg')
      && !('localImageUri' in sent[2]), 'Nhấn đôi chỉ gửi một lần với ID cũ và URL ảnh từ xa');
    assert(!engine.getStatus().isSyncing && (await restarted.getCounts()).pausedCount === 0 &&
      await restarted.countPending() === 0, 'Thành công mới xóa và mở khóa');
    await restarted.enqueue('expenses', 'DELETE', { id: 'bill', tripId: 'trip' });
    await restarted.enqueue('trips', 'DELETE', { id: 'trip', creatorUid: 'owner' });
    const outcome = await engine.syncNow();
    assert(outcome.pushed === 2 && outcome.remaining === 0, 'Xóa thành công dọn sạch hàng đợi');
    assert(deleted.join(',') === 'bill/trip,trip/owner', 'Gửi đúng lệnh xóa và đúng ID, không ghi lại bản cũ');
    stop();
  } finally {
    db.close();
    rmSync(dir, { recursive: true });
  }
}

runTests().catch((error) => {
  console.error('❌ Test suite crashed:', error);
  process.exitCode = 1;
});
/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CREATE_SYNC_QUEUE_TABLE } from '../src/data/datasources/local/sqlite/schema';
