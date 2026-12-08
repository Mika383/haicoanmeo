# Hai Admin, định danh đăng nhập và hồ sơ cá nhân

## Phạm vi đã duyệt

- Cấp đúng hai Admin ngang quyền bằng username và mật khẩu tạm. Các ô cấp tài khoản chấp nhận username dạng email. Sau lần đổi mật khẩu đầu tiên, mỗi Admin tự quản lý hồ sơ và bảo mật của mình.
- Đăng nhập bằng username hoặc Gmail đã liên kết cùng mật khẩu. Google OAuth chỉ mở phiên cho danh tính Google đã liên kết. Liên kết yêu cầu mã OTP của địa chỉ đã chọn và sự trùng khớp với email được Google xác minh.
- Hồ sơ riêng trong `/manage/profile` gồm tên, ngày sinh để tính tuổi theo `Asia/Ho_Chi_Minh`, giới tính và username có thể đổi. Cả hai Admin quản trị kỷ niệm, giao diện và cấu hình của website.
- Sau khi gỡ Google, Gmail mất vai trò đăng nhập và khôi phục mật khẩu. Username và mật khẩu tiếp tục dùng được. Công cụ vận hành cấp lại mật khẩu tạm cho tài khoản chưa có Gmail liên kết.

| Hạng mục                                          | Trạng thái |
| ------------------------------------------------- | ---------- |
| Định danh dùng chung và migration bổ sung         | Done       |
| Mã cấp Admin, đăng nhập, OTP và liên kết OAuth    | Done       |
| Trang hồ sơ với xác nhận lưu và kiểm tra xung đột | Done       |
| Áp dụng migration development                     | Done       |
| Cấp hai tài khoản Admin trên development          | Done       |
| Kiểm tra luồng trên trình duyệt                    | Pending    |

## Thiết kế dữ liệu

| Bảng                       | Thay đổi                                                                                                                                                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`                     | Thêm `dateOfBirth date?`, `gender ProfileGender?`, `profileVersion integer default 0`. `ownerSlot` hiện hữu giới hạn hai Admin. `email` giữ hợp đồng nội bộ của Better Auth và dùng địa chỉ `.invalid` khi chưa có Gmail đã xác minh.                    |
| `LoginIdentifier`          | `value text` PK viết thường, `userId text` FK `User.id` cascade, `isUsername boolean default false`, `isGoogleEmail boolean default false`. Mỗi vai trò có tối đa một định danh cho mỗi Admin. Một giá trị có thể giữ cả hai vai trò của cùng một Admin. |
| `AccountSecurityChallenge` | Thêm `targetEmail text?`, `approval text?`. Luồng liên kết dùng proof một lần ràng buộc phiên, email, thời hạn và state OAuth. Mã trước thay đổi chưa có địa chỉ đích phải yêu cầu lại.                                                                  |
| `AuthAudit`                | Thêm enum `PROFILE_UPDATED` và `USERNAME_CHANGED` để ghi loại sự kiện và actor. Giá trị hồ sơ và mã OTP nằm ngoài nội dung audit.                                                                                                                        |

Migration giữ nguyên migration đã áp dụng. Dữ liệu phát sinh từ phiên bản trước được gắn username ban đầu theo email hiện hữu, đồng thời giữ xác thực mật khẩu và Google cũ. Một Gmail phục hồi phải được xác minh bằng luồng mới. Kiểm tra schema hiện hành trước khi áp dụng trên Neon `development`. Khi quay lại mã trước, giữ bảng và cột mới để bảo toàn dữ liệu.

## Điều kiện hoàn thành

Hai Admin có thể đăng nhập bằng username đã cấp, kể cả username dạng email. Thao tác đổi username không tạo xung đột với username hoặc Gmail của người kia. Gmail chỉ trở thành định danh đăng nhập sau OTP và xác minh đúng tài khoản Google. Tuổi tính theo ngày sinh. Giá trị hồ sơ chỉ xuất hiện đối với chính chủ trong khu quản lý. Các thao tác đổi liên kết, mật khẩu và hồ sơ ghi audit.

Đã tạo Prisma Client và xác nhận Neon `development` ghi nhận cả hai migration. Hai tài khoản Admin đã được cấp và đều phải đổi mật khẩu lần đầu. Chưa chạy test, lint, typecheck, build hoặc kiểm tra thao tác trên trình duyệt.
