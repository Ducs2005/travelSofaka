# TravelSofaka · Rà soát Hệ thống & Phân công Hoàn thiện Đợt 3 (`TASK_3`)

- **Dự án:** TravelSofaka (TripMate) — Ứng dụng du lịch đa nền tảng (Mạng xã hội, Khám phá, Lập lịch trình AI, Chi phí & OCR, Offline-First SQLite)
- **Học phần:** Phát triển ứng dụng di động đa nền tảng (9) — Khoa Khoa học Máy tính, Trường ĐH CNTT & TT Việt – Hàn (VKU)
- **Giảng viên hướng dẫn:** TS. Nguyễn Thanh Tuấn
- **Ngày rà soát & lập kế hoạch:** 23/12/2026
- **Phiên bản `origin/main` đã kiểm tra:** `34d7f2916ad6bdc7ab5a850339ac3e1b53178c88` (`34d7f29`)
- **Nhân sự thực hiện Đợt 3:**
  - **Lê Hữu Anh Tú (`lhatu` — 23IT294):** Phụ trách **FRONTEND** (UI/UX, màn hình, component, điều hướng, trạng thái hiển thị, kiểm thử giao diện).
  - **Nguyễn Tùng Lâm (`pie-12` — 23IT138):** Phụ trách **BACKEND** (Domain, Use Cases, Repositories, Data Sources, Firebase Auth/Firestore/Rules, SQLite & Sync Engine, Cloudinary, tích hợp Gemini/OCR/Google OAuth, bảo mật & kiểm thử dữ liệu).
  - *(Phạm Ngọc Đức `Ducs2005` và Trần Quang Việt `duckwt1` giữ vai trò review/nghiệm thu báo cáo, không giao thêm task code trong đợt này).*

---

## 1. Tổng quan trạng thái hệ thống và commit đã kiểm tra

### 1.1. Trạng thái Git, nhánh và lịch sử Pull Request

Kết quả kiểm tra trực tiếp từ GitHub (`https://github.com/Ducs2005/travelSofaka`) và kho mã cục bộ:

| Nhánh / Môi trường | Commit hiện tại | Tác giả & Thời gian | Ghi chú trạng thái |
| :--- | :--- | :--- | :--- |
| **`origin/main`** *(Mới nhất)* | `34d7f29` (`34d7f2916ad6...`) | `lhatu` (23/12/2026 16:55 +07:00) | `feat: Add Google sign-in and harden offline sync` — Bản chuẩn dùng để audit và kiểm thử trong tài liệu này. |
| **`origin/dev`** | `b4721b1` | `Lê Hữu Anh Tú` (23/12/2026 15:11 +07:00) | `Merge pull request #8 from Ducs2005/codex/offline-data-integrity` — **Đang tụt sau `origin/main` 2 commit** (`257195c` và `34d7f29`). |
| **`origin/codex/offline-data-integrity`** | `1d9d0e1` | `lhatu` (23/12/2026 15:10 +07:00) | `fix(expense): dọn chi phí mẫu khi nâng cấp SQLite` (đã nằm trong PR #8 → `dev` → `main`). |
| **Workspace local (`D:\Work\Uni\travelSofaka`)** | `9aa4df5` (`codex/offline-data-integrity`) | `pie-12` (22/12/2026 17:13 +07:00) | Tụt 1 commit so với `origin/codex/offline-data-integrity` và thiếu các thay đổi từ PR #6, `1d9d0e1`, `34d7f29`. Có thư mục/file chưa theo dõi (`BaoCao_VKU_TravelSofaka/`, `docs/REPO_AUDIT_*.md`) được giữ nguyên vẹn. |

**Trạng thái các Pull Request trên GitHub:**
- **PR #5** (`feat/viet/account` → `dev`, bởi `duckwt1`): **Đã merge**.
- **PR #6** (`codex/duc-t2-explore` → `dev`, bởi `Ducs2005`): **Đã merge**.
- **PR #7** (`codex/ui-vietnamese-cleanup` → `dev`, bởi `pie-12`): **Đã đóng (Closed, không merge)** do được thay thế bởi PR #8.
- **PR #8** (`codex/offline-data-integrity` → `dev`, bởi `pie-12`): **Đã merge**.
- **PR #9** (`codex/t2-trip-expenses` → `codex/t2-integration`, bởi `lhatu`): **Đã đóng (Closed, không merge)** để tránh xung đột với phần chi phí/hóa đơn đã tích hợp ở PR #8.
- **PR #10** (`dev` → `main`, bởi `lhatu`, commit `257195c`): **Đã merge**. Ngay sau PR #10, Tú đẩy trực tiếp commit `34d7f29` lên `main`. Hiện không còn PR nào đang mở (`open`).

### 1.2. Những thay đổi mới trong commit `34d7f29` trên `main`

So với bản `257195c` (PR #10), commit `34d7f29` thay đổi 31 file (`+599 / -170` dòng), bao gồm:
1. **Đăng nhập Google đa nền tảng:**
   - Thêm `@react-native-google-signin/google-signin` (`^17.0.0`), `googleSignIn.native.ts` (kiểm tra `TurboModuleRegistry.get('RNGoogleSignin')`, dùng `signInWithCredential`), `googleSignIn.ts` cho Web (`signInWithPopup`), `app.config.js` (gắn config plugin khi có `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`), nút `"Đăng nhập bằng Google"` kèm `assets/google-g.png` trên `LoginScreen.tsx`, và `runTransaction` khởi tạo hồ sơ `users/{uid}` lần đầu trong `AuthRemoteDataSource.ts`.
   - Thêm hỗ trợ chạy Web: `@expo/metro-runtime`, `react-dom`, `react-native-web`, và `metro.config.js` cho phép bundle file `.wasm` (phục vụ `expo-sqlite` trên Web).
2. **Tách preset tải ảnh Cloudinary:**
   - Tách `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET` (cho ảnh bài viết) và `EXPO_PUBLIC_CLOUDINARY_AVATAR_UPLOAD_PRESET` (cho ảnh đại diện) trong `CloudinaryStorageDataSource.ts` và `ProfileScreen.tsx`. *(Lưu ý: phát sinh lỗi tương thích ngược khi `.env` chưa khai báo biến mới — xem mục 4 & `BE-03`).*
3. **Củng cố đọc dữ liệu máy chủ & dọn dữ liệu mẫu:**
   - Đổi `getDocs` sang `getDocsFromServer` ở `PostRemoteDataSource`, `TripRemoteDataSource`, `ExpenseRemoteDataSource` để tránh cache cục bộ của Firestore SDK che khuất trạng thái thực tế và buộc fallback rõ ràng về SQLite khi mất mạng.
   - Bổ sung cột `is_in_feed` vào bảng `posts_cache`, tự động xóa các bài mẫu cũ (`post_seed_hoian`, `post_seed_dalat`) khỏi `posts_cache`, `post_likes` và `sync_queue` khi nâng cấp SQLite.

### 1.3. Đối chiếu công nghệ thực tế trong mã nguồn

| Thành phần | Khai báo trong tài liệu cũ (`README.md`) | Triển khai thực tế trên `main` (`34d7f29`) | Đánh giá |
| :--- | :--- | :--- | :--- |
| **Core & UI** | React Native, Expo, TypeScript, NativeWind / Tailwind, Material Design 3 | Expo SDK `~58.0.24`, React Native `0.88.1`, React `19.3.0`, TypeScript `~6.0.3` (`strict: true`), `StyleSheet` thuần + hệ token `src/core/theme/` | Không dùng NativeWind; giao diện `StyleSheet` thống nhất, nhẹ và ổn định. |
| **Điều hướng** | React Navigation (Bottom Tabs + Stacks) | Tự xây dựng `NavigationContext.tsx` + `RootNavigator.tsx` + `BottomNavBar.tsx` | Đủ 10 màn hình & 4 tab, nhưng thiếu xử lý nút Back Android và tràn mảng `history` (`FE-01`). |
| **State & Kiến trúc** | Clean Architecture 3 tầng + Zustand | `src/domain`, `src/data`, `src/presentation`, `src/core` + Zustand `5.0.3` (5 stores) | Tuân thủ tốt Clean Architecture; một số màn (`LoginScreen`, `ProfileScreen`) còn gọi trực tiếp `AuthRepositoryImpl`. |
| **Auth & Cloud DB** | Firebase Auth + Cloud Firestore | `firebase` JS SDK `^13.2.0` + `@react-native-google-signin/google-signin` `^17.0.0` | Thiếu `AsyncStorage` persistence cho Auth trên React Native (`BE-02`); Google Sign-In cần Dev Build/APK để chạy native (`BE-06`, `FE-02`). |
| **Lưu trữ ảnh** | Cloudinary (nén trên client) | `expo-image-manipulator` (resize `1080px`, JPEG `0.7`) + `CloudinaryStorageDataSource` (`expo/fetch` + `File`) | Hoạt động tốt cho bài viết; upload avatar đang lỗi nếu thiếu biến env preset thứ hai (`BE-03`). |
| **Offline-First** | SQLite (`expo-sqlite`) + NetInfo Sync | `expo-sqlite` `~58.0.16` (`travelsofaka.db`: 9 bảng thực tế) + `SyncEngine` (`@react-native-community/netinfo`) | Bền vững cho bài viết, lượt thích, thêm/xóa chuyến & chi phí; còn lỗi bỏ qua cập nhật chuyến đi từ thiết bị khác (`BE-03`). |
| **AI Lịch trình** | Gemini / OpenAI JSON | REST API `gemini-2.5-flash:generateContent` (`responseMimeType: 'application/json'`) | Code gọn, đúng chuẩn JSON; cần cấu hình `EXPO_PUBLIC_GEMINI_API_KEY`, thêm timeout & kiểm soát tổng chi phí dự kiến (`BE-06`). |
| **OCR Hóa đơn** | Google ML Kit On-device + Regex Parser | 3 tầng: `@react-native-ml-kit/text-recognition` → `OCR.space Engine 2` → `tesseract.js` + `ParseReceiptTextUseCase` | Bộ Regex tiếng Việt rất tốt; nhưng đang hardcode API key OCR.space, gửi ảnh ngầm lên cloud khi thiếu ML Kit và nuốt lỗi khi kết quả rỗng (`BE-04`, `FE-04`). |
| **CI/CD & Đóng gói** | GitHub Actions (`eslint`, `tsc`), Fastlane / EAS | Chưa có `.github/workflows/`, chưa có `eas.json` | Cần bổ sung cấu hình `eas.json` và GitHub Actions CI gọn nhẹ (`BE-06`, `BE-07`). |

---

## 2. Kết quả kiểm thử thực tế trên `main` (`34d7f29`)

Toàn bộ quá trình kiểm thử được thực hiện trên bản sao sạch của `origin/main` (`34d7f29`) tại `D:\Tools\SofakaAndroid\tmp\task3-34d7f29` (Node `v24.11.0`, npm `11.6.1`, Windows 11), không can thiệp dữ liệu production.

### 2.1. Kết quả Typecheck và 8 bộ kiểm thử tự động an toàn

| STT | Lệnh thực thi | Kết quả | Số lượng kiểm tra | Ghi chú chi tiết |
| :---: | :--- | :---: | :---: | :--- |
| 1 | `npm run typecheck` | **PASS** | Toàn bộ `.ts`/`.tsx` | `tsc --noEmit` đạt `0` lỗi dưới chế độ `strict: true`. |
| 2 | `npx tsx scripts/test_integrity.ts` | **PASS** | `11/11` mục `node:test` | Tăng 1 mục mới ở `34d7f29` kiểm tra làm sạch bài mẫu & feed trống từ Firestore. |
| 3 | `npx tsx scripts/test_ui.ts` | **PASS** | `7/7` mục `node:test` | Kiểm tra định dạng ngày/giờ, lỗi tiếng Việt, ánh xạ 10 màn hình, không sót nhãn tiếng Anh cũ. |
| 4 | `npx tsx scripts/test_favorites.ts` | **PASS** | `6/6` mục `node:test` | Lưu yêu thích, đánh giá 1–5 sao, cách ly đa tài khoản và rollback khi SQLite lỗi. |
| 5 | `npx tsx scripts/test_explore.ts` | **PASS** | `6/6` mục `node:test` | Tìm kiếm không dấu (`Đ/đ`), lọc vùng/danh mục/đã lưu/giá thấp, gắn nhãn địa điểm từ feed. |
| 6 | `npx tsx scripts/test_account.ts` | **PASS** | `7/7` mục `node:test` | Quên mật khẩu chống dò tài khoản, cập nhật hồ sơ an toàn khi đổi phiên giữa chừng. |
| 7 | `npx tsx scripts/test_trip_expenses.ts` | **PASS** | `20/20` mục `node:test` | Vòng đời đa chuyến A/B, dọn `exp_01`/`exp_02`, chống ghi đè chéo chuyến, hàng đợi dừng/thử lại. |
| 8 | `npx tsx scripts/test_offline_sync.ts` | **PASS** | `33/33` assertions | Hàng đợi FIFO, tạm dừng sau 5 lần lỗi, thử lại thủ công không nhân đôi, gộp feed offline. |
| 9 | `npx tsx scripts/test_ocr_and_budget.ts` | **PASS** | `35/35` assertions | Trích xuất 7 mẫu hóa đơn tiếng Việt (sửa lỗi ký tự `OOO` → `000`) & tính chia tiền nhóm. |

> **Tổng kết kiểm thử tự động:** Đạt **57/57 mục kiểm thử `node:test`** cùng **68/68 assertions chuyên biệt** (tổng cộng **125 mục/điều kiện kiểm tra tự động PASS**). Hai script tác động dịch vụ thật (`scripts/test_cloudinary_upload.mjs` và `scripts/test_social_e2e.mjs`) không chạy tự động để bảo vệ môi trường production.

### 2.2. Kết quả chạy trực tiếp trên giả lập Android (`Sofaka` AVD — Expo Go SDK 58)

- **Môi trường:** Android Emulator `Sofaka` (`emulator-5560`, Android 11 / API 30 `x86_64`, `720x1440`, WHPX hardware acceleration) kết nối Metro Bundler cổng `8081`.
- **Kết quả chạy thực tế:**
  1. Metro bundle thành công **1.034 modules**, ứng dụng mở mượt trên Expo Go SDK 58, hiển thị đúng giao diện tiếng Việt cho các chế độ **Đăng nhập**, **Quên mật khẩu** và **Đăng ký**.
  2. **Lỗi tái hiện trực tiếp trên log Metro khi khởi tạo app:**
     `@firebase/auth: Auth (13.2.0): You are initializing Firebase Auth for React Native without providing AsyncStorage. Auth state will default to memory persistence and will not persist between sessions.` → Xác nhận người dùng bị mất trạng thái đăng nhập mỗi lần đóng/mở lại ứng dụng.
  3. **Lỗi/giới hạn tái hiện trực tiếp khi chạm nút `"Đăng nhập bằng Google"` trên giả lập:**
     Giao diện hiển thị thông báo đỏ: `"Đăng nhập Google cần bản build của TravelSofaka có tích hợp Google Sign-In."` (do `TurboModuleRegistry.get('RNGoogleSignin')` trả về `null` bên trong Expo Go).

### 2.3. Các lỗi logic đã tái hiện thực nghiệm bằng mã kiểm chứng trên `main` (`34d7f29`)

1. **Sai lệch làm tròn ngưỡng cảnh báo ngân sách (`CalculateBudgetUseCase.ts`):**
   - Chi `799.999 / 1.000.000 ₫` → trả về `{ usagePercentage: 80, status: 'SAFE' }` (hiển thị 80% nhưng thanh trạng thái vẫn màu xanh `SAFE` thay vì vàng `WARNING`).
   - Chi `999.999 / 1.000.000 ₫` → trả về `{ usagePercentage: 100, status: 'WARNING' }` (hiển thị 100% nhưng vẫn báo `WARNING` thay vì đỏ `EXCEEDED`).
2. **Ngân sách bằng `0 ₫` vẫn báo an toàn (`CalculateBudgetUseCase.ts`):**
   - Ngân sách `0 ₫`, đã chi `500.000 ₫` → trả về `{ usagePercentage: 0, status: 'SAFE', remainingBudget: 0 }`.
3. **Bỏ qua toàn bộ cập nhật chuyến đi từ thiết bị khác (`TripRepositoryImpl.ts`):**
   - Chuyến đi `trip_shared_1` đã lưu ở Thiết bị A (`is_synced = 1`, tên `"Bản gốc trên máy A"`, ngân sách `2.000.000 ₫`). Khi Thiết bị B cập nhật trên Firestore thành `"Đã sửa trên máy B"`, ngân sách `5.000.000 ₫`, gọi `TripRepositoryImpl.getTrips()` trên Thiết bị A vẫn trả về `"Bản gốc trên máy A"` và `2.000.000 ₫`.
4. **OCR trả văn bản rỗng không báo lỗi nhận diện (`ParseReceiptTextUseCase.ts` + `ReceiptScannerScreen.tsx`):**
   - Khi các tầng OCR trả `""`, `ParseReceiptTextUseCase` trả `{ merchantName: 'Hóa đơn chưa nhận diện', confidence: 0, amount: 0 }` mà không báo thất bại, khiến `ReceiptScannerScreen` vẫn hiện `"Trích xuất thành công!"`.
5. **Đổi ảnh đại diện gãy khi chỉ cấu hình `.env` cũ (`CloudinaryStorageDataSource.ts`):**
   - Khi có `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME` và `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET` nhưng chưa có `EXPO_PUBLIC_CLOUDINARY_AVATAR_UPLOAD_PRESET` (trạng thái thực tế của `.env` hiện tại), gọi `uploadAvatarImage()` ném lỗi ngay: `"Chưa cấu hình preset tải ảnh Cloudinary."`.

### 2.4. Chức năng chưa đủ điều kiện môi trường để kiểm thử E2E trực tiếp

- **Gemini AI sinh lịch trình thực tế:** Biến `EXPO_PUBLIC_GEMINI_API_KEY` trong `.env` local hiện đang để trống.
- **Google Sign-In thành công đến bước cấp token OAuth & Google ML Kit On-device OCR:** Đều yêu cầu **Android Development Build / APK riêng** (không chạy được module native trong Expo Go) và cần điền `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` + đăng ký SHA-1 keystore của package `com.travelsofaka.app` trên Firebase Console.

---

## 3. Các chức năng đã hoàn thành, KHÔNG cần làm lại

Hai thành viên tuyệt đối bảo toàn và **không viết lại** các module đã hoạt động ổn định và có kiểm thử bảo vệ sau đây:

1. **Xác thực Email/Mật khẩu & Quên mật khẩu bảo mật** (`AuthUseCases.ts`, `LoginScreen.tsx`): Đăng ký, đăng nhập, kiểm tra định dạng email chặt chẽ, chống tiết lộ sự tồn tại tài khoản khi đặt lại mật khẩu (`auth/user-not-found`, `auth/user-disabled`).
2. **Bảng tin Offline-First, bảo vệ ảnh cục bộ & phục hồi hàng đợi** (`PostRepositoryImpl.ts`, `postImages.ts`, `SyncEngine.ts`, `drainSyncQueue.ts`, `SyncQueueLocalDataSource.ts`, `HomeScreen.tsx`):
   - Sao chép ảnh bài viết chờ đồng bộ sang `documentDirectory` (`pending-post_*`), tái sử dụng `uploadedUrl` nếu bước ghi Firestore lỗi để không upload trùng lên Cloudinary.
   - Tách hàng đợi theo `owner_uid`, tạm dừng tự động sau 5 lần lỗi (`MAX_RETRY_COUNT = 5`) và cho phép bấm **"Thử lại"** thủ công trên `HomeScreen` mà không mất dữ liệu hay nhân đôi bài viết.
   - Dọn sạch bài mẫu (`post_seed_hoian`, `post_seed_dalat`) và chi phí mẫu (`exp_01`, `exp_02`) khi khởi tạo SQLite.
3. **Thả tim & Bình luận nguyên tử đa tài khoản** (`PostRemoteDataSource.ts`, `firestore.rules` phần `posts`, `CommentSheet.tsx`):
   - Lượt thích dùng Firestore Transaction đồng bộ subcollection `posts/{postId}/likes/{uid}` với `likesCount` và bảng `post_likes` theo từng tài khoản.
   - Bình luận dùng `writeBatch` ghi subcollection `comments/{commentId}` kèm `lastCommentId` và tăng `commentsCount` khớp chặt với `validComment()` trong `firestore.rules`.
4. **Khám phá, Tìm kiếm tiếng Việt, Lưu yêu thích & Đánh giá cá nhân** (`ExploreScreen.tsx`, `destinations.ts`, `DestinationDetailsScreen.tsx`, `PlaceCard.tsx`, `PlaceReview.tsx`, `placeStore.ts`, `PlaceLibrary.ts`):
   - Tìm kiếm bỏ dấu tiếng Việt (kể cả `Đ/đ`), lọc kết hợp danh mục, vùng miền, đã lưu, sắp xếp giá thấp trước, mở chi tiết địa điểm từ thẻ bài viết trên bảng tin.
   - Lưu địa điểm yêu thích và đánh giá 1–5 sao + ghi chú riêng theo từng `uid` trong SQLite.
5. **Quản lý nhiều chuyến đi, CRUD khoản chi theo chuyến & Thuật toán chia tiền** (`TripPicker`, `SpendingBreakdown`, `expenseStore.ts`, `ExpenseRepositoryImpl.ts`, `CalculateBudgetUseCase.splitBill`, `ParseReceiptTextUseCase.ts`):
   - Tạo/chọn/sửa/xóa nhiều chuyến đi, phân nhóm `Đang đi` / `Sắp đi` / `Đã kết thúc`, lưu vị trí chuyến đang chọn theo từng tài khoản (`trip_selection`).
   - Thêm/sửa/xóa khoản chi gắn chặt với `tripId`, chống lưu đúp khi bấm nhanh, phân bổ đồng dư chính xác tới từng đồng (`splitBill`), bộ Regex bóc tách hóa đơn tiếng Việt.
6. **Đồng bộ giao diện tiếng Việt 10 màn hình & 4 tab điều hướng** (`BottomNavBar.tsx`, `test_ui.ts`).

---

## 4. Tổng hợp các vấn đề còn tồn tại cần giải quyết ở Đợt 3

### 4.1. Nhóm P0 — Bảo mật, Toàn vẹn dữ liệu, Phiên đăng nhập & Luồng chặn Demo

1. **Lỗ hổng phân quyền `expenses` và `trips` trong `firestore.rules`** *(Phát hiện qua đọc code)*:
   - `firestore.rules:51` đặt `allow create: if isAuthenticated();` cho phép mọi tài khoản đã đăng nhập chèn chi phí vào chuyến đi bất kỳ dù không phải thành viên chuyến, và `allow write` dòng 49 chưa kiểm tra `request.resource.data.tripId == resource.data.tripId` khi `update` (cho phép chuyển khoản chi sang chuyến của người khác).
   - `firestore.rules:34-37` cho phép tạo/sửa `trips` mà chưa bắt buộc giữ nguyên `creatorUid` khi `update` (thành viên trong chuyến có thể sửa `creatorUid` để chiếm quyền chủ chuyến) và chưa bắt buộc `creatorUid in request.resource.data.joinedMemberUids` (nếu thiếu sẽ làm `TripRemoteDataSource.getTrips` không tìm thấy chuyến của chính người tạo).
   - `PostRemoteDataSource.upsertPost` (`:78-85`) gửi đè `likesCount`/`commentsCount` khi `setDoc(..., { merge: true })`; nếu bài đã lên server ở lần thử trước và có người vừa thả tim/bình luận, lần retry tiếp theo sẽ bị `firestore.rules:84` chặn `permission-denied`.
2. **Mất phiên đăng nhập khi đóng/mở lại app & lỗi khởi tạo Auth khi ngoại tuyến** *(Đã tái hiện trên giả lập & đọc code)*:
   - `firebaseConfig.ts:20` dùng `getAuth(app)` không gắn `AsyncStorage` persistence trên React Native.
   - `AuthRemoteDataSource.onAuthChanged` (`:118`) gọi `getDoc(doc(db, 'users', uid))` không có `try/catch` (nếu mở app lúc offline sẽ lỗi và treo luồng khôi phục user).
   - `NavigationContext.tsx:7` luôn mở cứng màn `LOGIN`, chưa đọc trạng thái phiên khởi tạo, chưa xử lý nút Back phần cứng Android (`BackHandler`) và làm phình lịch sử điều hướng vô hạn mỗi lần bấm chuyển tab.
3. **Mất đồng bộ cập nhật đa thiết bị & lỗi tương thích ngược upload Avatar** *(Đã tái hiện thực nghiệm)*:
   - `TripRepositoryImpl.getTrips` (`:47-51`) bỏ qua mọi bản ghi chuyến đi đã tồn tại trong SQLite kể cả khi `is_synced = 1`, khiến thay đổi từ thiết bị/thành viên khác không bao giờ cập nhật về máy; các chuyến/khoản chi đã bị xóa trên server chưa được dọn khỏi cache `is_synced = 1`; `PostLocalDataSource.getByAuthor` (`:39-45`) vẫn trả bài đã xóa (`is_in_feed = 0`).
   - `CloudinaryStorageDataSource.uploadAvatarImage` (`:30-35`) không fallback sang `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET` khi thiếu biến `EXPO_PUBLIC_CLOUDINARY_AVATAR_UPLOAD_PRESET`.
4. **Hardcode API key trong mã nguồn & rò rỉ ảnh hóa đơn ngầm qua dịch vụ bên thứ ba** *(Phát hiện qua quét mã nguồn)*:
   - `MLKitOCRDataSource.ts:73-78` chứa 3 API key OCR.space thật ngay trong code (và `report/report_2.md:22`).
   - Khi chạy trên Expo Go, ảnh hóa đơn `base64` tự động gửi thẳng tới `api.ocr.space` mà không có xác nhận quyền riêng tư của người dùng.
   - Nút `"Đăng nhập bằng Google"` trên `LoginScreen.tsx` chưa hiển thị trạng thái hướng dẫn phù hợp theo môi trường (Expo Go so với bản APK/Web) và bị ẩn ở chế độ Đăng ký.

### 4.2. Nhóm P1 — Chức năng chính chưa hoàn thiện

5. **Chưa có chức năng quản lý thành viên nhóm trong chuyến đi & hiển thị UID thô khi chia tiền** *(Phát hiện qua đọc code)*:
   - Mọi chuyến tạo mới chỉ có `joinedMemberUids: [uid]` và không có UI hay UseCase để thêm/xóa thành viên → trên màn hình thực tế người dùng không thể chia hóa đơn cho nhóm bạn; nếu có UID thứ 2 trên Firestore thì UI in thẳng chuỗi UID dài thay vì tên hiển thị.
6. **Sai toán học cảnh báo ngân sách ở biên làm tròn & ngân sách `0 ₫`** *(Đã tái hiện thực nghiệm)*:
   - `CalculateBudgetUseCase.ts` báo `SAFE` khi ngân sách `0 ₫` mà đã có chi tiêu, và lệch giữa số phần trăm đã làm tròn (`80%`, `100%`) với trạng thái màu cảnh báo (`SAFE`, `WARNING`).
7. **Luồng UI Quét hóa đơn & Lập lịch trình thủ công/AI còn bất cập** *(Đã tái hiện & đọc code)*:
   - `ReceiptScannerScreen` tự bật camera sau `150ms` gây cản trở chọn ảnh thư viện, và vẫn báo `"Trích xuất thành công!"` khi OCR trả chuỗi rỗng.
   - `TripPlannerScreen` ẩn phần thêm hoạt động khi tạo chuyến mới, gán cứng giờ `10:00` và chi phí `100.000 ₫` cho hoạt động thủ công, chưa xử lý hoạt động dôi ngày khi rút ngắn chuyến.
   - `TripDetailsExpenseScreen` hardcode ảnh Cầu Vàng Đà Nẵng cho mọi chuyến đi và chưa hiển thị rõ badge trạng thái ngân sách / kéo làm mới (`RefreshControl`).
   - `gemini_itinerary.ts` chưa có timeout `AbortController`, chưa chuẩn hóa chuỗi giờ và chưa kiểm soát trường hợp tổng `estimatedCost` vượt ngân sách chuyến đi; dự án chưa có `eas.json` và `app.config.js` bỏ qua plugin Google Sign-In khi thiếu iOS Client ID.

### 4.3. Nhóm P2 — Trải nghiệm UI/UX, Dọn dẹp mã nguồn, Kiểm thử CI & Tài liệu

8. **Thiếu tính năng xóa bài viết của chính chủ trên UI**, dù Firestore Rules và DataSource đã viết sẵn.
9. **Cảnh báo `<Image source={{ uri: "" }} />`** trên `HomeScreen` và `CommentSheet` khi người dùng chưa có ảnh đại diện; thiếu `KeyboardAvoidingView` chuẩn trên một số màn biểu mẫu Android/iOS; khai báo font `PlusJakartaSans-*` không tồn tại trong `typography.ts`; tồn tại 2 file `authStore.ts` dễ gây nhầm đường dẫn import.
10. **Thiếu lệnh `npm run test:all`, workflow GitHub Actions CI**, cập nhật `scripts/test_social_e2e.mjs` khớp rule mới và hướng dẫn cấu hình/build APK rõ ràng trong `README.md`.

---

## 5. Bảng tổng hợp phân công Đợt 3

| Mã Task | Tên nhiệm vụ | Người phụ trách | Vai trò | Ưu tiên | Phụ thuộc |
| :---: | :--- | :--- | :---: | :---: | :---: |
| **`BE-01`** | Khóa lỗ hổng phân quyền `expenses`/`trips` trong Firestore Rules & sửa `upsertPost` an toàn | **Nguyễn Tùng Lâm** (`pie-12`) | BACKEND | **P0** | Độc lập |
| **`BE-02`** | Lưu bền vững phiên Firebase Auth (`AsyncStorage`) & khôi phục phiên an toàn khi offline | **Nguyễn Tùng Lâm** (`pie-12`) | BACKEND | **P0** | Độc lập |
| **`BE-03`** | Sửa đồng bộ đa thiết bị cho Chuyến đi/Chi phí/Bài đã xóa & fallback preset Avatar Cloudinary | **Nguyễn Tùng Lâm** (`pie-12`) | BACKEND | **P0** | Độc lập |
| **`BE-04`** | Xóa API key OCR hardcode, bổ sung cổng kiểm soát quyền riêng tư Cloud OCR & mã kết quả chuẩn | **Nguyễn Tùng Lâm** (`pie-12`) | BACKEND | **P0** | Độc lập |
| **`FE-01`** | Điều hướng theo trạng thái phiên đăng nhập, xử lý nút Back Android & sửa tràn stack Bottom Tab | **Lê Hữu Anh Tú** (`lhatu`) | FRONTEND | **P0** | Phối hợp `BE-02` |
| **`FE-02`** | Hoàn thiện UI Đăng nhập/Đăng ký với Google theo môi trường chạy & khóa form đồng nhất | **Lê Hữu Anh Tú** (`lhatu`) | FRONTEND | **P0** | Độc lập |
| **`BE-05`** | Sửa toán học ngưỡng ngân sách (`0 ₫`, biên làm tròn) & xây dựng nghiệp vụ Thành viên chuyến đi | **Nguyễn Tùng Lâm** (`pie-12`) | BACKEND | **P1** | Sau `BE-01`, `BE-03` |
| **`BE-06`** | Củng cố Gemini AI (timeout, kiểm soát tổng chi phí dự kiến, chuẩn hóa giờ) & cấu hình EAS Build | **Nguyễn Tùng Lâm** (`pie-12`) | BACKEND | **P1** | Độc lập |
| **`FE-03`** | Giao diện quản lý thành viên nhóm trong chuyến đi & hiển thị tên thật khi chia tiền (`Split Bill`) | **Lê Hữu Anh Tú** (`lhatu`) | FRONTEND | **P1** | Sau hợp đồng `BE-05` |
| **`FE-04`** | Cải tiến UI Quét & Duyệt hóa đơn OCR: bỏ tự bật camera, xác nhận Cloud OCR & xử lý kết quả rỗng | **Lê Hữu Anh Tú** (`lhatu`) | FRONTEND | **P1** | Sau hợp đồng `BE-04` |
| **`FE-05`** | Hoàn thiện UI Lập lịch trình (`TripPlanner`) & ảnh bìa động, cảnh báo ngân sách, làm mới ở `TripDetails` | **Lê Hữu Anh Tú** (`lhatu`) | FRONTEND | **P1** | Phối hợp `BE-05`, `BE-06` |
| **`BE-07`** | Nối nghiệp vụ xóa bài viết chính chủ, gom script `test:all`, thiết lập GitHub Actions CI & tài liệu kỹ thuật | **Nguyễn Tùng Lâm** (`pie-12`) | BACKEND | **P2** | Sau `BE-01`..`BE-06` |
| **`FE-06`** | Avatar dự phòng chữ cái đầu, nút xóa bài chính chủ, chuẩn hóa `KeyboardAvoidingView`, font & test UI | **Lê Hữu Anh Tú** (`lhatu`) | FRONTEND | **P2** | Phối hợp `BE-07` |

> **Tổng số lượng task:** **13 nhiệm vụ** — **Lê Hữu Anh Tú (FRONTEND): 6 tasks** (`2 P0`, `3 P1`, `1 P2`) · **Nguyễn Tùng Lâm (BACKEND): 7 tasks** (`4 P0`, `2 P1`, `1 P2`).

---

## 6. Danh sách nhiệm vụ FRONTEND — Lê Hữu Anh Tú (`lhatu`)

---

### `FE-01` · Điều hướng theo trạng thái phiên đăng nhập, xử lý nút Back Android & sửa tràn stack Bottom Tab
- **Người phụ trách:** Lê Hữu Anh Tú (`lhatu`)
- **Độ ưu tiên:** **P0**
- **Phụ thuộc:** Hợp đồng state `isAuthReady` và `isAuthenticated` từ `BE-02` (có thể đọc mặc định `isAuthReady ?? true` để làm song song ngay).
- **Hiện trạng & vấn đề cụ thể:**
  - `src/presentation/navigation/NavigationContext.tsx:7` luôn khởi tạo `history = [{ name: 'LOGIN' }]`, khiến người dùng đã đăng nhập vẫn bị đưa về màn `LOGIN` hoặc nháy màn đăng nhập khi mở lại app.
  - Chưa gắn `BackHandler` trên Android: bấm nút Back vật lý/cử chỉ khi đang ở màn con (`DESTINATION_DETAILS`, `TRIP_PLANNER`, `RECEIPT_SCANNER`, `OCR_REVIEW`, `CREATE_POST`) làm thoát thẳng ứng dụng.
  - `switchTab` (`:41-57`) gọi `navigate(...)` đẩy nối tiếp vào mảng `history`, làm lịch sử phình vô hạn khi chuyển qua lại giữa 4 tab chính và có thể `goBack()` ngược về `LOGIN` dù chưa đăng xuất.
- **File liên quan (Tú toàn quyền sửa):**
  - `src/presentation/navigation/NavigationContext.tsx`
  - `src/presentation/navigation/RootNavigator.tsx`
  - `src/presentation/navigation/types.ts`
- **Những việc cần thực hiện:**
  - [ ] Trong `RootNavigator.tsx`, đọc `isAuthenticated` và `isAuthReady` từ `useAuthStore`: khi `!isAuthReady` thì hiển thị màn hình chờ khởi động thương hiệu `TravelSofaka` gọn nhẹ (`ActivityIndicator` màu Teal); khi `isAuthReady` xong, nếu `isAuthenticated === false` chỉ render `LoginScreen`, nếu `isAuthenticated === true` tự động đặt màn gốc ở `HOME` (và khi đăng xuất tự reset stack về `LOGIN`).
  - [ ] Sửa `switchTab(tab)` trong `NavigationContext.tsx` để **thay thế gốc tab hiện tại** (`setHistory([{ name: targetScreen }])`) thay vì push chồng không giới hạn vào `history`.
  - [ ] Chặn `navigate('LOGIN')` hoặc `goBack()` lùi về `LOGIN` khi `isAuthenticated === true`.
  - [ ] Đăng ký `BackHandler.addEventListener('hardwareBackPress', ...)` trên Android: nếu đang ở màn con (`history.length > 1`) thì gọi `goBack()` và trả `true`; nếu đang ở 1 trong 4 tab gốc khác `home` thì chuyển về tab `home` và trả `true`; chỉ khi đang ở tab `home` gốc (hoặc màn `LOGIN` khi chưa đăng nhập) mới trả `false` để hệ điều hành thoát app theo chuẩn Android.
- **Tiêu chí nghiệm thu:**
  - Chuyển qua lại 20 lần giữa 4 tab `Trang chủ`, `Khám phá`, `Chuyến đi`, `Hồ sơ`, độ dài `history` luôn bằng `1`.
  - Từ `Khám phá` → mở `Chi tiết địa điểm` → bấm nút Back hệ thống Android → quay đúng về `Khám phá`, không thoát app.
  - Khi mở lại app với phiên đăng nhập hợp lệ (online hoặc offline), app hiển thị màn chờ ngắn rồi vào thẳng `Trang chủ`, không hiện form `LOGIN`.
- **Các trường hợp cần test:**
  1. Đăng nhập thành công → bấm Back phần cứng Android tại `Trang chủ` → không bị lùi về màn hình `LOGIN`.
  2. Đi sâu chuỗi `TRIP_DETAILS` → `RECEIPT_SCANNER` → `OCR_REVIEW` → bấm Back Android 2 lần → về lại `TRIP_DETAILS`.
  3. Đăng xuất từ `Hồ sơ` → về `LOGIN`, bấm Back Android không quay lại được `Hồ sơ`.

---

### `FE-02` · Hoàn thiện UI Đăng nhập/Đăng ký với Google theo môi trường chạy & khóa form đồng nhất
- **Người phụ trách:** Lê Hữu Anh Tú (`lhatu`)
- **Độ ưu tiên:** **P0**
- **Phụ thuộc:** Không (dùng mã lỗi `auth/google-native-unavailable`, `auth/google-client-id-missing` đã có sẵn).
- **Hiện trạng & vấn đề cụ thể:**
  - Khi chạy trong Expo Go trên giả lập Android, bấm `"Đăng nhập bằng Google"` mới báo lỗi đỏ `"Đăng nhập Google cần bản build của TravelSofaka có tích hợp Google Sign-In."`. Ngoài ra nút này bị ẩn khi người dùng chuyển sang chế độ `"Đăng ký ngay"` (`LoginScreen.tsx:210`), trong khi Google Sign-In hỗ trợ cả tạo tài khoản mới.
  - Trong `LoginScreen.tsx`, khi `isLoading === true`, chỉ ô `Email` (`:166`) có `editable={!isLoading}`, còn ô `Tên hiển thị` (`:154`) và `Mật khẩu` (`:178`) vẫn cho sửa chữ trong lúc đang gửi yêu cầu.
- **File liên quan:**
  - `src/presentation/screens/auth/LoginScreen.tsx`
- **Những việc cần thực hiện:**
  - [ ] Hiển thị nút Google ở cả chế độ **Đăng nhập** và **Đăng ký** (`!resetMode`), đổi nhãn linh hoạt (`"Tiếp tục bằng Google"` hoặc `"Đăng nhập bằng Google"`), kèm dải phân cách trực quan `"hoặc"`.
  - [ ] Kiểm tra khả năng sẵn sàng của Google Sign-In trên UI (ví dụ trên Native kiểm tra biến `process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` và trạng thái môi trường Expo Go qua `Constants.executionEnvironment === 'storeClient'` hoặc bắt mã lỗi `auth/google-native-unavailable`): hiển thị chú thích nhỏ gọn, rõ ràng bên dưới nút khi đang chạy trong Expo Go (*"Lưu ý: Trên Expo Go hãy dùng Email/Mật khẩu; Google Sign-In hoạt động trên Web và bản cài APK/Dev Build"*) để người chấm bài hiểu ngay giới hạn kỹ thuật của Expo Go trước khi bấm.
  - [ ] Bổ sung `editable={!isLoading}` cho ô `Tên hiển thị` và `Mật khẩu`, thêm nút ẩn/hiện mật khẩu (`rightElement` của `Input`) và `returnKeyType` / `onSubmitEditing` hợp lý.
- **Tiêu chí nghiệm thu:**
  - Mở app trên Expo Go thấy chú thích rõ ràng, chuyên nghiệp; mở trên Web hoặc bản Dev Build không hiện cảnh báo hạn chế Expo Go.
  - Chuyển sang `"Đăng ký ngay"` vẫn thấy lựa chọn đăng nhập nhanh bằng Google; khi `isLoading = true` mọi ô nhập đều khóa đồng nhất.
- **Các trường hợp cần test:**
  1. Chuyển đổi qua lại Đăng nhập ↔ Đăng ký ↔ Quên mật khẩu: lỗi cũ được xóa sạch, nút Google ẩn ở Quên mật khẩu và hiện ở cả Đăng nhập/Đăng ký.
  2. Bấm ẩn/hiện mật khẩu hoạt động đúng, không làm mất con trỏ hoặc nội dung đã gõ.
  3. Bấm Đăng nhập trên Expo Go / Web khi hủy popup Google (`user === null`) không hiện thông báo lỗi giả.

---

### `FE-03` · Giao diện quản lý thành viên nhóm trong chuyến đi & hiển thị tên thật khi chia tiền (`Split Bill`)
- **Người phụ trách:** Lê Hữu Anh Tú (`lhatu`)
- **Độ ưu tiên:** **P1**
- **Phụ thuộc:** Hợp đồng store `addMemberToActiveTrip`, `removeMemberFromActiveTrip` và `memberLabels` từ `BE-05`.
- **Hiện trạng & vấn đề cụ thể:**
  - `TripDetailsExpenseScreen.tsx`, `TripPlannerScreen.tsx` chưa có giao diện thêm/bớt thành viên cho chuyến đi → `activeTrip.joinedMemberUids` luôn chỉ có `[uid]` (1 người), khiến tính năng **Chia tiền nhóm (Split Bill)** không thể thao tác thực tế trên UI.
  - `TripOverview.tsx:84` và `OCRExpenseReviewScreen.tsx:263` đang in `{member === uid ? 'Bạn' : member}` — nếu có thành viên thứ 2 là UID Firebase thì màn hình hiện chuỗi UID thô khó đọc.
- **File liên quan:**
  - `src/presentation/screens/TripDetailsExpenseScreen.tsx`
  - `src/presentation/screens/TripOverview.tsx`
  - `src/presentation/screens/OCRExpenseReviewScreen.tsx`
  - `src/presentation/components/common/` *(có thể tách component `TripMembersSheet.tsx` hoặc đặt trong `TripOverview.tsx`)*
- **Những việc cần thực hiện:**
  - [ ] Trên `TripDetailsExpenseScreen.tsx` (khu vực thông tin thành viên hoặc thẻ chi phí nhóm), thêm nút **"Thành viên (N)" / "+ Thêm bạn"** mở Modal quản lý thành viên của chuyến đang mở.
  - [ ] Trong Modal quản lý thành viên:
    - Hiển thị danh sách thành viên hiện tại của chuyến đi kèm nhãn `"Chủ chuyến"` / `"Bạn"`.
    - Ô nhập để thêm thành viên mới (hỗ trợ nhập **email tài khoản đã đăng ký** để chia sẻ chuyến đa tài khoản thật, hoặc nhập **tên bạn đồng hành** theo hợp đồng `BE-05`), có trạng thái loading và báo lỗi tiếng Việt rõ ràng (ví dụ trùng thành viên, email không hợp lệ).
    - Nút xóa thành viên khỏi chuyến (chỉ cho phép xóa thành viên không phải chủ chuyến, có `Alert` xác nhận).
  - [ ] Sử dụng hàm/bản đồ ánh xạ tên hiển thị `resolveMemberLabel(memberId)` (từ `memberLabels` của `tripStore` trong mục 9: ưu tiên `"Bạn"` nếu trùng `user.uid`, sau đó là `displayName` / tên bạn đồng hành, fallback rút gọn an toàn) tại cả hai nơi:
    - Dãy chip `"CHIA ĐỀU CHO"` trên `OCRExpenseReviewScreen.tsx`.
    - Bảng `"Phần chi của từng người"` trên `TripOverview.tsx` và nội dung `Share.share` khi bấm `"Chia sẻ"` chuyến đi.
- **Tiêu chí nghiệm thu:**
  - Từ một chuyến đi mới (1 thành viên), người dùng thêm được 2 người bạn ngay trên giao diện → số lượng cập nhật lên `3 thành viên`.
  - Mở `"Quét hóa đơn"` hoặc `"+ Nhập chi phí thủ công"`, nhập `100.000 ₫`, thấy đủ 3 chip tên người thật (`✓ Bạn · 33.334 ₫`, `✓ Minh · 33.333 ₫`, `✓ Lan · 33.333 ₫`), bỏ chọn 1 người thì tự chia lại `50.000 ₫ / người`.
  - Bảng `"Phần chi của từng người"` ở `TripDetailsExpenseScreen` hiển thị đúng tên từng người và tổng cộng khớp 100% với `"ĐÃ CHI"`.
- **Các trường hợp cần test:**
  1. Thêm thành viên bằng email của tài khoản Firebase thứ 2 → đăng nhập tài khoản thứ 2 thấy chuyến đi chung và tên hiển thị đúng ở cả hai máy.
  2. Bỏ chọn hết thành viên khi lưu hóa đơn → UI chặn và nhắc cần ít nhất 1 người chịu chi phí.
  3. Xóa 1 thành viên đã từng có trong khoản chi cũ → bảng tổng kết vẫn giữ lịch sử phần tiền khoản chi cũ, các khoản chi mới không còn hiện chip người đã xóa.

---

### `FE-04` · Cải tiến UI Quét & Duyệt hóa đơn OCR: bỏ tự bật camera, xác nhận Cloud OCR & xử lý kết quả rỗng
- **Người phụ trách:** Lê Hữu Anh Tú (`lhatu`)
- **Độ ưu tiên:** **P1**
- **Phụ thuộc:** Hợp đồng tùy chọn `OCRScanOptions` (`allowCloudOCR`) và trường `ocrSource` từ `BE-04`.
- **Hiện trạng & vấn đề cụ thể:**
  - `ReceiptScannerScreen.tsx:44-52` tự động bật camera hệ thống sau `150ms` khi mở màn hình, gây bất tiện khi người dùng muốn chọn ảnh hóa đơn có sẵn trong thư viện.
  - `ReceiptScannerScreen.tsx:125-134` không kiểm tra kết quả OCR rỗng (`amount === 0 && !rawText?.trim()`), vẫn hiện `"Trích xuất thành công!"` rồi chuyển sang màn Review với `"Hóa đơn chưa nhận diện"` và độ tin cậy `0%`.
  - Chưa hỏi ý kiến người dùng trước khi gửi ảnh hóa đơn qua dịch vụ OCR đám mây bên ngoài khi thiết bị không có ML Kit on-device.
- **File liên quan:**
  - `src/presentation/screens/ReceiptScannerScreen.tsx`
  - `src/presentation/screens/OCRExpenseReviewScreen.tsx`
- **Những việc cần thực hiện:**
  - [ ] Xóa `useEffect` tự động gọi `handleLaunchCamera()` sau `150ms` trên `ReceiptScannerScreen.tsx`; để người dùng chủ động chọn **"Chụp hóa đơn"** hoặc **"Chọn ảnh từ máy"** (thêm nút phụ **"Nhập thủ công không cần ảnh"** ngay dưới khung ngắm để thoát nhanh khi cần).
  - [ ] Tích hợp kiểm soát quyền riêng tư Cloud OCR: mặc định gọi quét on-device trước; nếu `BE-04` báo cần Cloud OCR dự phòng (`code === 'ocr/cloud-consent-required'`) hoặc người dùng bật công tắc *"Cho phép nhận diện qua đám mây khi thiết bị không hỗ trợ OCR nội bộ"*, hiển thị `Alert` giải thích rõ ảnh hóa đơn sẽ gửi tới dịch vụ nhận diện trực tuyến — người dùng đồng ý mới gọi lại với `{ allowCloudOCR: true }`, từ chối thì chuyển thẳng sang nhập thủ công kèm ảnh xem trước.
  - [ ] Kiểm tra kết quả sau `scanReceipt`: nếu `!result.rawText?.trim()` hoặc (`result.amount <= 0 && result.confidence <= 0.15`), **không** báo `"Trích xuất thành công!"` mà hiện hộp thoại thông báo không đọc được chữ rõ nét, cho chọn **"Chụp/Chọn lại"** hoặc **"ự nhập thông tin"** (với `merchantName: ''` sạch sẽ thay vì gán chữ `"Hóa đơn chưa nhận diện"` vào ô input).
  - [ ] Trên `OCRExpenseReviewScreen.tsx`, thêm nút chip nhỏ **"Hôm nay"** cạnh nhãn `NGÀY` để điền nhanh `displayDate(new Date())` khi hóa đơn mờ ngày tháng.
- **Tiêu chí nghiệm thu:**
  - Mở màn `Quét hóa đơn` hiển thị khung ngắm ngay lập tức, không tự nhảy sang camera hệ thống.
  - Trên Expo Go khi chưa cấp phép Cloud OCR hoặc khi tắt mạng quét ảnh trắng, app thông báo rõ ràng và cho chuyển sang nhập tay với ô tên quán trống (không điền sẵn chữ `"Hóa đơn chưa nhận diện"`).
  - Nhấn chip `"Hôm nay"` trên màn Review điền đúng ngày hiện tại định dạng `dd/mm/yyyy`.
- **Các trường hợp cần test:**
  1. Chọn ảnh hóa đơn thật từ thư viện khi online (đồng ý Cloud OCR) → trích xuất đúng tên quán, số tiền, ngày và độ tin cậy.
  2. Tắt mạng quét ảnh bất kỳ → không treo quá 12s, hiện lựa chọn Nhập thủ công và lưu khoản chi ngoại tuyến thành công.
  3. Đổi chuyến đi hoặc bấm Đóng giữa lúc đang quét → không nhảy màn hình muộn sang chuyến mới.

---

### `FE-05` · Hoàn thiện UI Lập lịch trình (`TripPlanner`) & ảnh bìa động, cảnh báo ngân sách, làm mới ở `TripDetails`
- **Người phụ trách:** Lê Hữu Anh Tú (`lhatu`)
- **Độ ưu tiên:** **P1**
- **Phụ thuộc:** Phối hợp trạng thái ngân sách từ `BE-05` và thông báo ngân sách dự kiến AI từ `BE-06`.
- **Hiện trạng & vấn đề cụ thể:**
  - `TripPlannerScreen.tsx:131` ẩn hoàn toàn bộ chọn Ngày và danh sách hoạt động khi tạo chuyến mới (`!editId`); khi thêm/sửa hoạt động thủ công chỉ cho nhập tiêu đề, gán cứng giờ `'10:00'` và chi phí `100.000 ₫`, chưa cho sửa giờ/địa điểm/chi phí dự kiến và chưa có thao tác đánh dấu hoàn thành hoạt động (`isCompleted`).
  - Khi giảm `SỐ NGÀY` của chuyến đang sửa (ví dụ từ 3 ngày xuống 2 ngày), chưa cảnh báo các hoạt động thuộc ngày bị cắt.
  - `TripDetailsExpenseScreen.tsx:112` dùng cứng ảnh Cầu Vàng Đà Nẵng cho mọi chuyến đi; thẻ ngân sách chưa hiện nhãn trạng thái (`An toàn` / `Sắp vượt ngân sách (≥80%)` / `Đã vượt ngân sách`) và chưa có kéo-để-làm-mới (`RefreshControl`).
- **File liên quan:**
  - `src/presentation/screens/planner/TripPlannerScreen.tsx`
  - `src/presentation/screens/planner/plannerDraft.ts`
  - `src/presentation/screens/TripDetailsExpenseScreen.tsx`
- **Những việc cần thực hiện:**
  - [ ] Trên `TripPlannerScreen.tsx`:
    - Cho phép thêm/sửa/xóa hoạt động thủ công trong state nháp ngay cả khi đang **tạo chuyến mới** (`!editId`), và truyền danh sách hoạt động nháp này khi bấm `"Lưu và mở chuyến đi"`.
    - Mở rộng form thêm/sửa hoạt động: cho phép nhập **Giờ (`HH:MM`, mặc định `09:00`)**, **Tên hoạt động**, **Địa điểm** (mặc định điểm đến đầu), và **Chi phí dự kiến (`₫`, tùy chọn, mặc định `0`)**.
    - Hiển thị tổng chi phí dự kiến của lịch trình (so với `NGÂN SÁCH` chuyến đi); nếu lịch trình AI hoặc thủ công có tổng chi phí dự kiến vượt ngân sách, hiển thị banner cảnh báo màu hổ phách (`amber`) để người dùng biết và điều chỉnh.
    - Khi người dùng lưu chuyến đang sửa với `SỐ NGÀY` nhỏ hơn `dayIndex` lớn nhất hiện có, hiện `Alert` xác nhận trước khi lưu (để `BE-06` lược bỏ hoặc gộp các hoạt động vượt ngày).
  - [ ] Trên `TripDetailsExpenseScreen.tsx`:
    - Lấy ảnh bìa động theo `resolvePlace({ title: activeTrip.destinations[0] })?.image` (nếu không khớp danh mục mới fallback về ảnh mặc định).
    - Hiển thị `Badge` trạng thái ngân sách (`An toàn` / `Cảnh báo ≥80%` / `Vượt ngân sách` / `Chưa đặt hạn mức` khi `totalBudget === 0`) kèm phần trăm `${budgetUsagePercentage}%`.
    - Cho phép bấm tích hoàn thành (`isCompleted`) từng hoạt động ngay trong thẻ `"Lịch trình"` (gọi `updateActivity`) và thêm `RefreshControl` gọi `restore()` để tải cập nhật mới nhất từ Firestore.
- **Tiêu chí nghiệm thu:**
  - Tạo chuyến mới đi `"Sa Pa"`, thêm ngay 2 hoạt động thủ công với giờ `08:30` (`50.000 ₫`) và `14:00` (`200.000 ₫`), bấm Lưu → mở ra `TripDetailsExpenseScreen` thấy ảnh bìa Sa Pa (không còn ảnh Đà Nẵng) và đủ 2 hoạt động đúng giờ, đúng tiền.
  - Chi tiêu chạm `80%` hoặc `100%` hoặc ngân sách `0 ₫` → màu thanh tiến độ và badge cảnh báo trên `TripDetailsExpenseScreen` đổi đúng màu/nhãn ngay lập tức.
- **Các trường hợp cần test:**
  1. Tạo lịch bằng Gemini AI thất bại (thiếu key hoặc mất mạng) → toàn bộ dữ liệu form và hoạt động nháp đã nhập vẫn giữ nguyên, không bị xóa trắng.
  2. Giảm chuyến 3 ngày (có hoạt động ở Ngày 3) xuống 2 ngày → hiện hộp thoại xác nhận rõ ràng trước khi lưu.
  3. Kéo xuống (`pull-to-refresh`) trên `TripDetailsExpenseScreen` → cập nhật lại chuyến đi và khoản chi từ server.

---

### `FE-06` · Avatar dự phòng chữ cái đầu, nút xóa bài chính chủ, chuẩn hóa `KeyboardAvoidingView`, font & test UI
- **Người phụ trách:** Lê Hữu Anh Tú (`lhatu`)
- **Độ ưu tiên:** **P2**
- **Phụ thuộc:** Phối hợp action `deletePost(postId)` từ `BE-07` cho nút xóa bài viết.
- **Hiện trạng & vấn đề cụ thể:**
  - `HomeScreen.tsx:201` và `CommentSheet.tsx:66` render `<Image source={{ uri: "" }} />` khi tài khoản chưa có avatar, gây cảnh báo React Native và hiện ô xám rỗng.
  - Người dùng chưa có nút xóa bài viết do chính mình đăng trên `HomeScreen` / `ProfileScreen`.
  - `ProfileScreen.tsx:179-186` chỉ đọc `cache.getByAuthor(uid)` khi đổi `uid`, nên khi xóa bài hoặc làm mới feed có thể còn lưu ảnh cũ trong state `cached`.
  - `RootNavigator.tsx:68` bọc các màn biểu mẫu trong `ScrollView` chưa có `KeyboardAvoidingView`; `CommentSheet.tsx:79` để `behavior={undefined}` bên trong `Modal` trên Android; `src/core/theme/typography.ts:4-28` khai báo font `PlusJakartaSans-*` chưa từng được nhúng vào `assets/`.
- **File liên quan:**
  - `src/presentation/components/common/` *(tạo `AvatarCircle.tsx` và export qua `index.ts`)*
  - `src/presentation/screens/feed/HomeScreen.tsx`
  - `src/presentation/components/social/CommentSheet.tsx`
  - `src/presentation/screens/profile/ProfileScreen.tsx`
  - `src/presentation/navigation/RootNavigator.tsx`
  - `src/core/theme/typography.ts`
  - `scripts/test_ui.ts`
- **Những việc cần thực hiện:**
  - [ ] Tạo component dùng chung `AvatarCircle` (`uri?: string`, `name: string`, `size: number`): nếu `uri` hợp lệ (`https://` hoặc `file://`) và không lỗi tải (`onError`) thì hiện `<Image>`, ngược lại hiển thị vòng tròn nền Teal nhạt với chữ cái đầu viết hoa của `name` (fallback `'U'`). Áp dụng đồng bộ cho `HomeScreen`, `CommentSheet` và `ProfileScreen`.
  - [ ] Thêm nút **"Xóa bài viết"** (kèm `Alert` xác nhận hủy/xóa, khóa nút khi đang xóa) cho bài viết có `post.authorUid === user.uid` trong Modal xem bài viết ở `ProfileScreen.tsx` và trên thẻ bài viết của `HomeScreen.tsx` (gọi `useSocialStore().deletePost(post.id)` từ `BE-07`). Đồng bộ lại danh sách `cached` ở `ProfileScreen` mỗi khi `posts` thay đổi.
  - [ ] Bọc `KeyboardAvoidingView` phù hợp theo nền tảng trong `RootNavigator.tsx` và `CommentSheet.tsx` để bàn phím ảo không che nút gửi bình luận, ghi chú đánh giá địa điểm và nút lưu chi phí.
  - [ ] Dọn `fontFamilies` trong `src/core/theme/typography.ts` về font hệ thống chuẩn của từng nền tảng (`System` / `sans-serif`) để tránh lệch `fontWeight` trên Android/iOS khi không cài gói font ngoài.
  - [ ] Mở rộng `scripts/test_ui.ts` kiểm tra component mới và đảm bảo toàn bộ nhãn UI mới đều là tiếng Việt chuẩn.
- **Tiêu chí nghiệm thu:**
  - Tài khoản mới đăng ký bằng Email (chưa tải avatar) khi đăng bài và bình luận đều hiện avatar chữ cái đầu sắc nét, không phát sinh cảnh báo `source.uri should not be an empty string` trên Metro log.
  - Chủ bài viết xóa được bài của mình (và không thấy nút xóa trên bài của người khác); bài biến mất ngay ở cả `Trang chủ` lẫn lưới ảnh `Hồ sơ`.
- **Các trường hợp cần test:**
  1. Mở bàn phím gõ bình luận ở `CommentSheet` và gõ ghi chú ở `DestinationDetailsScreen` trên màn hình `720x1440` → ô nhập và nút Gửi/Lưu luôn nổi trên bàn phím.
  2. Ảnh bài viết hoặc avatar bị lỗi URL (`404`) → `AvatarCircle` tự chuyển sang chữ cái đầu không vỡ bố cục.
  3. Chạy `npx tsx scripts/test_ui.ts` và `npm run typecheck` đạt 100%.

---

## 7. Danh sách nhiệm vụ BACKEND — Nguyễn Tùng Lâm (`pie-12`)

---

### `BE-01` · Khóa lỗ hổng phân quyền `expenses`/`trips` trong Firestore Rules & sửa `upsertPost` an toàn
- **Người phụ trách:** Nguyễn Tùng Lâm (`pie-12`)
- **Độ ưu tiên:** **P0**
- **Phụ thuộc:** Không.
- **Hiện trạng & vấn đề cụ thể:**
  - `src/core/firebase/firestore.rules:47-52`:
    - `allow create: if isAuthenticated();` cho phép bất kỳ người dùng đăng nhập nào tạo chi phí vào `tripId` của người khác mà không cần thuộc `joinedMemberUids` / `creatorUid`.
    - `allow write` chỉ kiểm tra `resource.data.tripId`, chưa kiểm tra `request.resource.data.tripId == resource.data.tripId` khi `update` (cho phép dời khoản chi sang chuyến của người khác).
  - `src/core/firebase/firestore.rules:30-39`:
    - Khi `create` chuyến đi chưa bắt buộc `request.auth.uid in request.resource.data.joinedMemberUids`.
    - Khi `update` chuyến đi chưa chặn thành viên sửa `creatorUid` (`request.resource.data.creatorUid == resource.data.creatorUid`).
  - `src/data/datasources/remote/firestore/PostRemoteDataSource.ts:78-85`: `upsertPost` đẩy cả `likesCount`, `commentsCount`, `timeAgo`, `isSynced` trong `setDoc(..., { merge: true })`. Nếu document đã tồn tại trên Firestore từ lần thử trước và đã có người thả tim/bình luận, rule `posts` `allow update` (`:84`) sẽ chặn `permission-denied` vì `affectedKeys()` chạm vào `likesCount`/`commentsCount`.
- **File liên quan (Lâm toàn quyền sửa):**
  - `src/core/firebase/firestore.rules`
  - `src/data/datasources/remote/firestore/PostRemoteDataSource.ts`
  - `scripts/test_social_e2e.mjs`
- **Những việc cần thực hiện:**
  - [ ] Củng cố `src/core/firebase/firestore.rules`:
    - Ở `/trips/{tripId}`:
      - `allow create`: yêu cầu `isAuthenticated() && request.resource.data.creatorUid == request.auth.uid && request.auth.uid in request.resource.data.joinedMemberUids`.
      - `allow update`: yêu cầu `isTripMember(resource.data) && request.resource.data.creatorUid == resource.data.creatorUid && resource.data.creatorUid in request.resource.data.joinedMemberUids`.
    - Ở `/expenses/{expenseId}`: tách rõ `read`, `create`, `update`, `delete`:
      - `allow read, delete`: `isTripMember(get(/databases/$(database)/documents/trips/$(resource.data.tripId)).data)`.
      - `allow create`: `request.resource.data.tripId is string && request.resource.data.amount is number && request.resource.data.amount > 0 && isTripMember(get(/databases/$(database)/documents/trips/$(request.resource.data.tripId)).data)`.
      - `allow update`: `request.resource.data.tripId == resource.data.tripId && request.resource.data.amount is number && request.resource.data.amount > 0 && isTripMember(get(/databases/$(database)/documents/trips/$(resource.data.tripId)).data)`.
  - [ ] Sửa `PostRemoteDataSource.upsertPost(post)`: kiểm tra `getDoc(doc(this.col, id))` (hoặc dùng `runTransaction`): nếu document chưa tồn tại thì tạo mới với `likesCount: 0, commentsCount: 0, createdAt: Timestamp.fromMillis(post.createdAt)` và loại bỏ trường chỉ dùng ở UI (`timeAgo`, `isSynced`); nếu document đã tồn tại của cùng `authorUid` thì chỉ cập nhật các trường nội dung cho phép (`caption`, `destinationTag`, `imageUrl`, `authorName`, `authorAvatar`), không đụng vào `likesCount`, `commentsCount`, `lastCommentId`.
  - [ ] Cập nhật `scripts/test_social_e2e.mjs` (bước 5 & 6) dùng commit nguyên tử kèm `likes/{uid}` và `lastCommentId` khớp đúng rule hiện hành, bổ sung bước kiểm tra chặn tạo `expense` trái phép vào chuyến của người khác.
  - [ ] *(Khi chuyển sang giai đoạn triển khai sau khi PR được duyệt)* Deploy `firestore.rules` lên project `travelsofaka` và xác nhận bằng kiểm thử phân quyền.
- **Tiêu chí nghiệm thu:**
  - Tài khoản B (không nằm trong `joinedMemberUids` của chuyến A) gọi Firestore tạo/đọc/sửa/xóa `expenses` gắn `tripId` của chuyến A đều bị trả `403 PERMISSION_DENIED`.
  - Thành viên chuyến chung không thể đổi `creatorUid` hoặc xóa chuyến của chủ chuyến.
  - Gọi `upsertPost` lặp lại lần 2 trên một bài viết đã có `likesCount = 3` trên Firestore thành công và giữ nguyên `likesCount = 3`.
- **Các trường hợp cần test:**
  1. Tạo chuyến mới → thêm khoản chi hợp lệ bởi thành viên trong chuyến → thành công (`200`).
  2. Thử `update` khoản chi đổi `tripId` sang chuyến của người lạ → bị từ chối (`403`).
  3. Retry `upsertPost` sau khi bài đã được tài khoản khác thả tim & bình luận → không lỗi `permission-denied`, không reset bộ đếm về 0.

---

### `BE-02` · Lưu bền vững phiên Firebase Auth (`AsyncStorage`) & khôi phục phiên an toàn khi offline
- **Người phụ trách:** Nguyễn Tùng Lâm (`pie-12`)
- **Độ ưu tiên:** **P0**
- **Phụ thuộc:** Không (cung cấp hợp đồng `isAuthReady` cho `FE-01`).
- **Hiện trạng & vấn đề cụ thể:**
  - Đã tái hiện trên Metro runtime: `src/core/firebase/firebaseConfig.ts:20` dùng `getAuth(app)` khiến React Native rơi về `inMemoryPersistence`, đăng nhập xong tắt app mở lại là mất phiên.
  - `src/data/datasources/remote/firestore/AuthRemoteDataSource.ts:35,118`: `loginWithEmail` và `onAuthChanged` gọi `await getDoc(doc(db, 'users', uid))` không có `try/catch`. Khi mở lại app ở chế độ máy bay (offline), `getDoc` ném lỗi kết nối làm kẹt toàn bộ callback khôi phục người dùng vào `authStore`.
  - Đang có 2 file `src/core/authStore.ts` và `src/presentation/stores/authStore.ts` (re-export), nhưng chưa có cờ `isAuthReady: boolean` và hàm `initAuthSession()`.
- **File liên quan:**
  - `package.json`, `package-lock.json` *(cài `@react-native-async-storage/async-storage` tương thích Expo SDK 58 qua `npx expo install @react-native-async-storage/async-storage`)*
  - `src/core/firebase/firebaseConfig.ts`
  - `src/core/authStore.ts`
  - `src/presentation/stores/authStore.ts`
  - `src/data/datasources/remote/firestore/AuthRemoteDataSource.ts`
  - `scripts/test_account.ts`
- **Những việc cần thực hiện:**
  - [ ] Trong `firebaseConfig.ts`, cấu hình `initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })` trên React Native (`Platform.OS !== 'web'`), có fallback an toàn về `getAuth(app)` khi chạy trên Web, hot-reload (`getApps().length > 0`) hoặc môi trường Node test.
  - [ ] Lưu bản đệm hồ sơ người dùng gần nhất (`uid`, `email`, `displayName`, `avatarUrl`, `bio`, `location`) vào SQLite hoặc `AsyncStorage` theo `uid`; trong `AuthRemoteDataSource.onAuthChanged` và `loginWithEmail`, bọc `getDoc(doc(db, 'users', uid))` trong `try/catch`: nếu online đọc được Firestore thì cập nhật cache hồ sơ, nếu offline/lỗi mạng thì dùng cache hồ sơ cục bộ hoặc `mapFirebaseUser(firebaseUser)` để phiên vẫn khôi phục tức thì.
  - [ ] Bổ sung vào `useAuthStore` (`src/core/authStore.ts`):
    - `isAuthReady: boolean` (khởi tạo `false`, chuyển thành `true` ngay khi `onAuthStateChanged` trả kết quả đầu tiên).
    - `initAuthSession: () => () => void` (idempotent, tự kích hoạt lắng nghe phiên Firebase Auth và đồng bộ `setUser`).
  - [ ] Bổ sung test vào `scripts/test_account.ts` cho kịch bản khôi phục phiên khi Firestore ngoại tuyến và dọn sạch phiên khi đăng xuất.
- **Tiêu chí nghiệm thu:**
  - Khởi động Metro & mở app trên giả lập Android: **không còn** cảnh báo `@firebase/auth ... without providing AsyncStorage`.
  - Đăng nhập → tạo chuyến đi → bật Chế độ máy bay → đóng hẳn app → mở lại app khi vẫn offline: `isAuthReady` chuyển sang `true`, `user` được khôi phục đúng `uid`/`displayName` và đọc thấy đầy đủ chuyến đi, chi phí, bài viết trong SQLite.
- **Các trường hợp cần test:**
  1. Mở lại app khi có mạng → tự khôi phục đúng hồ sơ Firestore mới nhất (gồm cả `bio`, `location`, `avatarUrl`).
  2. Mở lại app khi bật Airplane Mode → không treo ở màn loading, vào thẳng app với thông tin hồ sơ đã lưu.
  3. Bấm Đăng xuất → đóng hẳn app → mở lại (cả online lẫn offline) → luôn đứng ở màn hình Đăng nhập (`user === null`).

---

### `BE-03` · Sửa đồng bộ đa thiết bị cho Chuyến đi/Chi phí/Bài đã xóa & fallback preset Avatar Cloudinary
- **Người phụ trách:** Nguyễn Tùng Lâm (`pie-12`)
- **Độ ưu tiên:** **P0**
- **Phụ thuộc:** Không.
- **Hiện trạng & vấn đề cụ thể:**
  - Đã tái hiện thực nghiệm: `src/data/repositories/TripRepositoryImpl.ts:47-51` bỏ qua mọi `trip.id` đã có trong bảng `trips` dù `is_synced = 1`, khiến thay đổi lịch trình/ngân sách/thành viên từ thiết bị khác không bao giờ đồng bộ về máy.
  - Khi chuyến đi hoặc khoản chi bị xóa trên Firestore từ thiết bị khác, các dòng `is_synced = 1` không còn trên server vẫn nằm lại mãi trong SQLite cục bộ; bảng `deleted_items` chưa được dọn sau khi `SyncEngine` xóa thành công trên server.
  - `src/data/datasources/local/sqlite/PostLocalDataSource.ts:39-45`: `getByAuthor(uid)` chưa lọc `(is_synced = 0 OR is_in_feed = 1)`, nên bài đã xóa trên server vẫn hiện trong tab Bài viết của Hồ sơ.
  - `src/data/datasources/remote/storage/CloudinaryStorageDataSource.ts:10,30-35`: thiếu fallback `AVATAR_UPLOAD_PRESET || POST_UPLOAD_PRESET`, làm hỏng tính năng đổi ảnh đại diện trên các máy dùng `.env` chỉ có 1 preset chung.
- **File liên quan:**
  - `src/data/repositories/TripRepositoryImpl.ts`
  - `src/data/repositories/ExpenseRepositoryImpl.ts`
  - `src/data/datasources/local/sqlite/TripLocalDataSource.ts`
  - `src/data/datasources/local/sqlite/ExpenseLocalDataSource.ts`
  - `src/data/datasources/local/sqlite/PostLocalDataSource.ts`
  - `src/data/datasources/sync/SyncEngine.ts`
  - `src/data/datasources/remote/storage/CloudinaryStorageDataSource.ts`
  - `scripts/test_trip_expenses.ts`, `scripts/test_integrity.ts`
- **Những việc cần thực hiện:**
  - [ ] Sửa `TripRepositoryImpl.getTrips(uid)`:
    - Khi `remote.getTrips(uid)` thành công (kể cả mảng rỗng `[]`), mở `writeTransaction`: chỉ giữ lại không ghi đè những chuyến đang có thay đổi cục bộ chưa đẩy (`is_synced = 0`) hoặc nằm trong `deleted_items`; với các chuyến `is_synced = 1` đã có trên máy, **cập nhật** đầy đủ dữ liệu mới từ server (`title`, `destinations`, `startDate`, `endDate`, `budgetTotal`, `joinedMemberUids`, `activities`), đồng thời xóa các chuyến `is_synced = 1` của `uid` không còn tồn tại trong danh sách server trả về.
  - [ ] Sửa `ExpenseRepositoryImpl.getExpensesByTrip(tripId, isCurrent)`:
    - Khi `remote.getExpensesByTrip(tripId)` thành công (phân biệt rõ giữa *trả mảng rỗng từ server* với *ném lỗi mạng* — không dùng `.catch(() => [])` nuốt lỗi mạng làm xóa nhầm cache!), cập nhật các khoản chi `is_synced = 1`, xóa các khoản chi `is_synced = 1` đã bị xóa trên server, giữ nguyên các khoản `is_synced = 0` đang chờ đẩy, và tính lại `trips.spent_total` chuẩn xác trong cùng transaction.
  - [ ] Trong `SyncEngine.pushItem`: sau khi `deleteTrip` hoặc `deleteExpense` thành công trên Firestore, dọn dòng tương ứng trong `deleted_items`.
  - [ ] Trong `PostLocalDataSource.getByAuthor(uid)`: chỉ lấy `WHERE author_uid = ? AND (is_synced = 0 OR is_in_feed = 1) ORDER BY created_at DESC`.
  - [ ] Trong `CloudinaryStorageDataSource.ts`: đọc `process.env` động theo thời điểm gọi (hoặc cho phép `const preset = process.env.EXPO_PUBLIC_CLOUDINARY_AVATAR_UPLOAD_PRESET?.trim() || process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET?.trim()`) để nếu người dùng có preset riêng cho avatar thì ưu tiên dùng, nếu chưa cấu hình thì tự dùng preset chung mà không báo lỗi.
  - [ ] Viết bổ sung test đa thiết bị (máy B sửa/xóa chuyến & khoản chi → máy A làm mới nhận đúng dữ liệu mới nhưng vẫn bảo toàn bản ghi `is_synced = 0` chưa gửi) trong `scripts/test_trip_expenses.ts`.
- **Tiêu chí nghiệm thu:**
  - Kịch bản thực nghiệm `[REPRO 3]` PASS: máy B đổi tên chuyến và ngân sách trên server → máy A gọi `restore()`/`getTrips()` nhận đúng tên mới và ngân sách mới.
  - Máy A tắt mạng (lỗi kết nối Firestore) → **không** xóa bất kỳ chuyến đi hay khoản chi nào đã cache trong SQLite.
  - Đổi ảnh đại diện với `.env` hiện tại (chỉ có `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET`) tải lên Cloudinary thành công.
- **Các trường hợp cần test:**
  1. Máy B sửa chuyến đang `is_synced = 1` ở máy A → máy A cập nhật mới; nhưng nếu máy A đang có chỉnh sửa offline `is_synced = 0` cho chuyến đó → máy A giữ bản `is_synced = 0` cho tới khi đẩy xong.
  2. Máy B xóa 1 khoản chi → máy A mở lại chuyến thấy khoản chi đó biến mất và `spentTotal` giảm đúng số tiền.
  3. Server trả danh sách bài viết sau khi 1 bài bị xóa → `getByAuthor` không còn trả bài đã bị xóa.

---

### `BE-04` · Xóa API key OCR hardcode, bổ sung cổng kiểm soát quyền riêng tư Cloud OCR & mã kết quả chuẩn
- **Người phụ trách:** Nguyễn Tùng Lâm (`pie-12`)
- **Độ ưu tiên:** **P0**
- **Phụ thuộc:** Không (cung cấp hợp đồng `OCRScanOptions` & `ocrSource` cho `FE-04`).
- **Hiện trạng & vấn đề cụ thể:**
  - `src/data/datasources/remote/ocr/MLKitOCRDataSource.ts:73-78` hardcode 3 API key OCR.space thật trong mảng `CLOUD_OCR_KEYS`.
  - Khi ML Kit native không khả dụng (như trên Expo Go), ảnh hóa đơn `base64` tự động gửi thẳng ra dịch vụ bên ngoài `api.ocr.space` mà không có cờ xác nhận quyền riêng tư của người dùng.
  - Tầng 3 `Tesseract.recognize(..., 'eng')` không tương thích chuẩn với runtime Hermes trên React Native mobile và chỉ đặt ngôn ngữ `'eng'`.
  - `ScanReceiptOCRUseCase.execute(imageUri)` trong `ExpenseUseCases.ts:18` làm mất tham số `base64Data` và tùy chọn quét.
- **File liên quan:**
  - `src/data/datasources/remote/ocr/MLKitOCRDataSource.ts`
  - `src/domain/repositories/expense_repository.ts`
  - `src/domain/usecases/expense/ExpenseUseCases.ts`
  - `src/data/repositories/ExpenseRepositoryImpl.ts`
  - `src/presentation/stores/expenseStore.ts`
  - `.env.example`
  - `scripts/test_ocr_and_budget.ts`
- **Những việc cần thực hiện:**
  - [ ] **Xóa hoàn toàn** mảng `CLOUD_OCR_KEYS` hardcode khỏi `MLKitOCRDataSource.ts` (không giữ lại bất kỳ key thật nào trong mã nguồn); chỉ đọc key từ `process.env.EXPO_PUBLIC_OCR_SPACE_API_KEY?.trim()`. *(Lưu ý: nhắc nhóm xóa dòng key trong `report/report_2.md` khi biên tập báo cáo nộp, không tự động sửa file báo cáo trong PR code).*
  - [ ] Mở rộng hợp đồng `OCRScanOptions` và `OCRScanResult` trong `src/domain/repositories/expense_repository.ts`:
    - `OCRScanOptions`: `{ allowCloudOCR?: boolean }`
    - `OCRScanResult`: bổ sung `ocrSource?: 'mlkit' | 'cloud' | 'tesseract' | 'sample' | 'none'`.
  - [ ] Chuẩn hóa luồng 3 tầng trong `MLKitOCRDataSource.recognizeText(imageUri, base64Data, options)`:
    1. **Tier 1 (Ưu tiên mặc định — On-device):** Gọi `@react-native-ml-kit/text-recognition` khi module native khả dụng (hoàn toàn nội bộ trên thiết bị, không cần mạng).
    2. **Tier 2 (Web/Node local OCR):** Chỉ gọi `tesseract.js` khi `Platform.OS === 'web'` hoặc môi trường Node test (tránh treo/lỗi Worker trên Hermes Android/iOS).
    3. **Tier 3 (Cloud OCR dự phòng có kiểm soát quyền riêng tư):** Nếu Tier 1 không khả dụng trên mobile (ví dụ đang chạy Expo Go), kiểm tra `EXPO_PUBLIC_OCR_SPACE_API_KEY`:
       - Nếu có key nhưng `options?.allowCloudOCR !== true`: ném lỗi có mã chuẩn `Object.assign(new Error('Cần xác nhận trước khi gửi ảnh hóa đơn qua dịch vụ OCR trực tuyến.'), { code: 'ocr/cloud-consent-required' })` để `FE-04` bật hộp thoại xin phép người dùng.
       - Nếu `options?.allowCloudOCR === true` và có key: gửi tới OCR.space Engine 2 với timeout `12s`.
       - Nếu chưa cấu hình `EXPO_PUBLIC_OCR_SPACE_API_KEY` và không có ML Kit: trả kết quả `ocrSource: 'none'` hoặc mã lỗi `ocr/engine-unavailable` rõ ràng để UI dẫn người dùng sang nhập tay ngay mà không phải chờ timeout.
  - [ ] Cập nhật `ScanReceiptOCRUseCase`, `ExpenseRepositoryImpl.scanReceiptOCR` và `useExpenseStore().scanReceipt(imageUri, base64Data, options)` truyền xuyên suốt `base64Data` và `options`.
  - [ ] Bổ sung unit test cho cơ chế chặn gửi Cloud OCR khi `allowCloudOCR` chưa bật và khi thiếu API key vào `scripts/test_ocr_and_budget.ts`.
- **Tiêu chí nghiệm thu:**
  - Quét toàn bộ mã nguồn `src/` và `scripts/` không còn bất kỳ API key hardcode nào (`K8[0-9]+`, `AIza...`).
  - Khi `allowCloudOCR` là `false`/`undefined` và không có ML Kit native, tuyệt đối không có request mạng nào gửi tới `api.ocr.space`.
- **Các trường hợp cần test:**
  1. ML Kit giả lập khả dụng → nhận diện thành công với `ocrSource === 'mlkit'`, không gọi Cloud.
  2. ML Kit không khả dụng + có `EXPO_PUBLIC_OCR_SPACE_API_KEY` + chưa có `allowCloudOCR` → nhận đúng mã lỗi `ocr/cloud-consent-required`.
  3. ML Kit không khả dụng + `allowCloudOCR: true` → gọi Cloud OCR thành công, bóc tách đúng tên quán/ngày/tổng tiền.

---

### `BE-05` · Sửa toán học ngưỡng ngân sách (`0 ₫`, biên làm tròn) & xây dựng nghiệp vụ Thành viên chuyến đi
- **Người phụ trách:** Nguyễn Tùng Lâm (`pie-12`)
- **Độ ưu tiên:** **P1**
- **Phụ thuộc:** Sau `BE-01`, `BE-03` (cung cấp hợp đồng dữ liệu thành viên cho `FE-03` và trạng thái ngân sách cho `FE-05`).
- **Hiện trạng & vấn đề cụ thể:**
  - Đã tái hiện thực nghiệm tại `CalculateBudgetUseCase.ts:28-39,68`:
    - Khi `totalBudget <= 0` và `totalSpent > 0`, `status` vẫn trả `'SAFE'` và `usagePercentage = 0`.
    - So sánh ngưỡng `80` và `100` trước khi làm tròn `toFixed(1)` làm `799.999 / 1.000.000 ₫` hiện `80%` nhưng vẫn báo `'SAFE'`, và `999.999 / 1.000.000 ₫` hiện `100%` nhưng vẫn báo `'WARNING'`.
  - Chưa có cơ chế dữ liệu để thêm/xóa thành viên vào `TripPlan.joinedMemberUids` hoặc phân giải tên hiển thị cho các thành viên trong chuyến đi.
- **File liên quan:**
  - `src/domain/usecases/expense/CalculateBudgetUseCase.ts`
  - `src/domain/entities/trip.ts`
  - `src/domain/repositories/trip_repository.ts`
  - `src/data/datasources/remote/firestore/TripRemoteDataSource.ts`
  - `src/data/datasources/local/sqlite/database.ts` *(nếu cần cột/bảng nhỏ lưu tên thành viên cục bộ)*
  - `src/data/datasources/local/sqlite/TripLocalDataSource.ts`
  - `src/data/repositories/TripRepositoryImpl.ts`
  - `src/presentation/stores/tripStore.ts`
  - `src/presentation/stores/expenseStore.ts`
  - `scripts/test_ocr_and_budget.ts`, `scripts/test_trip_expenses.ts`
- **Những việc cần thực hiện:**
  - [ ] Sửa `CalculateBudgetUseCase.execute(totalBudget, expenses)`:
    - Nếu `totalBudget <= 0`: khi `totalSpent > 0` trả `status = 'EXCEEDED'`, `statusColor = '#FF6B6B'`, `usagePercentage = 100`; khi `totalSpent === 0` trả `status = 'SAFE'`, `usagePercentage = 0`.
    - Khi `totalBudget > 0`: tránh làm tròn vượt ngưỡng giả ở sát biên! Nếu `totalSpent < totalBudget` thì không được làm tròn hiển thị thành `100%` (dùng `Math.floor(raw * 10) / 10` ở vùng dưới ngưỡng `80` và `100`, hoặc đánh giá `status` dựa trên điều kiện đồng nhất với con số hiển thị: chỉ đạt `80%` / `WARNING` khi `totalSpent * 100 >= totalBudget * 80`, chỉ đạt `100%` / `EXCEEDED` khi `totalSpent >= totalBudget`; ví dụ `799.999 / 1.000.000` hiển thị `79.9%` → `SAFE`, đủ `800.000 / 1.000.000` hiển thị `80%` → `WARNING`; `999.999 / 1.000.000` hiển thị `99.9%` → `WARNING`, đủ `1.000.000` hiển thị `100%` → `EXCEEDED`).
  - [ ] Xây dựng nghiệp vụ quản lý thành viên chuyến đi hỗ trợ **cả đa tài khoản thật lẫn ngoại tuyến**:
    - Bổ sung trường tùy chọn `memberAliases?: Record<string, string>` (ánh xạ `memberId -> tên hiển thị`) trên `TripPlan` (lưu JSON trong SQLite & document `trips` trên Firestore để đồng bộ tên thành viên giữa mọi máy và đọc được khi offline).
    - Khi người dùng nhập một **địa chỉ email** (`/@/`): nếu đang online, truy vấn collection `users` trên Firestore (`where('email', '==', normalizedEmail), limit(1)`) để lấy `uid` và `displayName` thật của bạn học → thêm `uid` vào `joinedMemberUids` và lưu `memberAliases[uid] = displayName` (nhờ vậy tài khoản thứ 2 đăng nhập trên máy khác sẽ thấy ngay chuyến đi chung qua `isTripMember`!). Nếu không tìm thấy tài khoản trên Firestore hoặc nhập **tên bạn đồng hành** (ví dụ `"Minh Anh"`), tạo mã thành viên đồng hành ổn định (ví dụ `guest_<slug>`) hoặc báo rõ khi nhập email chưa đăng ký, đồng thời cập nhật `activeFriends` bên `expenseStore`.
    - Cho phép xóa thành viên khỏi `joinedMemberUids` (chặn không cho xóa `creatorUid`), giữ nguyên `memberAliases` lịch sử để các khoản chi cũ đã chia cho người đó vẫn hiển thị đúng tên và không làm sai tổng tiền đã chi.
  - [ ] Xuất các action rõ ràng trên `useTripStore`: `addMember(input: string): Promise<void>`, `removeMember(memberId: string): Promise<void>`, và bản đồ `memberLabels: Record<string, string>` (xem chi tiết hợp đồng ở mục 9).
  - [ ] Thêm test biên `799.999 / 1.000.000`, `800.000 / 1.000.000`, `999.999 / 1.000.000`, `500.000 / 0` và test thêm/xóa thành viên chia hóa đơn vào `scripts/test_ocr_and_budget.ts` & `scripts/test_trip_expenses.ts`.
- **Tiêu chí nghiệm thu:**
  - Kịch bản `[REPRO 1a]`, `[REPRO 1b]`, `[REPRO 1c]` hoàn toàn nhất quán giữa phần trăm hiển thị và trạng thái màu `SAFE`/`WARNING`/`EXCEEDED`.
  - Thêm thành viên A (email thật) và thành viên B (bạn đồng hành), chia hóa đơn `100.000 ₫` cho 3 người → tổng tiền 3 phần luôn cộng đúng `100.000 ₫`, đóng mở lại SQLite vẫn giữ đủ danh sách thành viên và tên hiển thị.
- **Các trường hợp cần test:**
  1. Chi `799.999 / 1.000.000` → `79.9%` (`SAFE`); chi thêm `1 ₫` (`800.000`) → `80%` (`WARNING`).
  2. Ngân sách `0 ₫`, thêm khoản chi `50.000 ₫` → trạng thái chuyển sang `EXCEEDED`.
  3. Thử xóa chủ chuyến (`creatorUid`) khỏi chuyến đi → bị từ chối ở tầng store/repository.

---

### `BE-06` · Củng cố Gemini AI (timeout, kiểm soát tổng chi phí dự kiến, chuẩn hóa giờ) & cấu hình EAS Build
- **Người phụ trách:** Nguyễn Tùng Lâm (`pie-12`)
- **Độ ưu tiên:** **P1**
- **Phụ thuộc:** Không.
- **Hiện trạng & vấn đề cụ thể:**
  - `src/data/datasources/remote/ai/gemini_itinerary.ts`:
    - Cuộc gọi `fetch` tới Gemini API không có `AbortController` timeout (có thể treo loading vô hạn khi mạng yếu).
    - Không kiểm tra tổng `estimatedCost` của toàn bộ hoạt động Gemini trả về so với `budget`, và không chuẩn hóa `time` về `HH:MM` 24h nếu LLM trả `"09:00 AM"` hoặc `"8h30"`.
  - `src/presentation/stores/tripStore.ts:120-137`:
    - `savePlan` chưa nhận danh sách hoạt động nháp thủ công khi tạo chuyến mới (`!editId && !ai`), và khi sửa chuyến rút ngắn số ngày (ví dụ từ 3 ngày còn 2 ngày) mà không gọi AI thì các hoạt động cũ có `dayIndex > maxDays` vẫn bị giữ lại.
  - Cấu hình build thực tế:
    - `app.config.js:3` có `if (!iosClientId) return config;` khiến plugin `@react-native-google-signin/google-signin` không được nạp khi chỉ build Android.
    - Dự án chưa có `eas.json` để build Development Client (test Google Sign-In + ML Kit OCR native) và APK nộp bài.
- **File liên quan:**
  - `src/data/datasources/remote/ai/gemini_itinerary.ts`
  - `src/presentation/stores/tripStore.ts`
  - `app.config.js`
  - `eas.json` *(tạo mới)*
  - `scripts/test_trip_expenses.ts`
- **Những việc cần thực hiện:**
  - [ ] Cải tiến `generateGeminiItinerary` trong `gemini_itinerary.ts`:
    - Thêm `AbortController` timeout `20.000ms` (báo lỗi tiếng Việt rõ ràng khi hết thời gian chờ).
    - Hỗ trợ nhận danh sách nhiều điểm đến (`destinations.join(', ')`) thay vì chỉ `destinations[0]`.
    - Chuẩn hóa trường `time` về `HH:MM` (24 giờ) và đảm bảo hoạt động trong cùng một ngày được sắp xếp tăng dần theo giờ.
    - Kiểm tra tổng `sum(estimatedCost)`: nếu tổng chi phí dự kiến Gemini sinh ra lớn hơn `budget`, tự động co tỷ lệ (`scale`) các `estimatedCost` làm tròn đến `1.000 ₫` sao cho tổng không vượt `budget` đã cam kết trong prompt.
  - [ ] Mở rộng `useTripStore().savePlan(draft, editId, options)` (tương thích ngược với chữ ký cũ) để:
    - Cho phép nhận `draftActivities?: Activity[]` từ `FE-05` khi tạo chuyến mới thủ công không cần AI.
    - Khi cập nhật chuyến có khoảng ngày mới là `maxDays` ngày, tự động lọc bỏ (hoặc kẹp ngày theo xác nhận từ UI) các hoạt động có `dayIndex > maxDays` để không sinh hoạt động mồ côi ngoài khoảng ngày của chuyến.
  - [ ] Sửa `app.config.js`: luôn giữ cấu hình an toàn cho Android và chỉ truyền `iosUrlScheme` khi có `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (hoặc cấu hình đúng theo tài liệu `@react-native-google-signin/google-signin` v17 cho Expo SDK 58).
  - [ ] Tạo file `eas.json` chuẩn gồm 3 profile: `development` (`developmentClient: true`, `distribution: "internal"`, Android APK), `preview` (`android: { buildType: "apk" }` để cài trực tiếp lên máy thật demo cuối kỳ), và `production` (`app-bundle`).
- **Tiêu chí nghiệm thu:**
  - Khi Gemini trả mảng hoạt động có tổng `estimatedCost = 6.000.000 ₫` cho chuyến ngân sách `3.000.000 ₫`, kết quả sau chuẩn hóa có tổng `<= 3.000.000 ₫`, giờ đúng định dạng `HH:MM` và sắp xếp đúng thứ tự trong ngày.
  - Chạy `npx expo config --type public` không lỗi dù có hoặc không có `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`.
- **Các trường hợp cần test:**
  1. Giả lập Gemini treo quá timeout hoặc trả JSON lỗi/vượt ngân sách → xử lý đúng, không làm đơ `isLoading` của `tripStore`.
  2. Tạo chuyến mới không gọi AI kèm 2 hoạt động thủ công → chuyến lưu xuống SQLite & `sync_queue` có đủ 2 hoạt động gắn đúng `tripId`.
  3. Rút chuyến từ 3 ngày xuống 2 ngày → không còn hoạt động `dayIndex = 3` tồn đọng trong SQLite.

---

### `BE-07` · Nối nghiệp vụ xóa bài viết chính chủ, gom script `test:all`, thiết lập GitHub Actions CI & tài liệu kỹ thuật
- **Người phụ trách:** Nguyễn Tùng Lâm (`pie-12`)
- **Độ ưu tiên:** **P2**
- **Phụ thuộc:** Sau khi ổn định `BE-01`..`BE-06` (cung cấp `useSocialStore().deletePost(postId)` cho `FE-06`).
- **Hiện trạng & vấn đề cụ thể:**
  - `PostRemoteDataSource.deletePost`, `PostLocalDataSource.deletePost`, `SyncEngine` (`posts` + `DELETE`) và `firestore.rules:81` đã có sẵn nhưng chưa được nối qua `IPostRepository`, `PostRepositoryImpl`, `PostUseCases` và `socialStore`.
  - `src/presentation/stores/authStore.ts` và `src/core/authStore.ts` đang song song, một số file import từ `@/core/authStore` còn số khác import từ `@/presentation/stores/authStore` (dù cùng trỏ một instance nhưng cần chú thích rõ để không ai sửa nhầm thành 2 store độc lập).
  - `package.json` thiếu lệnh chạy gộp toàn bộ test an toàn; chưa có `.github/workflows/ci.yml` (`DEVOPS-01`); `README.md` chưa có hướng dẫn chạy trọn bộ từ bản clone mới, giới hạn Expo Go vs APK và danh sách lệnh kiểm thử thực tế.
- **File liên quan:**
  - `src/domain/repositories/post_repository.ts`
  - `src/domain/usecases/post/PostUseCases.ts`
  - `src/data/repositories/PostRepositoryImpl.ts`
  - `src/presentation/stores/socialStore.ts`
  - `package.json`
  - `.github/workflows/ci.yml` *(tạo mới)*
  - `docs/offline-sync.md`, `README.md`
  - `scripts/test_integrity.ts`
- **Những việc cần thực hiện:**
  - [ ] Bổ sung `deletePost(postId: string): Promise<void>` vào `IPostRepository`, `DeletePostUseCase` trong `PostUseCases.ts`, `PostRepositoryImpl.deletePost` và `useSocialStore().deletePost`:
    - Chỉ cho phép xóa khi `post.authorUid === currentUid`.
    - Nếu bài viết chưa từng đẩy lên server (`is_synced = 0`), xóa ngay trong `posts_cache`, xóa mục `INSERT` tương ứng trong `sync_queue` và dọn file ảnh tạm `discardCopy(postId, localImageUri)` mà không cần gửi lệnh `DELETE` thừa lên Firestore.
    - Nếu bài viết đã đồng bộ (`is_synced = 1`), xóa trong `posts_cache`, `post_likes`, ghi vào `deleted_items` và xếp lệnh `('posts', 'DELETE', { id: postId, authorUid: uid })` vào `sync_queue` rồi gọi `syncEngine.syncNow(true)` để hỗ trợ xóa cả khi đang ngoại tuyến.
  - [ ] Thêm script `"test:all"` trong `package.json` chạy tuần tự `npm run typecheck` và đủ 8 bộ test an toàn (`test_integrity`, `test_ui`, `test_favorites`, `test_explore`, `test_account`, `test_trip_expenses`, `test_offline_sync`, `test_ocr_and_budget`).
  - [ ] Tạo `.github/workflows/ci.yml` chạy trên Node 24 khi push/PR vào `main` và `dev`: `npm ci` → `npm run test:all`.
  - [ ] Cập nhật phần hướng dẫn cài đặt, biến môi trường `.env`, sự khác biệt khi chạy trên **Expo Go** so với **EAS APK / Development Build** và kịch bản demo cuối kỳ vào `README.md` & `docs/offline-sync.md`.
- **Tiêu chí nghiệm thu:**
  - Xóa bài viết đang chờ offline (`is_synced = 0`) dọn sạch cả file ảnh `pending-post_*` lẫn hàng đợi `sync_queue`.
  - Xóa bài viết đã đăng (`is_synced = 1`) khi offline → bật mạng lại → bài bị xóa khỏi Firestore và không xuất hiện lại khi kéo làm mới feed.
  - Lệnh `npm run test:all` chạy một lần thực thi trọn vẹn `typecheck` + 8 bộ test đạt `0` lỗi.
- **Các trường hợp cần test:**
  1. Tài khoản B thử gọi `deletePost` lên bài của tài khoản A → bị chặn ngay tại `PostRepositoryImpl` và `firestore.rules`.
  2. Tạo bài viết khi offline → xóa ngay khi vẫn offline → bật mạng → `sync_queue` rỗng, không có bài nào bị đẩy nhầm lên Firestore.

---

## 8. Sơ đồ phụ thuộc giữa Frontend (Tú) và Backend (Lâm)

```
 [Lâm · BACKEND]                                     [Tú · FRONTEND]
 ───────────────                                     ───────────────
 BE-01 (P0: Firestore Rules & upsertPost)            FE-02 (P0: UI Google Sign-In & Form Auth)
   │  (Độc lập — làm ngay)                             │  (Độc lập — làm ngay)
   ▼                                                   ▼
 BE-02 (P0: Auth Persistence & isAuthReady) ───────► FE-01 (P0: Auto-login Nav, Android Back, Tab Stack)
                                                       (Tú có thể code trước với fallback isAuthReady ?? true)

 BE-03 (P0: Sync đa thiết bị & Avatar Preset)
   │  (Độc lập — không đổi chữ ký UI)
   ▼
 BE-04 (P0: Xóa key OCR, cờ allowCloudOCR)  ───────► FE-04 (P1: Scanner bỏ auto-cam, Consent Dialog, Empty OCR)

 BE-05 (P1: Toán ngân sách & Thành viên nhóm) ─────► FE-03 (P1: Modal Thành viên nhóm & Tên thật Split Bill)
   │                                            └──► FE-05 (P1: TripPlanner hoạt động nháp + TripDetails Hero/Badge)
 BE-06 (P1: Gemini timeout/cap & EAS config)  ─────┘

 BE-07 (P2: deletePost, test:all, CI, Docs) ───────► FE-06 (P2: AvatarCircle, nút Xóa bài, Keyboard, Font)
```

**Nguyên tắc không chờ đợi (Non-blocking):**
- Trong Chặng 1 (P0), Tú làm ngay `FE-02` và phần xử lý `BackHandler` + `switchTab` của `FE-01` mà không bị chặn bởi Lâm; Lâm làm song song `BE-01`, `BE-02`, `BE-03`, `BE-04`.
- Mọi điểm giao tiếp giữa hai người đều đi qua **Hợp đồng Store & Kiểu dữ liệu cố định** ở Mục 9 bên dưới để tránh kẹt tiến độ và tránh sửa đè file.

---

## 9. Quy ước giao tiếp dữ liệu, Interface, API và Quyền sửa file

### 9.1. Hợp đồng dữ liệu dùng chung (Data & Store Contracts)

Lâm cài đặt các interface/action đúng chính xác chữ ký dưới đây trong các file `domain` và `stores`; Tú chỉ import và gọi từ các màn hình/component UI:

```typescript
// 1. Hợp đồng Khởi tạo Phiên (src/core/authStore.ts — Lâm cài đặt, Tú đọc ở FE-01)
export interface AuthSessionContract {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isAuthReady: boolean;          // false lúc mới mở app, true ngay sau lần kiểm tra phiên đầu tiên
  initAuthSession: () => () => void;
}

// 2. Hợp đồng OCR & Quyền riêng tư Cloud (src/domain/repositories/expense_repository.ts & expenseStore.ts)
export interface OCRScanOptions {
  allowCloudOCR?: boolean;       // true khi người dùng đã xác nhận gửi ảnh qua dịch vụ OCR trực tuyến
}
// Mã lỗi chuẩn khi cần hỏi quyền riêng tư trên UI: error.code === 'ocr/cloud-consent-required'
// Mở rộng OCRScanResult:
//   ocrSource?: 'mlkit' | 'cloud' | 'tesseract' | 'sample' | 'none';
// Action trong useExpenseStore:
//   scanReceipt: (imageUri: string, base64Data?: string, options?: OCRScanOptions) => Promise<OCRScanResult>;

// 3. Hợp đồng Quản lý Thành viên Nhóm & Lịch trình nháp (src/presentation/stores/tripStore.ts)
export interface SavePlanOptions {
  days?: number;
  preferences?: string;
  useAI?: boolean;
  draftActivities?: Activity[];  // Dùng khi tạo chuyến mới có sẵn hoạt động thủ công (FE-05)
}
// Các trường & action bổ sung trong useTripStore (Lâm cài đặt ở BE-05/BE-06, Tú gọi ở FE-03/FE-05):
//   memberLabels: Record<string, string>; // Ánh xạ uid/guestId -> tên hiển thị (vd: { [uid]: ' Tùng Lâm', guest_minh: 'Minh' })
//   addMember: (emailOrName: string) => Promise<void>;
//   removeMember: (memberId: string) => Promise<void>;
//   savePlan: (draft: Draft, editId?: string, aiOrOptions?: { days: number; preferences: string } | SavePlanOptions) => Promise<void>;

// 4. Hợp đồng Xóa bài viết chính chủ (src/presentation/stores/socialStore.ts — Lâm cài BE-07, Tú gọi FE-06)
//   deletePost: (postId: string) => Promise<void>;
```

### 9.2. Phân quyền sở hữu file tuyệt đối (Chống xung đột Merge như Đợt 2)

> **QUY TẮC BẮT BUỘC:** Mỗi file chỉ có **một người chịu trách nhiệm chính**. Người còn lại **chỉ đọc/import**, tuyệt đối không tự ý sửa hoặc chạy auto-format sang vùng file của người kia. Nếu phát hiện cần đổi chữ ký hàm, thống nhất trên PR trước để người sở hữu file cập nhật.

| Nhóm thư mục / File | Chủ sở hữu duy nhất | Quyền của người còn lại |
| :--- | :--- | :--- |
| `src/presentation/navigation/**` (`NavigationContext.tsx`, `RootNavigator.tsx`, `BottomTabBar.tsx`, `types.ts`) | **Tú (FRONTEND)** | Lâm không sửa |
| `src/presentation/components/**` (`common/*`, `social/CommentSheet.tsx`, `AvatarCircle.tsx`, modal UI mới) | **Tú (FRONTEND)** | Lâm không sửa |
| `src/presentation/screens/**` (Toàn bộ 10 màn hình + `TripOverview.tsx`, `plannerDraft.ts`, `destinations.ts`, `saveProfile.ts`) | **Tú (FRONTEND)** | Lâm không sửa |
| `src/core/theme/**` (`colors.ts`, `spacing.ts`, `typography.ts`, `index.ts`) | **Tú (FRONTEND)** | Lâm không sửa |
| `scripts/test_ui.ts`, `scripts/test_explore.ts` | **Tú (FRONTEND)** | Lâm chỉ chạy kiểm tra |
| `src/core/firebase/**` (`firebaseConfig.ts`, `firestore.rules`, `storage.rules`) & `src/core/authStore.ts` | **Lâm (BACKEND)** | Tú chỉ đọc qua `useAuthStore` |
| `src/domain/**` (`entities/*`, `repositories/*`, `usecases/*`) | **Lâm (BACKEND)** | Tú chỉ import types/functions |
| `src/data/**` (`datasources/local/*`, `datasources/remote/*`, `datasources/sync/*`, `repositories/*`) | **Lâm (BACKEND)** | Tú không import trực tiếp tầng Data trong code mới |
| **`src/presentation/stores/**`** (`authStore.ts`, `tripStore.ts`, `expenseStore.ts`, `socialStore.ts`, `placeStore.ts`) | **Lâm (BACKEND)** | **Tú chỉ gọi hooks, KHÔNG sửa file store** |
| `package.json`, `package-lock.json`, `app.config.js`, `eas.json`, `.env.example`, `.github/workflows/ci.yml` | **Lâm (BACKEND)** | Tú chạy `npm ci` sau khi PR nền của Lâm merge |
| `scripts/test_integrity.ts`, `test_offline_sync.ts`, `test_ocr_and_budget.ts`, `test_trip_expenses.ts`, `test_account.ts`, `test_favorites.ts`, `test_social_e2e.mjs` | **Lâm (BACKEND)** | Tú chạy `npm run test:all` để tự kiểm chứng |
| `App.tsx`, `index.ts`, `app.json`, `tsconfig.json`, `metro.config.js` | **Đóng băng (Freeze)** | Không ai sửa nếu không thật sự bắt buộc |

---

## 10. Thứ tự triển khai, quy trình tạo nhánh, mở PR và tích hợp

### Bước 0 — Đồng bộ mốc xuất phát chung (`34d7f29`)
Hiện tại `origin/dev` (`b4721b1`) đang tụt sau `origin/main` (`34d7f29`) 2 commit và workspace local có thể đang ở nhánh cũ. Trước khi bắt đầu code Đợt 3:
1. Bảo toàn mọi thay đổi/file báo cáo local chưa commit (`git status`).
2. Đồng bộ `origin/dev` tiến thẳng (`fast-forward`) lên bằng đúng `origin/main` (`34d7f29`) để cả hai người tách nhánh từ cùng một commit gốc `34d7f29`:
   ```powershell
   git fetch --all --prune
   # Tạo nhánh làm việc từ đúng origin/main (34d7f29) trên thư mục sạch hoặc git worktree
   ```

### Đợt tích hợp 1 — Nhóm P0 (Bảo mật, Phiên đăng nhập, Đồng bộ & Bảo vệ Key)
1. **Lâm** tách nhánh `feat/t3-be-p0-security-sync` từ `34d7f29`:
   - Thực hiện `BE-01`, `BE-02`, `BE-03`, `BE-04`.
   - Kiểm tra `git diff --name-only` chỉ nằm trong phạm vi file Backend.
   - Chạy toàn bộ test PASS → mở PR vào `dev`, Tú review và merge trước (vì có thêm `@react-native-async-storage/async-storage` và hợp đồng `isAuthReady`, `OCRScanOptions`).
2. **Tú** tách nhánh `feat/t3-fe-p0-nav-auth` từ `34d7f29`:
   - Thực hiện `FE-01` và `FE-02`.
   - Rebase/merge `origin/dev` sau khi PR P0 của Lâm vừa ghép → kiểm chứng luồng khôi phục phiên + nút Back Android → mở PR vào `dev`, Lâm review và merge.

### Đợt tích hợp 2 — Nhóm P1 (Thành viên nhóm & Chia tiền, Ngân sách, OCR UX, AI Planner & EAS)
3. **Lâm** tách nhánh `feat/t3-be-p1-group-ai-eas` từ `origin/dev` mới nhất:
   - Thực hiện `BE-05` và `BE-06` (xuất đầy đủ `memberLabels`, `addMember`, `removeMember`, `SavePlanOptions` và `eas.json`).
   - Mở PR vào `dev` → Tú review và merge.
4. **Tú** tách nhánh `feat/t3-fe-p1-trip-ocr-ux` từ `origin/dev`:
   - Thực hiện `FE-03`, `FE-04`, `FE-05`.
   - Mở PR vào `dev` → Lâm review và merge.

### Đợt tích hợp 3 — Nhóm P2 & Phát hành bản nộp bài (`dev` → `main`)
5. **Lâm** thực hiện `BE-07` trên nhánh `feat/t3-be-p2-post-ci-docs` → merge vào `dev`.
6. **Tú** thực hiện `FE-06` trên nhánh `feat/t3-fe-p2-polish-ui` → merge vào `dev`.
7. Cả hai cùng chạy checklist nghiệm thu Mục 11 trên `dev`, deploy `firestore.rules` mới (sau khi đã review kỹ), build APK thử nghiệm và mở PR phát hành cuối cùng từ `dev` → `main`.

> **Kiểm tra bắt buộc trước mỗi lần mở PR:**
> ```powershell
> git status -sb
> npm run typecheck
> npx tsx scripts/test_integrity.ts
> npx tsx scripts/test_ui.ts
> npx tsx scripts/test_favorites.ts
> npx tsx scripts/test_explore.ts
> npx tsx scripts/test_account.ts
> npx tsx scripts/test_trip_expenses.ts
> npx tsx scripts/test_offline_sync.ts
> npx tsx scripts/test_ocr_and_budget.ts
> ```

---

## 11. Checklist nghiệm thu cuối cùng trước khi Demo & Nộp bài

### A. Bảo mật & Cấu hình môi trường
- [ ] Không có file `.env`, khóa ký (`.jks`, `.keystore`) hay file `.docx` tạm bị đưa vào Git (`git status` sạch).
- [ ] Quét toàn bộ repo không còn API key nào bị hardcode trong `src/`, `scripts/`, `docs/`, `report/`.
- [ ] File `.env` máy demo đã điền đủ: 7 biến `EXPO_PUBLIC_FIREBASE_*`, `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME`, `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET` (và `AVATAR_UPLOAD_PRESET` nếu tách thư mục), `EXPO_PUBLIC_GEMINI_API_KEY`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (khi demo APK/Web) và `EXPO_PUBLIC_OCR_SPACE_API_KEY` (nếu dùng Cloud OCR dự phòng).
- [ ] Bản `src/core/firebase/firestore.rules` đã vá lỗ hổng `expenses` và `trips` (`BE-01`) đã được publish lên project `travelsofaka`.

### B. Kiểm thử tự động & Đóng gói
- [ ] `npm run typecheck` đạt `0` lỗi.
- [ ] Toàn bộ 8 bộ kiểm thử tự động (`npm run test:all`) đạt 100% PASS, bao gồm cả các test mới cho ngân sách biên, đồng bộ đa thiết bị, khôi phục phiên offline và quản lý thành viên.
- [ ] Đã build thành công ít nhất 1 bản **Android APK** (qua `eas build -p android --profile preview` hoặc `npx expo run:android`) cài chạy thực tế trên máy Android / giả lập `Sofaka` để demo trọn vẹn Google Sign-In và ML Kit On-device OCR (không phụ thuộc hoàn toàn vào Expo Go).

### C. Kịch bản chạy nối tiếp 7 bước cho buổi Demo Bảo vệ Cuối kỳ
- [ ] **Bước 1 — Tài khoản & Khôi phục phiên:** Đăng nhập bằng Tài khoản A (và trình diễn Google Sign-In trên APK/Web); đóng hẳn app rồi mở lại vẫn giữ nguyên phiên đăng nhập; đổi ảnh đại diện & giới thiệu ở tab `Hồ sơ` thành công.
- [ ] **Bước 2 — Khám phá & Yêu thích:** Tại tab `Khám phá`, gõ `"da nang"` hoặc `"hoi an"` (không dấu), lọc theo danh mục/giá, thả tim lưu địa điểm và viết đánh giá 5 sao → kiểm tra tab `Hồ sơ → Đã lưu` cập nhật tức thì.
- [ ] **Bước 3 — Lập lịch trình Gemini AI & Thành viên nhóm:** Từ trang chi tiết địa điểm bấm `"Tạo chuyến mới →"`, gọi **Gemini AI** sinh lịch trình 3 ngày trong ngân sách `3.000.000 ₫` (tổng dự kiến không vượt ngân sách), sửa/thêm 1 hoạt động thủ công, mở chuyến đi và thêm Tài khoản B + 1 bạn đồng hành vào nhóm (`3 thành viên`).
- [ ] **Bước 4 — Quét hóa đơn OCR & Chia tiền nhóm:** Bấm `"Quét hóa đơn"`, chọn/chụp hóa đơn tiếng Việt thực tế → trích xuất đúng tên quán, ngày, tổng tiền → chia tiền cho 3 thành viên → kiểm tra thanh tiến độ ngân sách, tỷ lệ `%` và bảng `"Phần chi của từng người"` hiển thị đúng tên thật.
- [ ] **Bước 5 — Hoạt động Ngoại tuyến (Offline-First):** Bật **Chế độ máy bay** → tạo 1 khoản chi mới + viết 1 bài đăng du lịch có ảnh → đóng hẳn app và mở lại khi vẫn mất mạng → xác nhận vẫn vào thẳng app, thấy khoản chi mới và bài viết gắn nhãn `"Chờ đồng bộ"`, banner báo số mục đang chờ.
- [ ] **Bước 6 — Tự động Đồng bộ & Tương tác đa tài khoản:** Tắt Chế độ máy bay → `SyncEngine` tự tải ảnh lên Cloudinary và đẩy bài viết + khoản chi lên Firestore, nhãn `"Chờ đồng bộ"` biến mất. Đăng nhập **Tài khoản B**: thấy bài viết của A trên `Trang chủ` (thả tim & bình luận thành công), thấy chuyến đi chung ở tab `Chuyến đi` cùng khoản chi vừa đồng bộ, và xác nhận B không thấy bất kỳ dữ liệu nháp/yêu thích cá nhân nào của A.
- [ ] **Bước 7 — Điều hướng & Ổn định giao diện:** Bấm nút Back hệ thống Android ở mọi màn hình con đều quay lại mượt mà, bàn phím không che nút nhập liệu, không xuất hiện hộp thoại lỗi đỏ (RedBox) hay cảnh báo vàng trên thiết bị demo.
