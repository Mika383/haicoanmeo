# Hai Con Mèo

Hai Con Mèo là website cá nhân để hai Admin cùng lưu và quản lý kỷ niệm. Kỷ niệm mới ở dạng bản nháp và xuất hiện với khách sau khi được công khai. Hai tài khoản được cấp sẵn và có cùng quyền quản trị hệ thống.

Ba chức năng ưu tiên là bộ đếm thời gian bên nhau, Gallery ảnh và Timeline kỷ niệm. Hai Admin có thể chỉnh nội dung và cấu hình của cả ba. Tư liệu tham khảo theo hướng album kỷ niệm dành cho cặp đôi giúp định hướng giao diện.

## Kiến trúc

- Một ứng dụng Next.js App Router dùng React và TypeScript strict, chạy bằng Node.js 22 và quản lý gói bằng npm.
- `src/app/` chứa layout, trang và các điểm vào của Next.js. `src/components/` chứa component dùng chung. `src/i18n/` và `messages/` chứa cấu hình và nội dung bản dịch.
- Neon cung cấp PostgreSQL. Prisma quản lý schema và migration. Ứng dụng sử dụng kết nối pooled. Prisma CLI sử dụng kết nối trực tiếp. Migration được lưu trong Git khi có schema nghiệp vụ.
- Cloudinary lưu và phân phối ảnh. Khi tính năng upload được triển khai, server chỉ cấp chữ ký upload sau khi xác thực và kiểm tra quyền của chủ tài khoản.
- Vercel là đích triển khai. Development, Preview và Production có cấu hình dịch vụ riêng. Mã nguồn thuộc `Mika383/haicoanmeo` trên GitHub.

## Xác thực và phân quyền

Hai tài khoản Admin được cấp bằng username và mật khẩu tạm. Username có thể ở dạng địa chỉ email và được đổi sau khi đăng nhập. Lần đầu đăng nhập yêu cầu đổi mật khẩu. Liên kết Google là tùy chọn, thực hiện sau khi đăng nhập và xác nhận OTP gửi đến Gmail được chọn.

Gmail đã liên kết có thể được dùng cùng mật khẩu để đăng nhập, dùng để đặt lại mật khẩu, hoặc dùng trong luồng đăng nhập nhanh bằng Google. Luồng Google xác định tài khoản Admin qua danh tính Google đã liên kết. Đăng ký công khai bị vô hiệu hóa khi triển khai luồng xác thực.

Hồ sơ trong khu quản lý lưu tên, ngày sinh và giới tính. Tuổi được tính từ ngày sinh theo `Asia/Ho_Chi_Minh`. Mỗi Admin tự quản lý định danh, mật khẩu và liên kết Google của tài khoản mình. Khách có quyền xem kỷ niệm công khai.

Mỗi Admin quản lý phần giới thiệu và quyền công khai từng trường của chính mình. Hai Admin cùng toàn quyền sửa ảnh, nội dung trang chủ, bộ đếm và kỷ niệm. Prisma lưu ngày yêu, các vị trí ảnh, hồ sơ giới thiệu, kỷ niệm và lịch sử chỉnh sửa. Cloudinary lưu ảnh theo chế độ xác thực. Route phân phối kiểm tra quyền từ vị trí sử dụng ảnh.

Better Auth là thư viện xác thực được chọn. Server chịu trách nhiệm xác thực và phân quyền cho mọi thao tác quản lý kỷ niệm và ảnh.

Gallery lưu album thông qua `GalleryAlbum` và `GalleryPhoto`, dùng chung `MediaAsset` và luồng Cloudinary với Timeline. Hai Admin đã hoàn tất đăng nhập lần đầu có thể quản lý tất cả album. Album mới là riêng tư. Khách xem được album công khai mà không cần tài khoản. Đường dẫn ảnh Gallery kiểm tra quyền trên album chứa ảnh ở mỗi yêu cầu.

## Giao diện

- Tailwind CSS, shadcn/ui với Radix UI, Lucide, Sonner và Recharts.
- Phong cách chủ đạo lấy cảm hứng từ Liquid Glass. Vật liệu kính dùng cho điều hướng và điều khiển, với token dùng chung giữa các theme. Bề mặt chữ và ảnh ưu tiên độ rõ, có nền đặc cho chế độ giảm độ trong suốt.
- Theme sự kiện có bộ token Light/Dark riêng. `next-themes` lưu chế độ sáng/tối theo thiết bị và dùng Light mặc định.
- Theme Mặc định dùng tông hồng pastel ở chế độ sáng và nền mận trầm ở chế độ tối.
- `next-intl` quản lý tiếng Anh và tiếng Việt. Tiếng Anh là mặc định. Múi giờ ứng dụng là `Asia/Ho_Chi_Minh`.
- React Hook Form và Zod là nền tảng cho form và xác thực dữ liệu phía server.

## Cấu hình và quy ước

- Dùng `.env.example` để tra tên biến môi trường. Thông tin kết nối và khóa bí mật được lưu trong môi trường chạy tương ứng.
- npm lockfile cố định cây phụ thuộc. ESLint và Prettier dùng cho chất lượng mã nguồn.
- Chỉnh sửa trên nhánh làm việc. Commit, push và triển khai theo yêu cầu của chủ dự án.

[Kế hoạch phát triển đã duyệt](docs/plans/roadmap.md)

[Kế hoạch trang chủ và quản lý kỷ niệm](docs/plans/homepage-production.md)

[Kế hoạch Gallery](docs/plans/gallery.md)
