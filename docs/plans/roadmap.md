# Kế hoạch phát triển Hai Con Mèo

Hai tài khoản được cấp sẵn cùng quản lý kỷ niệm. Mỗi kỷ niệm bắt đầu ở trạng thái bản nháp và xuất hiện với khách sau khi được công khai. Google là phương thức đăng nhập bổ sung do từng người chủ động liên kết.

Bộ đếm thời gian, Gallery và Timeline là ba trọng tâm của giai đoạn tiếp theo. Hai Admin có thể chỉnh cả ba. Tư liệu Private Couple Gallery là tham chiếu về cách trình bày ảnh và cảm giác của trang chủ.

Website lấy cảm hứng từ Liquid Glass của Apple. Vật liệu kính dùng trên các điểm điều hướng và điều khiển. Ảnh kỷ niệm và nội dung chữ có bề mặt ổn định để dễ đọc. Theme sự kiện thay đổi bảng màu qua token dùng chung. Mỗi preset hỗ trợ Light và Dark, với lựa chọn chế độ lưu theo thiết bị.

## Tiến độ

| Hạng mục                            | Trạng thái  | Kết quả cần đạt                                                                                                             |
| ----------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| Base, cấu hình dịch vụ local        | Done        | Repo có Next.js, theme và bản dịch nền. Neon pooled/direct, Cloudinary và Gmail SMTP đã được kiểm tra từ máy local.         |
| 1A. Nền Liquid Glass và nhiều theme | Done        | Đã thêm token kính và hai preset Mặc định, Giáng sinh với Light/Dark. Chưa xem thử trên trình duyệt.                        |
| 1B. Xác thực, hồ sơ và quyền Admin  | In Progress | Đã cập nhật mã, áp dụng cả hai migration và cấp hai Admin trên Neon `development`. Cần kiểm tra các luồng trong ứng dụng. |
| 2. Một kỷ niệm hoàn chỉnh           | Pending     | Hai người tạo bản nháp có ảnh, xem trước và công khai. Khách thấy bài sau khi công khai.                                    |
| 3. Các trang xem và quản lý         | Pending     | Trang chủ, dòng thời gian theo năm, album ảnh và danh sách quản lý.                                                         |
| 4. Cài đặt giao diện                | Pending     | Chọn và xem trước preset, chỉnh màu nhấn, áp dụng thủ công và theo lịch.                                                    |
| 5. Triển khai Vercel                | Pending     | Môi trường production, callback Google, migration và kiểm tra các luồng chính.                                              |

## Giai đoạn 1

### Giao diện

- Áp dụng token Liquid Glass trên thanh điều khiển giao diện và các menu tương tác. Dùng nền đặc để giữ độ rõ khi giảm độ trong suốt, bật tương phản cao hoặc trình duyệt thiếu hỗ trợ blur.
- Dùng một thuộc tính ở cấp tài liệu cho preset sự kiện và giữ chế độ Light/Dark theo thiết bị. Bắt đầu với Mặc định và Giáng sinh làm preset mẫu.
- Giữ ảnh thật và nội dung kỷ niệm làm trọng tâm khi triển khai trang công khai. Trang quản lý sử dụng component shadcn/ui hiện có.

### Xác thực

Phần bên dưới mô tả phạm vi và schema xác thực ban đầu. Xem [kế hoạch cập nhật đã duyệt](admin-profile-and-login.md) về hai Admin, username, Gmail liên kết và hồ sơ. Lịch sử migration nền được giữ để theo dõi trạng thái môi trường development.

| Route              | Luồng                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| `/login`           | Đăng nhập bằng tài khoản đã cấp, hoặc Google đã liên kết.                                        |
| `/first-login`     | Đổi mật khẩu bắt buộc trước khi quản lý. Cho phép liên kết Google ngay sau bước này hoặc bỏ qua. |
| `/forgot-password` | OTP về email gốc, đặt mật khẩu mới và thu hồi các phiên cũ.                                      |
| `/manage/security` | Đổi mật khẩu và quản lý liên kết Google.                                                         |

- Dùng Better Auth, Prisma và Gmail SMTP đã thiết lập. Giới hạn cấp tài khoản ở công cụ vận hành riêng và sử dụng mật khẩu tạm cho lần đăng nhập đầu.
- Server chỉ cho phép hai tài khoản được cấp sử dụng thao tác quản lý. Trạng thái bắt buộc đổi mật khẩu được kiểm tra phía server.
- Mã cho liên kết và gỡ Google được gửi về email gốc. Google có thể dùng địa chỉ khác. Một danh tính Google chỉ được gắn với một tài khoản Hai Con Mèo.
- OTP hết hạn, dùng một lần, có giới hạn số lần gửi và nhập. Phản hồi quên mật khẩu giữ cùng dạng với mọi địa chỉ nhập vào.
- Chuẩn bị migration Prisma và áp dụng vào Neon development theo phạm vi của giai đoạn. Môi trường production có bộ thông số và quy trình triển khai riêng.

### Dữ liệu xác thực

Migration đầu tiên tạo các bảng sau trên PostgreSQL. `text` và `timestamp` đều bắt buộc trừ trường có dấu `?`. Các mốc tạo có mặc định thời gian hiện tại. Prisma cập nhật `updatedAt` khi ghi.

| Bảng                       | Cột và ràng buộc                                                                                                                                                                                                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `User`                     | `id` text PK, `name` text, `email` text unique, `emailVerified` boolean mặc định `false`, `image` text?, `ownerSlot` enum unique gồm `FIRST` và `SECOND`, `mustChangePassword` boolean mặc định `true`, `createdAt`, `updatedAt` timestamp.                                                                                          |
| `Session`                  | `id` text PK, `token` text unique, `userId` text FK `User.id`, `ipAddress` text?, `userAgent` text?, `expiresAt`, `createdAt`, `updatedAt` timestamp. Index `userId`.                                                                                                                                                                |
| `Account`                  | `id` text PK, `providerId`, `accountId`, `userId` text, `userId` FK `User.id`. Các cột `accessToken`, `refreshToken`, `idToken`, `scope`, `password` là text?, `accessTokenExpiresAt` và `refreshTokenExpiresAt` là timestamp?, `createdAt`, `updatedAt` timestamp. Unique theo `(providerId, accountId)` và `(userId, providerId)`. |
| `Verification`             | `id` text PK, `identifier`, `value` text, `expiresAt`, `createdAt`, `updatedAt` timestamp. Index `identifier`. Dành cho trạng thái OAuth và xác minh mặc định của Better Auth.                                                                                                                                                       |
| `RateLimit`                | `id` text PK, `key` text unique, `count` integer, `lastRequest` bigint theo mili giây. Dùng chung giữa các instance Vercel.                                                                                                                                                                                                          |
| `AccountSecurityChallenge` | `id` text PK, `sessionId` text FK `Session.id`, `purpose` enum `LINK_GOOGLE` hoặc `UNLINK_GOOGLE`, `digest` text, `attempts` integer mặc định `0`, `expiresAt`, `createdAt` timestamp. Unique theo `(sessionId, purpose)` và index `expiresAt`.                                                                                      |
| `AuthAudit`                | `id` text PK, `actorUserId` text? FK `User.id`, `action` enum, `createdAt` timestamp. Index `(actorUserId, createdAt)`.                                                                                                                                                                                                              |

Phiên và danh tính đăng nhập thuộc tài khoản. Mã xác minh nhạy cảm thuộc đúng phiên yêu cầu và bị dọn khi phiên bị thu hồi. Audit giữ sự kiện đã ghi và có thể bỏ liên kết actor nếu tài khoản được xoá bởi thao tác vận hành. Mật khẩu được băm một chiều. OTP và khóa OAuth không xuất hiện trong audit. Khi báo cáo lỗi, log chỉ ghi loại thao tác và mã lỗi đã lọc.

Migration dùng các thao tác tạo mới. Schema `public` trên Neon `development` chưa có bảng nào trước khi áp dụng. Prisma đã ghi nhận `20261208000000_auth_foundation` hoàn tất, với 0 tài khoản tại thời điểm kiểm tra. Nếu cần quay lại phiên bản ứng dụng trước sau khi đã ghi dữ liệu, giữ các bảng và dữ liệu trên Neon. Xác nhận branch đích trước khi áp dụng migration ở môi trường khác. Khôi phục cơ sở dữ liệu từ snapshot chỉ dùng khi cần xử lý sự cố dữ liệu.

## Giai đoạn 2 và 3

Đề xuất bắt đầu với bộ đếm có mốc do Admin thiết lập và một luồng tạo kỷ niệm hoàn chỉnh. Sau đó triển khai Gallery và Timeline dùng chung dữ liệu kỷ niệm. Quyền hiển thị bộ đếm đối với khách cần được chốt trước khi triển khai.

| Route                                                | Luồng                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------- |
| `/`                                                  | Kỷ niệm công khai gần đây và đường dẫn đến dòng thời gian.          |
| `/memories`                                          | Xem kỷ niệm công khai theo ngày và lọc theo năm.                    |
| `/memories/[slug]`                                   | Chi tiết và album của kỷ niệm đã công khai.                         |
| `/manage/memories`                                   | Xem bản nháp và bài công khai, tìm, chỉnh sửa, công khai và ẩn bài. |
| `/manage/memories/new`, `/manage/memories/[id]/edit` | Nhập nội dung, tải ảnh, chọn ảnh bìa, sắp thứ tự và xem trước.      |

Server xác thực quyền khi cấp chữ ký tải ảnh. Quyền truy cập ảnh nháp được bảo vệ ở lớp phân phối Cloudinary. Form có xác nhận lưu, cảnh báo rời khi có thay đổi và xác nhận thao tác xoá.

## Giai đoạn 4 và 5

Trang `/manage/appearance` cho phép xem trước, chỉnh màu nhấn, áp dụng preset và lên lịch theo `Asia/Ho_Chi_Minh`. Thứ tự ưu tiên là lựa chọn thủ công, lịch sự kiện, rồi theme mặc định.

Khi triển khai, đặt biến môi trường theo từng môi trường Vercel, thêm callback Google cho tên miền thật và áp dụng migration tương ứng. Kiểm tra quyền khách, hai tài khoản cấp sẵn, đặt lại mật khẩu qua mail và xem ảnh công khai trước khi chia sẻ website.
