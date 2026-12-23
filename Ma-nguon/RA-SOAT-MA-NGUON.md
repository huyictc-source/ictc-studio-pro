# Rà soát nguồn và quyết định kỹ thuật

Ngày thực hiện: 16/12/2026. Phạm vi: kiểm tra tài liệu chính thức của các dự án, đọc mã nguồn Iris và các phần được sử dụng, biên dịch và kiểm thử bản ứng dụng đã chỉnh. Đây không phải kiểm toán toàn bộ mã nguồn của mọi dự án trong danh sách.

| Nguồn | Nhận xét và quyết định |
|---|---|
| [Iris](https://github.com/brianmojena/iris) | Đã tải mã nguồn, đọc giấy phép MIT và luồng xử lý WebGL2, lưu phiên, lịch sử, giải mã và xuất ảnh. Chọn làm lõi bản đầu. Dự án quy mô nhỏ; có kiểm thử nhưng không được xem là có độ trưởng thành tương đương Lightroom. |
| [darktable](https://github.com/darktable-org/darktable) | Ứng dụng chuyên về quy trình ảnh và RAW; không tích hợp hoặc sao chép mã nguồn vào bản này. Hướng tham khảo cho giai đoạn RAW và quản lý thư viện lớn. |
| [RawTherapee](https://github.com/RawTherapee/RawTherapee) | Nền tảng RAW sâu, công bố GPLv3. Chưa tích hợp; không trộn lõi tùy tiện với giao diện hiện tại. |
| [ART](https://artraweditor.github.io/) | Hướng phát triển RAW có nguồn gốc RawTherapee; công bố GPLv3. Chưa tích hợp. |
| [mini-photo-editor](https://github.com/xdadda/mini-photo-editor) | Có chỉnh màu WebGL, đường cong, chi tiết, cắt và các công cụ khác, công bố MIT. Đã xem tài liệu và cân nhắc; không dùng mã nguồn trong bản hiện tại. |
| [Alterroom](https://github.com/Kellyzicoder/alterroom) | Tài liệu mô tả bộ điều chỉnh gần Lightroom, LUT/XMP. Chưa xác định giấy phép tái sử dụng từ trang kho đã xem; không sao chép mã nguồn. Các tuyên bố khớp Lightroom là của tác giả, chưa được kiểm chứng. |
| [LibRaw](https://github.com/LibRaw/LibRaw) | Thư viện giải mã RAW, chưa tích hợp. Cần khảo sát định dạng máy ảnh thực tế, nền tảng và điều kiện phân phối trước khi bổ sung. |
| [PhotoDemon](https://github.com/tannerhelland/PhotoDemon) | Có ứng dụng Windows và mã nguồn VB6; không chọn làm lõi mới cho giao diện này. |

## Những phần đã bổ sung vào Iris

- Giao diện tiếng Việt, bố cục màu tối, thư viện bộ màu có ảnh xem trước.
- HSL 8 kênh trên GPU, lưu cùng preset và công thức.
- 18 bộ màu mô phỏng do ứng dụng định nghĩa, điều chỉnh cường độ; không dùng LUT/profile thương mại tải từ nguồn không rõ quyền.
- Nạp LUT 3D `.cube`, kiểm tra cấu trúc, trilinear sampling và cường độ; giới hạn 2–33 để phù hợp GPU Windows phổ biến. Dữ liệu đầu ra LUT được giới hạn về 0–1 trong bản 8-bit này.
- Cân sáng dựa trên thống kê độ sáng; không phải AI và không đổi hình dạng khuôn mặt.
- Thư viện ảnh trong phiên, chỉnh độc lập, đồng bộ màu và xuất ZIP.
- Lưu, kiểm tra và mở công thức màu `.sac.json`.
- Bản Windows Electron, tách biệt môi trường giao diện khỏi Node; chặn kết nối mạng trong phần chạy ứng dụng, không có tính năng tải ảnh lên dịch vụ bên ngoài.
- Sửa giải phóng context GPU của tác vụ xuất/xem trước để tránh 18 ảnh xem trước đẩy khung ảnh chính ra khỏi giới hạn context của trình duyệt.

## Kiểm chứng

Đã chạy kiểm tra TypeScript, build sản phẩm và 95 kiểm thử trong trình duyệt Edge: đường cong, màu, hình học, vùng chọn, chi tiết, quản lý màu, lịch sử, HSL, LUT, công thức và cấu trúc ZIP. Đã thử qua giao diện mở ảnh thật, chọn bộ màu, đồng bộ hai ảnh, xuất ZIP và PNG 1280 × 822, lưu công thức, thêm vùng chỉnh sửa. Tệp ZIP xuất đã được đọc kiểm tra CRC và kích thước ảnh.

Các kiểm thử không chứng minh mọi GPU hoặc mọi tệp HEIC đều hoạt động. Chưa kiểm thử giải mã RAW vì chức năng đó chưa được triển khai. Chi tiết bản dựng và SHA-256 nằm trong thư mục kiểm thử bàn giao.
