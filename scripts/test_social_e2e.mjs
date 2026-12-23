/**
 * Kiểm thử end-to-end backend cho module Social (SOC-03) trên project Firebase thật.
 * LƯU Ý: script TẠO 1 tài khoản test trong Firebase Auth (email e2e.social.*).
 * Xoá tài khoản đó trong Console → Authentication nếu không cần nữa.
 *  1. Tạo người dùng test qua Firebase Auth REST
 *  2. Upload 1 ảnh thật lên Cloudinary (đúng đường app dùng)
 *  3. Ghi document `posts` bằng idToken (kiểm tra Firestore rules)
 *  4. Đọc lại bảng tin
 *  5. Thả tim (increment likesCount) — kiểm tra rule ngoại lệ
 *  6. Bình luận vào subcollection + tăng commentsCount
 *  7. Kiểm tra rules CHẶN khi mạo danh tác giả khác
 *  8. Dọn dẹp document test
 */
import fs from 'node:fs';
import path from 'node:path';

const repo = process.cwd();
const env = Object.fromEntries(
  fs
    .readFileSync(path.join(repo, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i), l.slice(i + 1)];
    })
);

const API_KEY = env.EXPO_PUBLIC_FIREBASE_API_KEY;
const PROJECT = env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
const CLOUD = env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
const PRESET = env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

let pass = 0;
let fail = 0;
function check(ok, desc, extra = '') {
  if (ok) {
    pass += 1;
    console.log(`✅ [PASS] ${desc} ${extra}`);
  } else {
    fail += 1;
    console.error(`❌ [FAIL] ${desc} ${extra}`);
  }
}

// ---------- 1. Đăng ký người dùng test ----------
const email = `e2e.social.${Date.now()}@travelsofaka-e2e.dev`;
const password = 'TestE2E#2026';
const signUpRes = await fetch(
  `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  }
);
const signUp = await signUpRes.json();
if (!signUp.idToken) {
  console.error('Không tạo được user test:', JSON.stringify(signUp).slice(0, 300));
  process.exit(1);
}
const uid = signUp.localId;
const auth = { Authorization: `Bearer ${signUp.idToken}`, 'Content-Type': 'application/json' };
console.log(`Người dùng test: ${email} (uid=${uid})\n`);

// ---------- 2. Upload ảnh lên Cloudinary ----------
const imgBytes = new Uint8Array(
  await (await fetch('https://images.unsplash.com/photo-1583417319070-4a69db38a482?w=1200&q=80')).arrayBuffer()
);
const cloudForm = new FormData();
cloudForm.append('upload_preset', PRESET);
cloudForm.append('file', new Blob([imgBytes], { type: 'image/jpeg' }), 'e2e_post.jpg');
const cloudRes = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, {
  method: 'POST',
  body: cloudForm,
});
const cloud = await cloudRes.json();
check(cloudRes.status === 200 && !!cloud.secure_url, `Cloudinary upload (${cloudRes.status})`, cloud.secure_url ?? '');
if (!cloud.secure_url) process.exit(1);

// ---------- 3. Ghi document posts ----------
const postId = `e2e_post_${Date.now()}`;
const payload = {
  fields: {
    authorUid: { stringValue: uid },
    authorName: { stringValue: 'E2E Test' },
    authorAvatar: { stringValue: 'https://res.cloudinary.com/demo/image/upload/sample.jpg' },
    destinationTag: { stringValue: '📍 Hoi An Ancient Town' },
    caption: { stringValue: 'Kiểm thử end-to-end: tạo bài viết từ API' },
    imageUrl: { stringValue: cloud.secure_url },
    likesCount: { integerValue: '0' },
    commentsCount: { integerValue: '0' },
    createdAt: { timestampValue: new Date().toISOString() },
  },
};
const createRes = await fetch(`${BASE}/posts/${postId}`, {
  method: 'PATCH',
  headers: auth,
  body: JSON.stringify(payload),
});
check(createRes.status === 200, `Tạo post trong Firestore (${createRes.status})`, createRes.status === 200 ? '' : (await createRes.text()).slice(0, 200));

// ---------- 4. Đọc bảng tin (orderBy createdAt desc) ----------
const listRes = await fetch(`${BASE}/posts?pageSize=5&orderBy=createdAt%20desc`, { headers: auth });
const list = await listRes.json();
const found = (list.documents ?? []).some((d) => d.name.endsWith(postId));
check(listRes.status === 200 && found, `Đọc feed thấy bài vừa tạo (${listRes.status}, ${(list.documents ?? []).length} bài)`);

// ---------- 5. Thả tim nguyên tử (likes/{uid} + increment likesCount) ----------
const postDocPath = `projects/${PROJECT}/databases/(default)/documents/posts/${postId}`;
const likeDocPath = `${postDocPath}/likes/${uid}`;
const likeRes = await fetch(`${BASE}:commit`, {
  method: 'POST',
  headers: auth,
  body: JSON.stringify({
    writes: [
      {
        update: {
          name: likeDocPath,
          fields: { createdAt: { timestampValue: new Date().toISOString() } },
        },
        currentDocument: { exists: false },
      },
      {
        transform: {
          document: postDocPath,
          fieldTransforms: [{ fieldPath: 'likesCount', increment: { integerValue: '1' } }],
        },
      },
    ],
  }),
});
const likeBody = await likeRes.json();
check(likeRes.status === 200, `Thả tim nguyên tử (likes/{uid} + likesCount) (${likeRes.status})`, likeRes.status === 200 ? '' : JSON.stringify(likeBody).slice(0, 200));

// ---------- 6. Bình luận nguyên tử (comments/{id} + commentsCount + lastCommentId) ----------
const commentId = Array.from({ length: 20 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 62)]).join('');
const commentDocPath = `${postDocPath}/comments/${commentId}`;
const commentBatchRes = await fetch(`${BASE}:commit`, {
  method: 'POST',
  headers: auth,
  body: JSON.stringify({
    writes: [
      {
        update: {
          name: commentDocPath,
          fields: {
            authorUid: { stringValue: uid },
            authorName: { stringValue: 'E2E Test' },
            authorAvatar: { stringValue: 'https://res.cloudinary.com/demo/image/upload/sample.jpg' },
            body: { stringValue: 'Bình luận kiểm thử' },
            createdAt: { timestampValue: new Date().toISOString() },
          },
        },
        currentDocument: { exists: false },
      },
      {
        update: {
          name: postDocPath,
          fields: { lastCommentId: { stringValue: commentId } },
        },
        updateMask: { fieldPaths: ['lastCommentId'] },
        updateTransforms: [{ fieldPath: 'commentsCount', increment: { integerValue: '1' } }],
      },
    ],
  }),
});
check(commentBatchRes.status === 200, `Bình luận nguyên tử + tăng commentsCount (${commentBatchRes.status})`);

// ---------- 7. Rule phải CHẶN mạo danh tác giả và tạo expense ngoài chuyến ----------
const spoofRes = await fetch(`${BASE}/posts/e2e_spoof_${Date.now()}`, {
  method: 'PATCH',
  headers: auth,
  body: JSON.stringify({
    fields: {
      authorUid: { stringValue: 'user_khac_khong_phai_toi' },
      authorName: { stringValue: 'Fake' },
      authorAvatar: { stringValue: 'x' },
      destinationTag: { stringValue: 'x' },
      caption: { stringValue: 'spoof' },
      imageUrl: { stringValue: 'x' },
      likesCount: { integerValue: '0' },
      commentsCount: { integerValue: '0' },
      createdAt: { timestampValue: new Date().toISOString() },
    },
  }),
});
check(spoofRes.status === 403, `Rules chặn mạo danh authorUid (nhận ${spoofRes.status}, cần 403)`);

const unauthorizedExpenseRes = await fetch(`${BASE}/expenses/e2e_unauth_${Date.now()}`, {
  method: 'PATCH',
  headers: auth,
  body: JSON.stringify({
    fields: {
      tripId: { stringValue: 'trip_nonexistent_or_other_owner' },
      merchantName: { stringValue: 'Spoof' },
      date: { stringValue: '23/12/2026' },
      amount: { integerValue: '10000' },
      category: { stringValue: 'FOOD' },
      isFromOCR: { booleanValue: false },
    },
  }),
});
check(unauthorizedExpenseRes.status === 403, `Rules chặn tạo expense ngoài chuyến (nhận ${unauthorizedExpenseRes.status}, cần 403)`);

// ---------- 8. Dọn dẹp ----------
await fetch(`${BASE}:commit`, {
  method: 'POST',
  headers: auth,
  body: JSON.stringify({
    writes: [
      { delete: likeDocPath },
      {
        transform: {
          document: postDocPath,
          fieldTransforms: [{ fieldPath: 'likesCount', increment: { integerValue: '-1' } }],
        },
      },
    ],
  }),
});
const delComment = await fetch(`${BASE}/posts/${postId}/comments/${commentId}`, { method: 'DELETE', headers: auth });
const delPost = await fetch(`${BASE}/posts/${postId}`, { method: 'DELETE', headers: auth });
check(delComment.status === 200 && delPost.status === 200, `Dọn dẹp document test (${delComment.status}/${delPost.status})`);

console.log(`\n================ KẾT QUẢ: ${pass}/${pass + fail} bước PASS ================`);
console.log(`Tài khoản test còn lại trong Firebase Auth: ${email}`);
process.exitCode = fail === 0 ? 0 : 1;
