/// <reference types="node" />
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { RequestPasswordResetUseCase } from '../src/domain/usecases/auth/AuthUseCases';
import { useAuthStore } from '../src/presentation/stores/authStore';
import { saveProfile } from '../src/presentation/screens/profile/saveProfile';

const email = 'viet@example.com';

test('Ảnh đại diện chỉ lưu URL đã tải lên, sửa chữ giữ nguyên ảnh và thống kê', async () => {
  const account = { uid: 'P', email, displayName: 'P', tripsCount: 2, friendsCount: 3, savedCount: 4, createdAt: 1 };
  useAuthStore.getState().setUser(account);
  const url = 'https://example.com/avatar.jpg';
  await saveProfile('P', { displayName: ' Việt ', photoUri: 'file:///private.jpg' }, async () => url, async changes => {
    assert.equal(changes.avatarUrl, url);
    assert.ok(!JSON.stringify(changes).includes('file:'));
  });
  await saveProfile('P', { displayName: 'Minh', location: ' Hà Nội ' },
    async () => assert.fail('Không cần tải lại ảnh'), async () => {});
  assert.deepEqual(useAuthStore.getState().user, {
    ...account, displayName: 'Minh', location: 'Hà Nội', bio: '', avatarUrl: url,
  });
});

test('Không cập nhật hồ sơ khi tải ảnh lỗi, hủy phiên hoặc tên trống', async () => {
  const account = { uid: 'P', email, displayName: 'P', tripsCount: 0, friendsCount: 0, savedCount: 0, createdAt: 1 };
  useAuthStore.getState().setUser(account);
  const draft = { displayName: 'New', photoUri: 'file:///avatar.jpg' };
  let writes = 0;
  const persist = async () => { writes++; };
  await assert.rejects(saveProfile('P', draft, async () => { throw Error('offline'); }, persist), /offline/);
  await assert.rejects(saveProfile('P', { displayName: '  ' }, async () => '', persist));
  assert.equal(useAuthStore.getState().user?.displayName, 'P');
  await assert.rejects(saveProfile('P', draft, async () => {
    useAuthStore.getState().setUser({ ...account, uid: 'Q' });
    return 'https://example.com/avatar.jpg';
  }, persist), /Tài khoản/);
  assert.equal(writes, 0);
  assert.equal(useAuthStore.getState().user?.uid, 'Q');
});

test('Email sai định dạng không gọi Firebase', async () => {
  let calls = 0;
  const reset = new RequestPasswordResetUseCase({
    async requestPasswordReset() { calls++; },
  });
  for (const input of ['', 'viet', 'viet@', 'a b@example.com', 'a@@example.com', 'a@b..com']) {
    await assert.rejects(reset.execute(input), /email hợp lệ/);
  }
  assert.equal(calls, 0);
});

test('Bỏ khoảng trắng và cho thử lại sau khi mất mạng', async () => {
  const calls: string[] = [];
  const reset = new RequestPasswordResetUseCase({
    async requestPasswordReset(value) {
      calls.push(value);
      if (calls.length === 1) throw { code: 'auth/network-request-failed' };
    },
  });
  await assert.rejects(reset.execute(email), /Kiểm tra mạng/);
  await reset.execute('  ' + email + ' ');
  assert.deepEqual(calls, [email, email]);
});

test('Phản hồi giống nhau khi tài khoản tồn tại, bị khóa hoặc không tồn tại', async () => {
  for (const code of [null, 'auth/user-not-found', 'auth/user-disabled']) {
    const reset = new RequestPasswordResetUseCase({
      async requestPasswordReset() { if (code) throw { code }; },
    });
    assert.equal(await reset.execute(email), undefined);
  }
});

test('Giới hạn gửi và lỗi bất ngờ không trả thông tin nội bộ', async () => {
  for (const code of ['auth/too-many-requests', 'auth/internal-error']) {
    const reset = new RequestPasswordResetUseCase({
      async requestPasswordReset() { throw { code, message: email }; },
    });
    await assert.rejects(reset.execute(email), code === 'auth/too-many-requests'
      ? /^Error: Có quá nhiều yêu cầu\. Vui lòng thử lại sau\.$/
      : /^Error: Không thể gửi yêu cầu\. Vui lòng thử lại sau\.$/);
  }
});

test('Lưu giữ nguyên thống kê và bỏ qua kết quả về muộn sau đổi tài khoản', () => {
  const { setUser, applyProfileEdit, logout } = useAuthStore.getState();
  const user = {
    uid: 'A', email, displayName: 'A', tripsCount: 4, friendsCount: 3, savedCount: 2, createdAt: 1,
  };
  const edit = { displayName: 'Việt', bio: 'Du lịch', location: 'Huế' };
  setUser(user);
  applyProfileEdit('A', edit);
  assert.deepEqual(useAuthStore.getState().user, { ...user, ...edit });
  logout();
  applyProfileEdit('A', edit);
  assert.equal(useAuthStore.getState().user, null);
  const other = { ...user, uid: 'B', displayName: 'B' };
  setUser(other);
  applyProfileEdit('A', edit);
  assert.deepEqual(useAuthStore.getState().user, other);
  logout();
});

test('Trạng thái khởi tạo phiên (isAuthReady) hoạt động nhất quán khi đăng nhập và đăng xuất', () => {
  const store = useAuthStore.getState();
  store.setAuthReady(false);
  assert.equal(useAuthStore.getState().isAuthReady, false);

  store.setUser({
    uid: 'S1', email, displayName: 'Session User', tripsCount: 0, friendsCount: 0, savedCount: 0, createdAt: 1,
  });
  assert.equal(useAuthStore.getState().isAuthReady, true);
  assert.equal(useAuthStore.getState().isAuthenticated, true);

  store.logout();
  assert.equal(useAuthStore.getState().isAuthReady, true);
  assert.equal(useAuthStore.getState().isAuthenticated, false);
  assert.equal(useAuthStore.getState().user, null);
});
