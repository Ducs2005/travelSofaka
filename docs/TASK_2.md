# TravelSofaka · Phân công đợt 2

Mục tiêu của đợt này là lưu chi phí đúng chuyến, phục hồi được thao tác đồng bộ lỗi và hoàn thiện hai luồng người dùng thường gặp. Giữ vai trò của nhóm theo [phân công ban đầu](tasks.md). Cả 4 người có thể bắt đầu từ cùng một commit.

| Ưu tiên | Phụ trách | Kết quả cần demo | Nhánh đề xuất | Review |
|---|---|---|---|---|
| P0 | Lê Hữu Anh Tú | Đổi chuyến mà chi phí và ngân sách vẫn đúng | `codex/t2-trip-expenses` | Đức |
| P0 | Nguyễn Tùng Lâm | Khôi phục bài đăng sau 5 lần đồng bộ lỗi | `codex/t2-sync-recovery` | Việt |
| P1 | Phạm Ngọc Đức | Tìm điểm đến và lập lịch đúng nơi đã chọn | `codex/t2-explore` | Việt |
| P1 | Trần Quang Việt | Khôi phục mật khẩu và sửa hồ sơ an toàn | `codex/t2-account` | Đức |

P0 cần hoàn tất trước khi demo tích hợp. P1 có thể phát triển song song. Mỗi người mở một PR riêng và cập nhật tiến độ trên PR để tránh cùng sửa tài liệu này.

## 1. Tú · Gắn hóa đơn với chuyến đang mở

`OCRExpenseReviewScreen.tsx` đang ghi cố định `trip_danang_hoian_01` và dùng ngày mẫu khi thiếu ngày. `expenseStore.ts` khởi tạo bằng chi phí mẫu.

- [ ] Đọc `activeTrip.id`, `title` và `budgetTotal` từ `useTripStore`. Tải chi phí theo ID khi mở hoặc đổi chuyến. Bỏ dữ liệu mẫu khỏi luồng chính. Bỏ qua kết quả tải muộn của chuyến cũ.
- [ ] Khi quét, giữ ID của chuyến đã chọn đến bước xác nhận. Nếu thiếu chuyến hoặc chuyến thay đổi, chặn lưu và yêu cầu chọn lại. Nếu thiếu ngày, cho người dùng xác nhận ngày thực tế.
- [ ] Cập nhật tổng đã chi và còn lại sau khi lưu. Kiểm tra số tiền dương, không chia cho 0 và không tạo hai khoản khi nhấn lưu liên tiếp.
- [ ] **Nghiệm thu** với hai chuyến trống A và B. A có ngân sách 1.000.000đ, lưu 185.000đ thì còn 815.000đ. B vẫn chi 0đ. Mở lại A sau khi khởi động lại app vẫn thấy đúng một khoản. Dùng dữ liệu kiểm thử nếu UI chưa có bộ chọn chuyến.

## 2. Lâm · Cho phép thử lại khi đồng bộ thất bại

`drainSyncQueue.ts` đang xóa thao tác khỏi hàng đợi ở lần lỗi thứ 5. Màn Home đã có số mục chờ và nút đồng bộ, có thể tận dụng cả hai.

- [ ] Giữ nguyên bản ghi và dữ liệu cần gửi khi đạt 5 lần lỗi. Dùng `retry_count` hiện có để tách mục tạm dừng khỏi truy vấn tự động trước khi áp dụng giới hạn số dòng.
- [ ] Hiển thị số mục cần xử lý riêng với số mục chờ. Cho phép thử lại thủ công khi online. Khóa nút khi đang xử lý và giữ nguyên ID khi gửi lại.
- [ ] Cập nhật test cũ đang kỳ vọng xóa mục lỗi. Bổ sung trường hợp một mục lỗi không chặn mục sau, khởi động lại vẫn còn mục tạm dừng và chỉ xóa khi gửi thành công.
- [ ] **Nghiệm thu** bằng cách giả lập 5 lần lỗi, sau đó kích hoạt đồng bộ tự động lần 6. Mục lỗi không bị gửi tiếp. Khôi phục mạng và bấm thử lại hai lần nhanh, chỉ có một bài trên feed và hàng đợi về 0.

## 3. Đức · Hoàn thiện Explore → Details → Planner

`ExploreScreen.tsx` khai báo điểm đến ngay trong component. Ô tìm kiếm chưa có xử lý nhập liệu. Màn chi tiết đã truyền `destinationTitle` sang Planner.

- [ ] Tách danh sách thành file dữ liệu trong thư mục `explore/`. Mỗi địa điểm có ID ổn định và nhóm phù hợp với bộ lọc hiện tại.
- [ ] Kết hợp tìm tên hoặc vùng với bộ lọc. Bỏ khoảng trắng thừa, không phân biệt hoa thường hoặc dấu tiếng Việt, kể cả Đ/đ. Thêm trạng thái rỗng và nút xóa bộ lọc.
- [ ] Kiểm tra thông tin ở màn chi tiết và điểm đến điền sẵn trong Planner. Không tự ghi đè chuyến đang mở khi chỉ xem địa điểm. Giữ dữ liệu nhập khi Gemini lỗi.
- [ ] **Nghiệm thu** với `Đà Nẵng`, `da nang` và từ khóa không khớp. Sau khi xóa lọc, chọn Hội An và kiểm tra Planner nhận đúng tên. Giả lập lỗi Gemini rồi thử lại mà không nhập lại form.

## 4. Việt · Khôi phục mật khẩu và chỉnh sửa hồ sơ

Màn đăng nhập chưa có luồng quên mật khẩu. Form hồ sơ giữ bản nháp trong state riêng nên cần kiểm tra hành vi khi hủy, mở lại và đổi tài khoản.

- [ ] Thêm “Quên mật khẩu” ngay trên màn đăng nhập. Kiểm tra email, gọi Firebase Auth qua lớp nghiệp vụ và repository, khóa gửi lặp khi đang chờ. Dùng thông báo chung cho email hợp lệ để tránh tiết lộ tài khoản đã đăng ký.
- [ ] Hiển thị lỗi kết nối và cho thử lại. Khi mở form hồ sơ, lấy dữ liệu mới nhất của tài khoản hiện tại. Hủy thì bỏ bản nháp, lưu lỗi thì giữ nội dung để sửa.
- [ ] **Nghiệm thu** với email sai định dạng, mất mạng và tài khoản thử nghiệm nhận được thư. Sửa tên rồi hủy, mở lại thấy tên cũ. Lưu tên mới, đăng xuất và đăng nhập tài khoản khác, không thấy bản nháp trước đó.

## 5. Quyền sửa file

Các đường dẫn trong bảng tính từ `src/`. Dấu `/` cuối đường dẫn bao gồm cả thư mục con. Cột test tính từ thư mục gốc dự án. Chỉ sửa các đường dẫn của mình, có thể đọc và import từ module khác.

| Người | Giao diện và store | Nghiệp vụ và dữ liệu | Test |
|---|---|---|---|
| Tú | `presentation/screens/TripDetailsExpenseScreen.tsx`, `presentation/screens/ReceiptScannerScreen.tsx`, `presentation/screens/OCRExpenseReviewScreen.tsx`, `presentation/stores/expenseStore.ts` | `domain/usecases/expense/`, `domain/repositories/expense_repository.ts`, `data/repositories/ExpenseRepositoryImpl.ts`, `data/datasources/local/sqlite/ExpenseLocalDataSource.ts`, `data/datasources/remote/firestore/ExpenseRemoteDataSource.ts` | `scripts/test_ocr_and_budget.ts` |
| Lâm | `presentation/screens/feed/HomeScreen.tsx`, `presentation/stores/socialStore.ts` | `data/datasources/sync/`, `data/datasources/local/sqlite/SyncQueueLocalDataSource.ts`, `domain/repositories/sync_repository.ts` | `scripts/test_offline_sync.ts` |
| Đức | `presentation/screens/explore/`, `presentation/screens/planner/TripPlannerScreen.tsx` | Đặt hàm lọc thuần trong `presentation/screens/explore/` | `scripts/test_explore.ts` (mới) |
| Việt | `presentation/screens/auth/`, `presentation/screens/profile/`, `presentation/stores/authStore.ts` | `domain/usecases/auth/`, `domain/repositories/auth_repository.ts`, `data/repositories/AuthRepositoryImpl.ts`, `data/datasources/remote/firestore/AuthRemoteDataSource.ts` | `scripts/test_account.ts` (mới) |

**Giao diện dùng chung giữ nguyên**

- Tú chỉ đọc `tripStore.ts`. Đức giữ nguyên `destinationTitle` và cấu trúc `TripPlan`. Tú dùng ba màn trực tiếp dưới `screens/`, Đức dùng Planner trong `screens/planner/` theo [cấu hình màn hình](../src/presentation/screens/index.ts).
- Lâm giữ nguyên định dạng dữ liệu hàng đợi, cách thêm mục và các trường kết quả hiện có. Việt chỉ đọc dữ liệu bài đăng qua API hiện có của `socialStore`.
- Không sửa chung `App.tsx`, navigation, component dùng chung, các file `index.ts`, entities, schema SQLite, cấu hình Firebase, `package*.json` hoặc `.env` trong 4 PR. Không format toàn repo.
- Nếu buộc phải đổi phần chung, ghi rõ file, kiểu dữ liệu và bên sử dụng trên PR. Đức điều phối, Việt làm một PR nền riêng, người phụ trách module review. Ghép PR nền trước rồi cập nhật các nhánh bị ảnh hưởng.

## 6. Cách ghép code và kiểm tra

1. **Mốc chung.** Nhánh tích hợp `codex/t2-integration` đã được tạo từ `79e1007` trên `origin/feature/social-offline-sync`. Cả nhóm tách nhánh từ `origin/codex/t2-integration` để có cùng code và tài liệu. Tại thời điểm lập kế hoạch, `origin/dev` còn thiếu 11 commit so với mốc này.
2. **Tách nhánh.** Sau khi có nhánh tích hợp, từng người chạy `git fetch origin` rồi `git switch -c <nhánh-cá-nhân> origin/codex/t2-integration` trên thư mục làm việc sạch. Dùng tên nhánh trong bảng đầu.
3. **Kiểm tra PR.** Chỉ stage file được phân công. Chạy `git diff --cached --name-only` trước commit. Trước review chạy `git fetch origin` và `git diff --name-only origin/codex/t2-integration...HEAD`. Đính kèm kết quả test và ảnh hoặc video nghiệm thu.
4. **Ghép từng PR** vào `codex/t2-integration`. Ưu tiên Tú và Lâm trước, sau đó Đức và Việt. Cập nhật nhánh theo nhánh tích hợp trước khi ghép. Nếu có xung đột ngoài phạm vi, phối hợp với chủ file trước khi giải quyết.
5. **Kiểm tra cuối.** Đức chạy lại bộ test bên dưới và demo đăng nhập → tìm điểm đến → lưu lịch → quét hóa đơn khi offline → đăng bài → bật mạng → kiểm tra đúng chuyến và không trùng bài. Sau khi đạt, mở PR tổng vào `dev` và ghi rõ các commit nền đi kèm.

Chạy trên mỗi PR và sau khi ghép

```sh
npm run typecheck
npm test
npm run test:offline
```

Đức và Việt chạy thêm test của mình khi tạo file mới. Chạy cả hai trên nhánh tích hợp sau khi ghép.

```sh
npx tsx scripts/test_explore.ts
npx tsx scripts/test_account.ts
```
