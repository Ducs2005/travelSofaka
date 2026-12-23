# Offline-First & Social Feed — Nguyễn Tùng Lâm

Tài liệu kỹ thuật cho module **Social Feed & Offline Sync Engine** (Screen 02, Screen 09, SQLite, Sync Engine).
Dùng cho báo cáo Sprint 3 và phần demo trên thiết bị.

---

## 1. Phạm vi công việc

| Mã task | Nội dung | Trạng thái |
|:--|:--|:--|
| `SOC-01` | Screen 02 — Home Feed: header thương hiệu, Active Trip banner, danh sách bài đăng, like/comment | Hoàn thành — dữ liệu thật từ `socialStore` |
| `SOC-02` | Screen 09 — Create Post: chọn ảnh từ máy, gắn Destination Tag, caption, xuất bản | Hoàn thành — ImagePicker + upload Cloudinary |
| `SOC-03` | Nén ảnh client, upload Cloudinary, lưu Firestore `posts`, logic Like/Comment | Hoàn thành |
| `OFF-01` | Schema SQLite: `trips`, `activities`, `expenses`, `posts_cache`, `sync_queue` | Hoàn thành (Sprint 1), bổ sung cột `is_synced` cho `posts_cache` |
| `OFF-02` | Repository đọc/ghi Offline-First, ghi offline đánh dấu `is_synced = 0` | Hoàn thành |
| `OFF-03` | Sync Engine: NetInfo → quét `sync_queue` → đẩy lên Firestore → `is_synced = 1` | Hoàn thành |

---

## 2. Luồng dữ liệu

```
Screen 02 / 09
      │  (chỉ gọi store, không biết Firebase/SQLite)
      ▼
socialStore (Zustand)
      │
      ▼
UseCases: GetFeedPosts / CreatePost / ToggleLikePost / GetPostComments / AddComment
      │
      ▼
PostRepositoryImpl → SQLite (posts_cache, post_likes, sync_queue)
                         ↓
                  SyncEngine → Cloudinary (ảnh) → Firestore (bài viết)
```

### Đọc (offline-first)
1. Tải bảng tin từ máy chủ Firestore. Danh sách mới, kể cả danh sách trống, thay thế bảng tin đã lưu trong SQLite.
2. Gộp bảng tin với bài chờ của tài khoản hiện tại bằng `mergeFeedPosts()`, bỏ trùng theo `id` và sắp xếp mới nhất trước.
3. Khi Firestore không phản hồi, dùng bảng tin đã lưu và các bài đang chờ. Nếu chưa có dữ liệu cục bộ, báo lỗi tải cho người dùng.

### Ghi khi đăng bài
1. Tạo ID ổn định và sao chép ảnh vào thư mục tài liệu riêng của app bằng `expo-file-system`.
2. Ghi bài và thao tác chờ có `owner_uid` trong cùng giao dịch. Nếu ghi thất bại, dọn bản sao và giữ ảnh gốc.
3. Khi có mạng, tải ảnh lên Cloudinary rồi lưu URL trong hàng đợi. Nếu bước đăng bài lỗi, lần thử sau dùng lại URL.
4. Khi máy chủ xác nhận, cập nhật URL ảnh trong bộ đệm và xóa thao tác trong cùng giao dịch trước khi dọn bản sao.

Khi nâng cấp, app cố gắng sao chép ảnh cũ còn đọc được. Thao tác cũ không xác định được chủ, ví dụ lượt thích chỉ chứa tác giả bài, vẫn nằm trong SQLite với `owner_uid` rỗng (NULL) và không tự gửi.

---

## 3. Bảng CSDL liên quan (SQLite)

| Bảng | Vai trò | Cột đồng bộ |
|:--|:--|:--|
| `posts_cache` | Bộ đệm bảng tin | `is_synced` (0 = chờ đẩy lên Firestore) |
| `post_likes` | Lượt thích trên thiết bị | `uid`, `post_id` |
| `sync_queue` | Hàng đợi theo tài khoản | `owner_uid`, `table_name`, `action`, `payload_json`, `retry_count` |

`posts_cache` bản Sprint 1 chưa có cột `is_synced`; `initDatabase()` tự kiểm tra
`PRAGMA table_info(posts_cache)` và chạy `ALTER TABLE ... ADD COLUMN` khi nâng cấp,
nên máy đã cài app cũ không cần xoá dữ liệu.

---

## 4. Sync Engine (`src/data/datasources/sync/`)

- `SyncEngine.start()` đăng ký `NetInfo.addEventListener`. Khi thiết bị **từ offline chuyển sang online** → gọi `syncNow()`.
  Chỉ đọc và xử lý hàng đợi khi UID đăng nhập trong app trùng với Firebase Auth. Mỗi lần đổi tài khoản, app xóa trạng thái bảng tin trong bộ nhớ và kiểm tra hàng đợi của phiên mới.
- `drainSyncQueue()` đẩy **tuần tự theo `created_at`** từng bản ghi lên Firestore:
  `posts` → `postRemote.upsertPost()` (kèm upload bù ảnh nếu có `localImageUri`),
  `trips` → `tripRemote.upsertTrip()`, `expenses` → `expenseRemote.upsertExpense()`.
- Thành công: xoá khỏi `sync_queue`, đánh dấu `is_synced = 1`.
- Thất bại: `retry_count + 1`; sau **5 lần** thì tạm dừng, giữ dữ liệu và cho phép chủ tài khoản bấm **Thử lại**.
- Đang ngoại tuyến thì `syncNow()` không chạy để không tiêu hao `retry_count`.
- Xung đột: **Last-Write-Wins theo `createdAt`** (bản ghi local mới hơn sẽ ghi đè Firestore bằng `setDoc(..., { merge: true })`).

Các repository khác đã nối vào hàng đợi: `ExpenseRepositoryImpl.addExpense`, `TripRepositoryImpl.createTrip/saveTrip`.
Chỉ xếp hàng khi lỗi thuộc về kết nối (`unavailable`, `failed-precondition`, `deadline-exceeded`) —
lỗi quyền (`permission-denied`) hay tài liệu không tồn tại thì thử lại cũng vô ích nên bỏ qua.

---

## 5. Danh sách file theo tầng

| Tầng | File |
|:--|:--|
| Domain | `src/domain/entities/post.ts`, `src/domain/entities/sync.ts`, `src/domain/repositories/post_repository.ts`, `src/domain/repositories/sync_repository.ts`, `src/domain/usecases/post/PostUseCases.ts` |
| Data | `src/data/datasources/local/sqlite/PostLocalDataSource.ts`, `.../SyncQueueLocalDataSource.ts`, `src/data/datasources/remote/storage/PostImageStorage.ts`, `.../CloudinaryStorageDataSource.ts`, `.../imageCompression.ts`, `src/data/datasources/remote/firestore/PostRemoteDataSource.ts`, `src/data/datasources/sync/SyncEngine.ts`, `.../drainSyncQueue.ts`, `src/data/repositories/PostRepositoryImpl.ts`, `.../feedMerge.ts` |
| Presentation | `src/presentation/screens/feed/HomeScreen.tsx` (Screen 02), `src/presentation/screens/feed/CreatePostScreen.tsx` (Screen 09), `src/presentation/components/social/CommentSheet.tsx`, `src/presentation/stores/socialStore.ts` |
| Hạ tầng | `src/core/utils/relativeTime.ts`, `src/core/firebase/firestore.rules` (rule cho `likesCount` / `commentsCount`), `App.tsx` (khởi động Sync Engine) |
| Kiểm thử | `scripts/test_offline_sync.ts` → `npm run test:offline` |

---

## 6. Cách demo trên thiết bị

1. `npm install` → `npm start`, quét QR bằng Expo Go (hoặc `a` để mở Android).
2. **Đăng nhập** (Screen 01) để có `uid` khớp `authorUid` — Firestore rules yêu cầu điều này.
3. Tab **Home**: bảng tin tải từ Firestore; kéo xuống để refresh; thả tim; bấm số comment để mở khung bình luận.
4. **+ Create Post**: chọn ảnh từ thư viện (hoặc chụp), nhập caption → **Publish**.
   Ảnh được nén 1080px rồi upload Cloudinary; bài viết xuất hiện ngay đầu bảng tin.
5. **Demo ngoại tuyến:** bật Chế độ trên máy bay → tạo bài viết mới → bài hiện ngay với nhãn **“Chờ đồng bộ”**,
   banner vàng báo *“1 mục chờ đồng bộ”*.
6. Tắt Chế độ trên máy bay → Sync Engine tự đẩy hàng đợi; bấm **“Đồng bộ ↻”** để chủ động kiểm tra.
   Nhãn “Chờ đồng bộ” biến mất, ảnh trên Firestore là URL Cloudinary thật.

### Kiểm thử tự động
```bash
npm run test:all         # Chạy đủ typecheck + toàn bộ 8 bộ kiểm thử an toàn (CI)
npm run typecheck        # TypeScript strict — 0 lỗi
npm run test:offline     # 33 assertions cho drain queue + merge feed + phục hồi sau 5 lần lỗi
npm run test:integrity   # SQLite trên đĩa, đổi phiên, bảo vệ ảnh, xóa bài viết, dùng dịch vụ giả
npm run test:cloudinary  # upload ảnh thật lên Cloudinary, in ra secure_url
npm run test:social-e2e  # 8 bước end-to-end trên Firebase thật: Auth → Cloudinary → Firestore → Atomic Like/Comment → Rules
```

---

## 7. Giới hạn đã biết

- **Bình luận không có chế độ offline** (không lưu bảng riêng): khi mất mạng UI báo “Cần kết nối mạng để bình luận”.
  Lý do: schema Sprint 1 đã chốt 5 bảng, thêm bảng comment sẽ lệch ERD trong báo cáo.
- Lượt thích lưu riêng theo UID trên thiết bị. Máy chủ dùng bộ đếm tăng giảm, chưa chống thích trùng giữa nhiều thiết bị.
- **Rule Firestore phải deploy** (`firebase deploy --only firestore:rules`) thì người khác mới thả tim /
  tăng `commentsCount` được; file trong repo mới là bản nguồn.
- Xóa dữ liệu ứng dụng hoặc gỡ app sẽ mất các ảnh chờ chưa tải lên. Ảnh cũ đã bị hệ điều hành xóa trước khi nâng cấp không thể phục hồi từ URI.
- Danh sách bài viết trong cache không tự xoá bài đã bị xoá trên Firestore cho tới lần đọc online kế tiếp.

---

## 8. Thiết lập Firebase (bắt buộc trước khi demo)

1. **Biến môi trường:** copy `.env.example` → `.env` và điền 7 khóa `EXPO_PUBLIC_FIREBASE_*`.
   File `.env` đã nằm trong `.gitignore`, không commit. Sau khi sửa `.env` phải khởi động lại
   Metro (`npx expo start --clear`) vì biến được inline lúc bundle.

2. **Firestore rules:** `firebase deploy --only firestore:rules` (file nguồn: `src/core/firebase/firestore.rules`).

3. **Cloudinary**. Trong Settings → Upload, tạo preset **Unsigned** và đặt thư mục ở preset.
   Điền cloud name vào `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME`.
   - Ảnh bài viết (`travel_sofaka/posts`): `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET` (bắt buộc).
   - Ảnh đại diện (`travel_sofaka/avatars`): `EXPO_PUBLIC_CLOUDINARY_AVATAR_UPLOAD_PRESET` (tùy chọn — nếu để trống, app tự fallback sang `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET`).
   Sau khi đổi preset trong `.env`, khởi động lại Metro rồi tải lại app trước khi thử gửi lại bài trong hàng đợi.

4. **Kiểm tra nhanh bằng Node** (không cần mở app):
   ```bash
   node --input-type=module -e "
   const key='<API_KEY>';
   const r = await fetch('https://firestore.googleapis.com/v1/projects/<PROJECT_ID>/databases/(default)/documents/posts?key='+key);
   console.log('Firestore:', r.status);
   const s = await fetch('https://api.cloudinary.com/v1_1/<CLOUD_NAME>/image/upload', { method: 'POST' });
   console.log('Cloudinary:', s.status);
   "
   ```
   - Firestore trả `403 PERMISSION_DENIED` → project sống và rules đã deploy (đúng).
   - Cloudinary trả `400`/`401` cho POST rỗng → cloud name đúng và endpoint truy cập được.

