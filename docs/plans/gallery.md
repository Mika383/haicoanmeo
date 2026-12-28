# Gallery ảnh

Navbar dùng chung đưa người xem đến `/gallery`. Gallery là danh sách album riêng với Timeline. Hai Admin cùng quản lý tên, ảnh và quyền hiển thị tại `/manage/gallery`. Album mới ở chế độ riêng tư. Khách có thể mở album công khai và xem ảnh mà không cần tài khoản.

| Hạng mục | Trạng thái |
| --- | --- |
| Migration, phân quyền album và ảnh | Done |
| Gallery, trang album và quản lý | Done |
| Tải nhiều ảnh trong trình chỉnh album | Done |
| Kiểm tra HTTP quyền truy cập và trả ảnh | Done |
| Thao tác chọn nhiều ảnh rồi lưu từ trình duyệt Admin | Pending |

## Dữ liệu

| Bảng | Cột và ràng buộc |
| --- | --- |
| `GalleryAlbum` | `id` text UUID, PK. `createdById` text bắt buộc, FK `User.id` với `RESTRICT`. `title` text bắt buộc, tối đa 150 ký tự theo validation. `publishedAt` timestamp nullable, `NULL` là riêng tư. `version` int mặc định `0`. `createdAt` timestamp mặc định thời điểm tạo và `updatedAt` timestamp do Prisma quản lý. Chỉ mục `(createdAt, id)` dùng cho phân trang. |
| `GalleryPhoto` | `albumId` và `assetId` text bắt buộc, PK kép. FK tới `GalleryAlbum.id` với `CASCADE` và `MediaAsset.id` với `RESTRICT`. `position` int bắt buộc, unique trong album. `alt` text nullable. Chỉ mục `assetId` hỗ trợ quan hệ với kho ảnh. |

## Luồng và quyền

- `/gallery` liệt kê album công khai. `/gallery/[id]` hiển thị ảnh và mở ảnh lớn. Hai Admin có thể mở bản xem riêng tư qua khu quản lý.
- `/manage/gallery` và `/manage/gallery/[id]` dành cho hai Admin đã hoàn tất đăng nhập lần đầu. Server Action xác thực mỗi lần lưu, kiểm tra phiên bản, chỉ nhận ảnh đã xác nhận và ghi `StoryAudit` trong cùng giao dịch. Có thể đổi quyền hiển thị bằng cách lưu lại album.
- Trình duyệt giữ tỷ lệ gốc và chuyển ảnh sang JPEG dưới 10 MB trước khi đặt chỗ qua `/api/v1/story/uploads`. Bản JPEG lưu dạng `authenticated` trên Cloudinary. `/api/v1/gallery/albums/[albumId]/photos/[assetId]` kiểm tra quan hệ album–ảnh và quyền xem, trả `404` khi khách yêu cầu ảnh album riêng tư và đặt cache ở chế độ `private, no-store`.
- Danh sách phân trang theo `(createdAt, id)`. Ảnh trong album hiển thị theo `position` và phân trang ở màn hình xem. Biểu mẫu hỗ trợ chọn nhiều ảnh, sắp xếp và xác nhận lưu. Ảnh đầu làm bìa. Bỏ ảnh khỏi album chỉ gỡ quan hệ trong album.

## Triển khai và kiểm tra

Migration bổ sung hai bảng trên Neon development. Rollback chạy phiên bản ứng dụng trước và giữ các bảng để bảo toàn nội dung album. Kiểm tra Gallery trống, trạng thái công khai và riêng tư, URL ảnh trực tiếp, quyền quản lý, kiểm tra phiên bản và tải nhiều ảnh.

Kiểm tra HTTP với hai album mẫu cùng tham chiếu một ảnh Cloudinary đã xác nhận danh sách chỉ hiện album công khai, đường dẫn ảnh của album riêng tư trả `404` và chuyển album công khai về riêng tư thu hồi quyền mở trang và ảnh. Dữ liệu mẫu đã được dọn khỏi Neon và Cloudinary.
