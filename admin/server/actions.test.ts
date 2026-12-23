import test from 'node:test';
import assert from 'node:assert/strict';
import { authorize, command, Problem } from './actions';
import { demoStore } from './demo';
import { mergeCatalog } from '../../src/presentation/screens/explore/destinations';

test('Only allowlisted UIDs can administer, and admin accounts are protected', () => {
  const admins = new Set(['alice', 'bob']);
  const lock = { kind: 'accounts', id: 'bob', hide: true, reason: 'review' } as const;
  assert.throws(() => authorize('guest', admins), Problem);
  assert.throws(() => authorize('alice', admins, lock), Problem);
  assert.throws(() => authorize('bob', admins, lock), Problem);
  authorize('alice', admins, { ...lock, id: 'guest' });
});

test('Actions validate document IDs, reasons and destination fields', () => {
  const place = mergeCatalog([])[0];
  const valid = (patch: object) =>
    command.safeParse({ kind: 'destinations', place: { ...place, ...patch } }).success;
  assert.ok(valid({}));
  for (const patch of [
    { dailyBudget: 0 },
    { dailyBudget: 1.1 },
    { image: 'javascript:alert(1)' },
    { category: 'All' },
    { id: 'a/b/c' },
    { name: '  ' },
  ]) {
    assert.equal(valid(patch), false);
  }
  assert.equal(command.safeParse({ kind: 'posts', hide: true, id: 'ok', reason: '  ' }).success, false);
  assert.equal(
    command.safeParse({ kind: 'comments', hide: true, id: 'ok', postId: '../x', reason: 'test' }).success,
    false,
  );
  assert.equal(
    command.safeParse({ kind: 'expenses', hide: true, id: 'ok', reason: 'test' }).success,
    false,
  );
});

test('Moderation updates counts, rejects conflicting changes, and records the actor', async () => {
  const store = demoStore();
  const data = await store.snapshot();
  const post = data.posts.find((p) => !p.hidden && p.comments)!;
  const comment = data.comments.find((c) => c.postId === post.id)!;
  const hide = { kind: 'comments', id: comment.id, postId: post.id, hide: true, reason: 'spam' } as const;
  const count = post.comments;
  await store.change('alice', hide);
  assert.equal(post.comments, count - 1);
  await assert.rejects(store.change('alice', hide), Problem);
  await store.change('alice', { ...hide, hide: false });
  assert.equal(post.comments, count);
  assert.equal(data.audit.length, 2);
  assert.equal(data.audit[0].actor, 'alice');
});
