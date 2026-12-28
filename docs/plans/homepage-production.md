# Trang chủ và quản lý kỷ niệm

## Phạm vi đã duyệt

Chuyển bản xem thử sang trang chủ Next.js. Hai Admin có cùng quyền chỉnh ảnh và nội dung chung, đặt ngày yêu, tạo kỷ niệm, công khai và ẩn kỷ niệm. Mỗi người tự chỉnh hồ sơ của mình và tự chọn thông tin chi tiết được công khai. Trang chủ hiển thị tên, giới thiệu ngắn và chân dung. Bấm chân dung để mở hồ sơ theo quyền xem.

| Hạng mục | Trạng thái |
| --- | --- |
| Migration dữ liệu trang chủ | Done |
| Upload Cloudinary và phân quyền ảnh | Done |
| Quản lý ngày yêu, ảnh chung và kỷ niệm | Done |
| Hồ sơ giới thiệu cá nhân | Done |
| Tích hợp cảnh cuộn và timeline vào trang chủ | Done |
| Xác minh upload ảnh và lưu bằng hai phiên Admin | Pending |

## Dữ liệu

| Bảng | Thiết kế |
| --- | --- |
| `HomeSettings` | PK `id` là singleton, `relationshipStart` kiểu `date` tùy chọn, `counterPublic` mặc định `false`, `copy` JSON chứa các đoạn chữ chung có thể chỉnh, `version` mặc định `0`, `updatedAt`. |
| `MediaAsset` | PK `id`, Cloudinary `publicId` unique, `providerId` unique tùy chọn, FK `uploadedById`, `format`, `width`, `height`, `bytes`, `etag` và `readyAt` tùy chọn, `createdAt`. Index theo người tải và thời điểm. ETag giúp nhận diện khi cùng một tệp ảnh được tải lên nhiều lần. |
| `HomeImage` | PK `slot`, FK `assetId`, mô tả ảnh tùy chọn. Các vị trí ảnh bìa, Polaroid, nền kết, logo và họa tiết dùng chung. |
| `StoryProfile` | `userId` là PK và FK. Tên hiển thị, giới thiệu ngắn, sở thích, bài nhạc, nghệ sĩ, phim, món ăn tùy chọn. Ba FK ảnh tùy chọn. `publicFields` mặc định rỗng. Ngày sinh, giới tính và họ tên lấy từ `User`. Cung hoàng đạo tính từ ngày sinh. |
| `Memory` | PK `id`, FK `createdById`, tiêu đề, tóm tắt, nội dung, ngày kỷ niệm kiểu `date`, địa điểm tùy chọn, trạng thái công khai tùy chọn qua `publishedAt`, `archivedAt` tùy chọn, `version` và timestamps. Index theo ngày và ID cho truy vấn phân trang. |
| `MemoryImage` | PK kép `(memoryId, assetId)`, hai FK, mô tả tùy chọn, thứ tự unique trong kỷ niệm. Ảnh đầu là ảnh bìa. |
| `StoryAudit` | PK `id`, FK `actorId`, hành động, tài nguyên, ID tài nguyên và thời điểm. Audit đi cùng transaction ghi dữ liệu. |

## Luồng và quyền

- `/manage/home` chỉnh ngày yêu, quyền xem bộ đếm và ảnh dùng chung.
- `/manage/memories` quản lý bản nháp, bài công khai, thứ tự ảnh và lưu trữ. Trang chủ tải từng nhóm theo ngày và ID. Khách xem kỷ niệm công khai.
- `/manage/profile/story` chỉnh nội dung giới thiệu và mục công khai của tài khoản đăng nhập. Chân dung ở trang chủ và hai ảnh popup dùng ba vị trí riêng. Mỗi ảnh chi tiết phải khác chân dung và ảnh còn lại.
- Upload ảnh đi trực tiếp đến Cloudinary với chữ ký server. Server xác nhận dữ liệu file. Server kiểm tra quyền ứng với từng vị trí dùng ảnh trước khi phân phối. Dữ liệu riêng không được gửi trong payload trang công khai.
- Trang thiết lập trang chủ, hồ sơ giới thiệu và Timeline cho xem trước ảnh tại trình duyệt trước khi tải lên. Ảnh được cắt theo khung sử dụng. Hai ảnh chi tiết hồ sơ có thể căn lại theo tỷ lệ gốc. Trình duyệt chuyển ảnh đã căn sang JPEG dưới 10 MB. Logo và họa tiết dùng tệp gốc. Ảnh đã tải cần được lưu để áp dụng vào trang.
- Cảnh cuộn dùng các hiệu ứng đã chốt trong bản xem thử. Chế độ giảm chuyển động dùng bố cục đọc thông thường. Dữ liệu chính lấy từ Prisma và trạng thái chưa có dữ liệu hiển thị bằng giao diện rỗng.
- Cảnh mở thư và hai phần giới thiệu dùng quãng cuộn dài hơn trên máy tính và điện thoại. Nếu nội dung không vừa khung thư, phần giới thiệu chuyển sang bố cục cuộn dọc để giữ đủ nội dung.

## Migration và hoàn thành

Thêm bảng vào Neon development. Dữ liệu hiện có giữ nguyên. Khi quay lại mã trước, giữ migration và nội dung người dùng trong cơ sở dữ liệu. Việc triển khai production thực hiện theo quy trình Vercel đã duyệt.

Hoàn thành khi hai Admin có thể sửa nội dung chung và truy cập đúng hồ sơ của mình. Khách xem được các kỷ niệm và trường hồ sơ được công khai. Các vị trí ảnh và ngày yêu được cấu hình trong ứng dụng, kể cả khi trang mới chưa có dữ liệu.
