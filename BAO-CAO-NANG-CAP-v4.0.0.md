# Báo Cáo Nâng Cấp & Bàn Giao — ICTC Studio Pro v4.0.0

- **Ngày hoàn thành**: 24/12/2026
- **Bản sao lưu phiên bản cũ**: `Backup-v3.11.2/`
- **Thư mục bàn giao riêng v4.0.0**: `Ban-phat-hanh-v4.0.0/`
- **Hệ thống bản quyền & Dùng thử 7 ngày**: Giữ nguyên 100%, không thay đổi hoặc vô hiệu hóa.

---

## 1. Các lỗi nền tảng đã sửa (Theo báo cáo đánh giá 3.11.1)

| Mức độ | Vấn đề cũ | Giải pháp thực tế trong v4.0.0 | Tệp mã nguồn |
|---|---|---|---|
| **P0** | Áp dụng preset ghi đè chỉnh sửa trước đó; kéo về 0% vẫn bị lệch do Adaptive Offset; đổi A → B → A cộng dồn | Tách `baseEditRef` nền trước khi chọn màu; nâng cấp `blendLook(look, amount, base, options)` đảm bảo 0% trả nguyên 100% ảnh nền; hỗ trợ `Chỉ màu`, `Khóa WB`, `Khóa da/Retouch`; đồng bộ hàm dựng giữa thumbnail, preview và ảnh chính | `src/types/looks.ts`, `src/components/LooksPanel.tsx` |
| **P0** | `AiScanOverlay` và `FaceAiDialog` nướng ra file PNG rồi gọi `openFile()`, làm mất crop, đường cong, không gian màu và lịch sử Undo | Thêm lớp không phá hủy `Edit.faceRetouch` (`FaceRetouchLayer`) với tọa độ 468 điểm chuẩn hóa 0..1 theo ảnh gốc; dùng chung `resolveRetouchedBitmap()` cho `CanvasView`, `AiScanOverlay` và `export.ts`; 1 lần `Ctrl+Z` khôi phục trọn vẹn | `src/lib/retouchLayer.ts`, `src/types/edit.ts`, `src/components/CanvasView.tsx`, `src/components/AiScanOverlay.tsx`, `src/components/FaceAiDialog.tsx`, `src/lib/export.ts` |
| **P0** | Hai nơi tự đo sáng/WB khác nhau; có `setTimeout` chờ giả trong AI Scan; không phân biệt lỗi mô hình khuôn mặt với ảnh không có mặt | Hợp nhất về một lõi duy nhất `deepImageAnalysis.ts` dùng chung; xóa toàn bộ độ trễ nhân tạo; tách rõ `faceStatus: 'detected' | 'none' | 'error'` | `src/lib/deepImageAnalysis.ts`, `src/lib/aiSmartScan.ts` |
| **P1** | `finish.frag.ts` ép da về cặp Cb/Cr cố định làm đồng màu nhiều người và lem sang gỗ/tường; độ mịn da mặc định quá tay (34–42) | Đổi `u_skinUniformity` sang đồng nhất sắc độ cục bộ theo từng người (`cbB/crB`), tăng bảo toàn lỗ chân lông Frequency Separation lên 62%, giảm mức mặc định về dải tự nhiên (`skinSmooth: 12`, `skinUniformity: 9`, `autoHeal: 22`, `teethWhiten: 8`, `lipTint: 0`) | `src/engine/shaders/finish.frag.ts`, `src/lib/aiSmartScan.ts` |
| **P1** | Ảnh >16MP (24MP, 48MP) bị hạ xuống RGBA8 khi xuất ảnh | Bổ sung `renderTiled16F()` xuất theo từng ô `2048×2048` với biên lề 64px giữ nguyên độ chính xác `RGBA16F` không rách đường nối và tiết kiệm VRAM | `src/lib/export.ts` |
| **P1** | RAW hiển thị nhãn chung dễ nhầm với phát triển cảm biến | Ghi rõ trạng thái `RAW · Xem nhanh JPEG nhúng` trên thanh trạng thái ảnh | `src/App.tsx` |

---

## 2. Tính năng mới đã triển khai thực tế

1. **AI Deep Image Analysis (`src/lib/deepImageAnalysis.ts`)**:
   - Đo ánh sáng tuyến tính thực (`srgbToLinear`), phân vị `P1, P5, P10, P50, P90, P95, P99`, dải động EV.
   - Đếm cháy sáng và bệt tối **từng kênh R / G / B độc lập** (phát hiện chính xác đỏ thuần bão hòa chạm trần).
   - Ước lượng WB dựa trên vùng gần trung tính có điểm tin cậy (`wbConfidence`), phát hiện ánh sáng hỗn hợp, bảo vệ cảnh hoàng hôn/đèn ấm, phân biệt High-key và Low-key.
   - Lấy mẫu **9 vùng 64×64 ở độ phân giải gốc 1:1** để đo độ nét Laplacian, nhiễu sáng, nhiễu màu và vỡ ô JPEG 8×8.
   - Bảng điểm 100 công khai công thức (`Ánh sáng · Màu · Độ nét · Nhiễu · Da`), kèm danh sách chẩn đoán tiếng Việt có mức độ nghiêm trọng và khuyến nghị.
2. **AI Auto Master v4.0 (`src/lib/aiSmartScan.ts`, `src/components/AiScanOverlay.tsx`)**:
   - Đề xuất các phương án phù hợp thực tế theo thể loại ảnh (*Tự Nhiên Cao Cấp*, *Trong Trẻo Hàn Quốc / Cưới Fine Art*, *Chân Dung Studio / Ngoại Cảnh*, *Điện Ảnh 2383*).
   - 4 mức cường độ (*Nhẹ nhàng 65% · Tự nhiên 100% · Nổi bật 125% · Chuyên sâu 145%*).
   - Chế độ **Bảo vệ diện mạo gốc** (`preserveIdentity`), **Chế độ nhẹ cho trẻ em/người cao tuổi** (`gentleMode`) và **Khóa từng khuôn mặt** trong ảnh nhóm.
3. **40 Bộ Màu Studio Master v4 (`src/types/looksMasterV4.ts`) + AI Gợi ý Top 5 + Lịch sử gần đây**:
   - Đủ 40 phong cách từ `01. Natural DSLR` đến `40. Champagne Gold`, mỗi bộ có công thức Curve + HSL + Calibration + 3-Way Wheels + Film Print 2383 riêng biệt, giữ nguyên kho màu cũ để tương thích dự án đã lưu (tổng **381 bộ màu**).
4. **8 Chế độ Studio Lighting (`src/lib/relightEngine.ts`, `src/components/RelightDialog.tsx`)**:
   - *Ánh sáng cửa sổ, Softbox Studio, Rembrandt 45°, Butterfly Beauty, Rim Light, Golden Hour, High Key, Low Key*.
5. **Xuất ảnh chuyên nghiệp (`src/lib/export.ts`, `src/lib/tiffEncode.ts`, `src/components/ExportDialog.tsx`)**:
   - Bổ sung **TIFF 16-bit 300 DPI** chuẩn TIFF 6.0 (ghi chú minh bạch khi nguồn là JPEG 8-bit).
   - Bổ sung **Tăng nét đầu ra riêng cho Màn hình / In ấn 300 DPI**.
   - Xuất **Tiled RGBA16F** tự động cho ảnh >16MP.

---

## 3. Báo cáo kiểm thử tự động

- **TypeScript (`tsc -b --noEmit`)**: 0 lỗi.
- **Production Build (`vite build`)**: Thành công (135 modules).
- **Vitest Browser WebGL2 Suite**: **10/10 tệp đạt — 104/104 bài kiểm thử đạt** (giữ nguyên toàn bộ 97 bài kiểm thử cũ + bổ sung 7 bài kiểm thử mới trong `tests/v4-quality.test.ts` kiểm tra preset 0%, đổi A → B → A, Adaptive options, lớp `faceRetouch` không phá hủy, nhận diện cháy kênh đỏ, mã hóa TIFF 16-bit và kiểm định 40 preset Studio Master v4).

---

## 4. Danh sách thư viện, mô hình AI & giấy phép

| Thành phần | Giấy phép | Mục đích |
|---|---|---|
| React 19, Zustand, Vite, TypeScript, Electron | MIT | Giao diện & đóng gói ứng dụng Windows |
| WebGL2 Pipeline nền tảng (kế thừa từ Iris) | MIT | Xử lý màu & không gian màu GPU 16-bit |
| `@mediapipe/tasks-vision` + `face_landmarker.task` | Apache-2.0 | Nhận diện 468 điểm khuôn mặt 100% offline |
| `heic-to` | MIT | Giải mã ảnh HEIC/HEIF offline |

---

## 5. Các hạng mục nâng cao chưa tích hợp trong bản 4.0.0 (Minh bạch kỹ thuật)

- **Giải mã cảm biến RAW 14-bit gốc bằng LibRaw C++ native binary**: Cần biên dịch/đóng gói thư viện native C++ riêng theo kiến trúc Windows và hiệu chuẩn ma trận màu từng đời máy ảnh; bản 4.0.0 hiển thị minh bạch chế độ `RAW · Xem nhanh JPEG nhúng`.
- **Mô hình ONNX phân vùng ngữ nghĩa toàn cảnh & bản đồ độ sâu liên tục (Depth Anything / RMBG-1.4 > 180 MB)**: Chưa nhúng trực tiếp vào bộ cài để giữ dung lượng gọn và chạy mượt trên máy Windows phổ thông không có GPU rời; sẽ là gói mở rộng AI tùy chọn ở bản 4.1.
- **Chấm ảnh thực tế trên bộ 60 ảnh mù & đo ΔE00 trên màn hình hiệu chuẩn**: Cần bộ ảnh kiểm thử thực tế của Studio để đánh giá trực quan ở 100%–200%.
