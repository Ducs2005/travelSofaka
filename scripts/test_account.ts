/// <reference types="node" />
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { RequestPasswordResetUseCase } from '../src/domain/usecases/auth/AuthUseCases';
import { useAuthStore } from '../src/presentation/stores/authStore';

const email = 'viet@example.com';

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
