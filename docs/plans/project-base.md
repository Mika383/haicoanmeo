# Thiết lập base

Thiết lập nền tảng cho website kỷ niệm cá nhân trên nhánh `chore/project-base`. Trang nền có thể hiển thị khi chưa cấu hình các dịch vụ bên ngoài. Phần base chuẩn bị thư viện và cấu hình tích hợp. Luồng nghiệp vụ xác thực và kỷ niệm sẽ được triển khai theo kế hoạch riêng.

| Hạng mục                                                    | Trạng thái |
| ----------------------------------------------------------- | ---------- |
| Khởi tạo Next.js App Router, TypeScript, npm                | Done       |
| Cài các package đã duyệt và tạo lockfile                    | Done       |
| Thêm component nền, Sonner, Chart và bộ chọn theme/ngôn ngữ | Done       |
| Chuẩn bị Prisma, biến môi trường và tài liệu dự án          | Done       |
| Đối chiếu mã nguồn và cấu hình với phạm vi đã duyệt         | Done       |

## Phạm vi xác thực đã cập nhật

- Hai tài khoản cấp sẵn, đăng nhập bằng email và mật khẩu.
- Yêu cầu đổi mật khẩu khi đăng nhập lần đầu. Sau đó người dùng có thể bỏ qua bước liên kết Google.
- Mã gửi qua email xác thực thao tác liên kết Google. Người dùng được gỡ liên kết. Có luồng quên mật khẩu.
- Phần triển khai xác thực sẽ chốt nhà cung cấp email, quy trình cấp tài khoản, quy tắc xác thực khi gỡ liên kết và điều kiện hoàn tất lần đăng nhập đầu tiên trước khi tạo migration.

## Điều kiện hoàn thành

Repo có mã nguồn nền, lockfile, cấu hình Light/Dark, bản dịch Anh/Việt và cấu hình Prisma cùng mẫu biến môi trường. Các cấu hình xác thực và lưu trữ nêu rõ dịch vụ và bí mật cần thiết.

Đã đối chiếu mã nguồn, cấu hình và thông tin cài package. Chưa chạy ứng dụng, kiểm thử, lint, typecheck, build, migration hoặc deploy.
