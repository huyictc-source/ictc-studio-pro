# SẮC Studio cho Windows

Ứng dụng chỉnh màu ảnh xử lý tại máy, được phát triển từ Iris (Brian Mojena, MIT). Bản 1.0 dành cho chỉnh ảnh JPEG/PNG/WebP và một số định dạng khác, với giao diện tiếng Việt.

## Mở chương trình

Mở `Chuong-trinh/SAC-Studio.exe`. Giữ nguyên các tệp và thư mục đi kèm; không chỉ sao chép riêng tệp EXE. Không cần cài Node.js, tài khoản hoặc kết nối mạng để chỉnh ảnh.

## Quy trình sử dụng

1. Bấm **Mở ảnh**; chọn một hoặc nhiều ảnh. Có thể kéo thả ảnh từ Explorer.
2. Chọn bộ màu bên trái, chỉnh **Cường độ**. Bộ màu thay thế các điều chỉnh màu toàn ảnh; vì vậy hãy chọn màu trước rồi tinh chỉnh ánh sáng.
3. Dùng **Cân sáng tự động** để có điểm bắt đầu; kiểm tra lại vì máy không biết ý đồ ánh sáng của người chụp.
4. Tinh chỉnh ánh sáng, ấm/lạnh, độ rực, bão hòa, giảm nhiễu, độ nét, hạt phim. Cuộn bảng bên phải để tới HSL 8 kênh và công cụ nạp LUT `.cube` (3D, kích thước 2–33).
5. Tab **Phối màu** có bánh xe màu, đường cong RGB và tối đa 4 vùng chỉnh. Chọn vùng theo màu hoặc elip/chữ nhật, chỉnh viền mềm và xem mặt nạ để kiểm tra.
6. **Cắt ảnh** để chọn tỷ lệ, xoay, lật, cân đường chân trời. Tab **Lịch sử** cho phép quay lại từng bước.
7. Giữ nút **Xem ảnh gốc** hoặc phím `\` để so sánh. Ctrl+Z hoàn tác, Ctrl+Shift+Z làm lại; Ctrl+E mở hộp xuất ảnh.
8. Chọn **Xuất ảnh**, định dạng, kích thước, không gian màu rồi **Lưu ảnh**. sRGB phù hợp đăng mạng và chia sẻ.

## Nhiều ảnh và công thức

- Thư viện phía dưới giữ các ảnh trong phiên làm việc. Chọn từng ảnh để chỉnh độc lập.
- **Đồng bộ màu** sao chép màu của ảnh đang chọn sang các ảnh khác, đặt lại khung cắt của ảnh nhận. Vùng chỉnh cũng được sao chép theo tọa độ tương đối: kiểm tra lại khi bố cục khác nhau.
- **Xuất bộ ảnh ZIP** xuất từng ảnh theo thiết lập hiện tại. Ảnh chưa chỉnh dùng màu gốc; ảnh lỗi có báo cáo riêng trong ZIP.
- **Lưu công thức / Mở công thức** dùng tệp `.sac.json`, chứa màu toàn ảnh, HSL và LUT; không chứa ảnh gốc, khung cắt hoặc vùng chọn.
- **Lưu màu** trong bảng điều chỉnh lưu bộ màu tùy chỉnh trên máy, gồm cả phối màu và vùng chọn.
- Ảnh đang chỉnh cùng lịch sử được tự lưu để khôi phục khi mở lại. Danh sách nhiều ảnh trong thư viện không được khôi phục toàn bộ sau khi đóng; hãy lưu công thức và ảnh xuất cần thiết.

## Phạm vi bản 1.0

- Có 18 lựa chọn màu mô phỏng độc lập, trong đó có nguyên bản; không phải profile chính hãng Fujifilm, Leica hoặc VSCO. Không nhập preset Lightroom `.xmp` trong bản này.
- Không dùng AI tái tạo hoặc thay đổi hình dạng khuôn mặt. Không có nhận diện mặt nạ người tự động, sửa da thông minh, phóng lớn AI hay giải mã RAW. Với RAW, hãy xuất TIFF/JPEG từ phần mềm chuyên dụng trước; TIFF chưa hỗ trợ trực tiếp trong bản này, nên dùng JPEG/PNG.
- Giảm nhiễu, độ nét, làm mờ và hạt phim sử dụng thuật toán truyền thống. Không thể phục hồi thông tin đã mất do cháy sáng hoặc ảnh mờ nặng.
- Xuất ảnh 8-bit. Không thay thế quy trình RAW/HDR 16-bit hoặc hiệu chuẩn màu màn hình/in ấn chuyên dụng.
- Ảnh quá giới hạn GPU sẽ được giảm kích thước và có thông báo. Bấm kích thước gốc khi xuất nghĩa là kích thước ảnh sau giới hạn GPU đó, không bảo đảm kích thước tệp đầu vào.
- Ảnh xuất không bảo toàn toàn bộ EXIF/GPS/IPTC từ nguồn. Đặc tính màu phụ thuộc thiết bị và ứng dụng xem ảnh.
- Bản EXE chưa ký số nhà phát hành. Không tự bỏ qua cảnh báo hệ điều hành; có thể kiểm tra mã nguồn và bảng SHA-256 đi kèm.

## Dành cho người phát triển

Mã nguồn nằm trong `Ma-nguon`. Dùng Node.js 22.12+ hoặc 24 và pnpm; chạy `pnpm install`, `pnpm build`. Để đóng gói lại, cài runtime Electron theo hướng dẫn chính thức nếu trình quản lý gói chưa chạy bước cài Electron; sau đó chạy `node scripts/package-windows.cjs`.

Kiểm thử: `pnpm test`. Có thể đặt biến `SAC_TEST_BROWSER` tới Chrome/Edge để dùng trình duyệt sẵn có. Kiểm thử dùng GPU WebGL thật hoặc bộ rasterizer phần mềm của trình duyệt.

Chạy giao diện phát triển: `pnpm dev`. Bản web trong `dist` là công cụ xử lý tại máy, không có máy chủ lưu ảnh. Không mở trực tiếp `dist/index.html` bằng trình duyệt thông thường vì hạn chế module; dùng ứng dụng Windows hoặc máy chủ localhost.

Xem `RA-SOAT-MA-NGUON.md`, `THIRD-PARTY-NOTICES.md` và các giấy phép đính kèm để biết nguồn gốc, phạm vi sử dụng và thành phần được phân phối.
