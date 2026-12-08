# Hai Con Mèo

Website cá nhân để lưu và chia sẻ kỷ niệm của hai người.

## Chạy local

Cần Node.js 22.13 trở lên trong nhánh 22 và npm.

```bash
npm ci
npm run dev
```

Mở [localhost:3000](http://localhost:3000). Trang nền, bộ chọn Light/Dark và bộ chọn ngôn ngữ hoạt động độc lập với các dịch vụ bên ngoài.

## Cấu hình dịch vụ

Khi tích hợp các tính năng cần dịch vụ bên ngoài, sao chép `.env.example` thành `.env` rồi điền thông số cho môi trường phát triển. Next.js và Prisma CLI đều có thể đọc `.env`. Trên Vercel, khai báo các giá trị riêng theo từng môi trường.

| Cấu hình                                     | Mục đích                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------- |
| `DATABASE_URL` và `DIRECT_URL`               | Kết nối Neon pooled cho ứng dụng và kết nối trực tiếp cho Prisma CLI                  |
| `BETTER_AUTH_URL` và `BETTER_AUTH_SECRET`    | URL công khai và khóa bí mật của Better Auth                                          |
| `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` | Google OAuth khi người dùng chọn liên kết tài khoản                                   |
| `CLOUDINARY_*`                               | Thông tin cấu hình ảnh, chỉ dùng phía server                                          |
| `SMTP_*`                                     | Gmail SMTP. `SMTP_USER` là địa chỉ gửi và `SMTP_PASSWORD` là mật khẩu ứng dụng Google |

Migration xác thực nằm trong `prisma/migrations/`. Chọn đúng branch Neon trong `.env` trước khi chạy `npm exec -- prisma migrate deploy`. `npm run dev` tạo Prisma Client trước khi mở ứng dụng.

## Cấp hai tài khoản

Sau khi áp dụng migration, cấp mỗi tài khoản từ terminal local. Tên slot `FIRST` và `SECOND` chỉ dùng khi cấp tài khoản, hai người có cùng quyền quản lý. Terminal yêu cầu nhập và xác nhận mật khẩu tạm dưới dạng ẩn.

```bash
npm run auth:provision -- FIRST username1 "Tên người thứ nhất"
npm run auth:provision -- SECOND username2 "Tên người thứ hai"
```

Trang `/login` nhận username đã cấp và Gmail đã liên kết. Lần đầu cần đổi mật khẩu tạm. Mã liên kết được gửi tới email người dùng chọn. Sau khi xác nhận đúng Gmail với Google, địa chỉ đó có thể dùng để đăng nhập và khôi phục mật khẩu. Trang `/manage/profile` dùng để sửa hồ sơ và username.

Có thể dùng `npm run auth:recover -- FIRST` từ terminal cho Admin chưa có Gmail khôi phục. Lệnh yêu cầu nhập mật khẩu tạm dưới dạng ẩn, thu hồi phiên hiện có và bật lại bước đổi mật khẩu bắt buộc.

## Xem preset theme trong lúc phát triển

Trang bắt đầu với `data-site-theme="default"` trên thẻ `<html>`. Có thể đổi giá trị thành `christmas` trong DevTools để xem preset Giáng sinh, rồi dùng bộ chọn Light/Dark để xem hai biến thể. Cài đặt theme của toàn website nằm trong giai đoạn giao diện sau.

## Tài liệu

- [Hồ sơ dự án](PROJECT_PROFILE.md)
- [Phạm vi thiết lập base](docs/plans/project-base.md)

`package.json` liệt kê các thư viện trực tiếp. `package-lock.json` lưu toàn bộ phiên bản đã giải quyết. ESLint dùng phiên bản 9 để tương thích với các plugin của cấu hình Next.js hiện tại. Override `@prisma/config > effect` chọn phiên bản đã sửa [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw).
