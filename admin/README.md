# Sofaka Admin

Web quản trị tiếng Việt chạy riêng với Expo. Yêu cầu Node 24 và npm. Chạy các lệnh sau từ thư mục gốc của dự án.

## Xem thử ở máy cá nhân

```powershell
npm ci --prefix admin
npm run demo --prefix admin
```

Mở [http://127.0.0.1:4173](http://127.0.0.1:4173). Chế độ mẫu chạy trên loopback, bỏ qua đăng nhập, không khởi tạo Firebase Admin và chỉ lưu thay đổi trong RAM của tiến trình. Không công khai cổng demo. Ảnh lấy từ URL của danh mục. Ctrl+C để dừng trước khi dùng cùng cổng cho dữ liệu thật.

## Dùng Firebase của app

1. Đặt cấu hình ứng dụng trong `.env` ở thư mục gốc. Web chỉ nhận `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` và `EXPO_PUBLIC_FIREBASE_PROJECT_ID`. Kiểm tra ID dự án trùng với môi trường cần quản lý.
2. Dùng tài khoản Email/Password của Firebase Authentication. Sao chép `admin/.env.example` thành `admin/.env`. Đặt `ADMIN_UIDS` bằng UID trong Authentication, ngăn cách bằng dấu phẩy nếu có nhiều người. Mọi UID trong danh sách có toàn quyền quản trị và không thể bị khóa qua web. Khởi động lại máy chủ sau khi sửa danh sách.
3. Cấp cho máy chủ Application Default Credentials có quyền đọc và cập nhật người dùng Firebase Auth, đọc và ghi Firestore của đúng dự án. Khi dùng tệp tài khoản dịch vụ, đặt `GOOGLE_APPLICATION_CREDENTIALS` bằng đường dẫn tuyệt đối tới tệp JSON nằm ngoài kho mã nguồn. Không đặt bí mật vào biến `EXPO_PUBLIC_*` hoặc `VITE_*`.
4. Xem lại thay đổi ở `src/core/firebase/firestore.rules`. Triển khai rules trước khi bật quản trị thật để ứng dụng đọc danh mục và chặn ghi lại bài đã ẩn. Cập nhật bản Expo để nhận thay đổi danh mục. Lệnh triển khai thay thế rules của dự án đích. Chỉ chạy sau khi đối chiếu với rules đang dùng.

```powershell
npx firebase-tools deploy --only firestore:rules --project <project-id>
npm run build --prefix admin
npm start --prefix admin
```

Máy chủ phục vụ cả API và giao diện trên 127.0.0.1. Nếu triển khai từ xa, dùng reverse proxy HTTPS cùng origin và giới hạn truy cập mạng. Không phát hành thư mục `dist` riêng. Máy chủ kiểm tra ID token, trạng thái thu hồi phiên và UID cho mỗi yêu cầu dữ liệu. Khi thiếu UID hoặc cấu hình app, máy chủ dừng và không tự chuyển sang dữ liệu mẫu.

## Ảnh bìa điểm đến

Trong **Điểm đến**, chọn thêm hoặc chỉnh sửa, kéo thả một ảnh vào mục **Ảnh bìa** hoặc chọn tệp từ thiết bị. Có thể giữ URL HTTPS có sẵn. Bấm **Lưu điểm đến** để tải tệp lên Cloudinary và ghi URL trả về vào Firestore. Khi dùng URL, hệ thống lưu nguyên đường dẫn. Bản mẫu chỉ giữ tối đa 30 ảnh trong RAM.

Máy chủ dùng `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME` và preset tải ảnh không cần chữ ký `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET` từ `.env` gốc. Có thể đặt `CLOUDINARY_DESTINATION_UPLOAD_PRESET` riêng trong `admin/.env`. Cho phép JPEG trong preset. Ảnh sẽ có URL công khai.

Giới hạn mỗi tệp là 10 MB, 50 megapixel, định dạng JPG, PNG hoặc WebP tĩnh. Máy chủ tự xoay, bỏ siêu dữ liệu, đổi thành JPEG nền trắng với cạnh dài tối đa 1920 px. Nếu lưu Firestore lỗi sau khi tải ảnh, giữ cửa sổ mở và bấm lưu lại để dùng lại URL. Thay ảnh không tự xóa tệp cũ trên Cloudinary.

## Vận hành

- Tổng quan so sánh số bản ghi được tạo trong 7, 14 hoặc 30 ngày lịch (gồm hôm nay) với kỳ liền trước theo múi giờ trình duyệt. Bản ghi đã ẩn vẫn được tính. Xếp hạng đếm số chuyến mới theo điểm đến. CSV tổng quan gồm số liệu từng ngày. CSV tại danh sách gồm toàn bộ kết quả đang lọc, kể cả các trang khác. Bảo quản tệp có dữ liệu cá nhân.
- Tài khoản lấy từ Firebase Authentication. Khóa sẽ vô hiệu hóa tài khoản và thu hồi refresh token. Phiên ứng dụng đã có ID token có thể còn hoạt động cho đến khi token hết hạn. Không xóa hồ sơ hay nội dung.
- Danh mục Khám phá ghép bản ghi `destinations` theo ID với dữ liệu đi kèm ứng dụng. Có thể thêm, sửa, ẩn hoặc hiển thị lại. App đang kết nối sẽ nhận cập nhật. Khi khởi động ngoại tuyến có thể thấy danh sách mặc định. Các nội dung đã lưu trên thiết bị có thể vẫn tồn tại.
- Ẩn bài viết chuyển tài liệu vào `hiddenPosts`. Bình luận ẩn nằm ở `posts/{postId}/hiddenComments`. Có thể khôi phục. Ảnh gốc và liên kết từ nhà cung cấp lưu trữ không bị thu hồi. Khi bài đang ẩn, cần khôi phục bài trước khi xử lý bình luận.
- Chuyến đi và chi phí chỉ hỗ trợ tra cứu và xuất CSV. Chỉ thấy dữ liệu đã đồng bộ lên Firebase. Ảnh hóa đơn, ghi chú cá nhân lưu cục bộ và thông tin xác thực không được đưa vào báo cáo.
- Mỗi lần làm mới và sau khi lưu, máy chủ đọc tối đa 5.000 bản ghi mỗi nhóm dữ liệu (thêm một bản ghi để phát hiện giới hạn Firestore). Giới hạn áp dụng riêng cho nội dung hiện và ẩn. Khi có cảnh báo, thống kê và tìm kiếm chỉ bao gồm phần đã tải. Chi phí đọc tăng theo kích thước dữ liệu. Nhật ký `adminAudit` hiển thị 500 thao tác gần nhất. Mục có tiền tố “Yêu cầu” là thao tác tài khoản chưa xác nhận hoàn tất, cần đối chiếu với Authentication.

## Kiểm thử

```powershell
npm test --prefix admin
npm run build --prefix admin
npm ci
npm run test:all
npx firebase-tools@14 emulators:exec --project demo-sofaka --only "auth,firestore" "npm run test:emulator --prefix admin"
```

Kiểm thử tích hợp cần Java 21 cho CLI 14 và hai cổng 18080, 19099 trống. Chỉ dùng dự án mô phỏng `demo-sofaka` trên máy cục bộ.
