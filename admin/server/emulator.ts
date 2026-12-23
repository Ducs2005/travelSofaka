import assert from 'node:assert/strict';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { firebaseStore } from './firebase';
import { authorize } from './actions';

const project = 'demo-sofaka';
const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const dbHost = process.env.FIRESTORE_EMULATOR_HOST;
if (![host, dbHost].every((x) => x && /^(127\.0\.0\.1|localhost):\d+$/.test(x))) {
  throw Error('Run only with local Auth and Firestore emulators.');
}
const store = firebaseStore(project, new Set(['admin']));
const db = getFirestore();
const auth = getAuth();
const base = 'http://' + dbHost + '/v1/projects/' + project + '/databases/(default)/documents/';
async function login(uid: string) {
  const email = uid + '@example.org',
    password = crypto.randomUUID();
  await auth.createUser({ uid, email, password });
  const response = await fetch(
    'http://' + host + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  assert.ok(response.ok);
  return (await response.json()).idToken as string;
}
const token = await login('member');
const admin = await login('admin');
assert.equal(await store.identify(admin), 'admin');
const uid = await store.identify(token);
assert.throws(() => authorize(uid, new Set(['admin'])));
const client = async (path: string, method = 'GET', fields?: object) =>
  fetch(base + path, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: fields ? JSON.stringify({ fields }) : undefined,
  });
const place = (await store.snapshot()).destinations[0];
await store.change('admin', { kind: 'destinations', place });
assert.equal((await client('destinations/' + place.id)).status, 200);
assert.equal((await client('destinations/' + place.id, 'PATCH', {})).status, 403);
assert.equal((await client('adminAudit')).status, 403);
const post = 'posts/test';
const fields = { authorUid: { stringValue: uid }, commentsCount: { integerValue: '1' } };
assert.equal((await client(post, 'PATCH', fields)).status, 200);
await db.doc(post + '/comments/one').set({ authorUid: uid, body: 'test' });
const c = { kind: 'comments', id: 'one', postId: 'test', hide: true, reason: 'test' } as const;
await store.change('admin', c);
assert.equal((await db.doc(post).get()).get('commentsCount'), 0);
assert.equal((await client(post + '/hiddenComments/one')).status, 403);
await store.change('admin', { ...c, hide: false });
assert.equal((await db.doc(post).get()).get('commentsCount'), 1);
const hide = { kind: 'posts', id: 'test', hide: true, reason: 'test' } as const;
await store.change('admin', hide);
assert.equal((await client(post, 'PATCH', fields)).status, 403);
assert.equal((await client(post + '/comments/one')).status, 403);
assert.equal((await client('hiddenPosts/test')).status, 403);
assert.equal((await store.snapshot()).posts[0].hidden, true);
await store.change('admin', { ...hide, hide: false });
assert.equal((await client(post + '/comments/one')).status, 200);
await store.change('admin', { kind: 'accounts', id: uid, hide: true, reason: 'test' });
assert.equal((await auth.getUser(uid)).disabled, true);
await assert.rejects(store.identify(token));
await store.change('admin', { kind: 'accounts', id: uid, hide: false, reason: 'test' });
assert.equal((await auth.getUser(uid)).disabled, false);
assert.equal((await store.snapshot()).audit.length, 7);
console.log('Firebase integration OK');
await db.terminate();
