# Nguồn và giấy phép

SẮC Studio được phát triển từ **Iris**, copyright (c) 2026 Brian Mojena, MIT. Giữ nguyên giấy phép gốc trong `LICENSE`. Các thay đổi của bản SẮC Studio cũng được cung cấp cùng mã nguồn; việc cung cấp này không thay thế giấy phép của các thành phần bên thứ ba.

Thành phần chạy trong sản phẩm:

- Iris: https://github.com/brianmojena/iris — MIT.
- React / React DOM: https://github.com/facebook/react — MIT.
- Zustand: https://github.com/pmndrs/zustand — MIT.
- Electron và Chromium: https://github.com/electron/electron — giấy phép Electron và tập hợp giấy phép Chromium được giữ cùng chương trình (`LICENSE`, `LICENSES.chromium.html`).
- heic-to: https://github.com/hoppergee/heic-to — LGPL-3.0; sử dụng thư viện libheif để đọc HEIC. Bản thư viện, nguồn kèm theo gói, giấy phép và hướng dẫn build được đặt trong `vendor/heic-to` của mã nguồn bàn giao. Xem các nguồn upstream được nêu trong README của thư viện cho mã nguồn và cách dựng libheif.

Không có mã, preset, LUT hoặc profile độc quyền của Adobe Lightroom, VSCO, Fujifilm hoặc Leica được đưa vào sản phẩm. Tên các hãng chỉ được nhắc để phân biệt phong cách mô phỏng với hồ sơ màu chính hãng.

Giấy phép các gói được chép vào `third-party-licenses`; các thư viện JavaScript không bị đóng gói trong một tệp EXE duy nhất để người phát triển có thể thay thế và biên dịch lại theo mã nguồn được bàn giao.
