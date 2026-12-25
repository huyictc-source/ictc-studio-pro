# Báo Cáo Kiểm Toán – Rà Soát Tổng Thể (Final Review)
**Dự án**: ICTC Studio Pro v4.0.0 (`d:\Du_an\Chinh sua-chinhmau\ICTC-Studio-Pro`)  
**Thời điểm kiểm toán**: 24/12/2026  
**Kết quả kiểm thử sống**: `tsc -b --noEmit` (0 lỗi) · Vitest Browser WebGL2 **10/10 bộ test — 104/104 đạt**.

---

## 1. Tổng quan sức khỏe dự án

| Hạng mục | Trạng thái | Ghi chú thực tế |
|---|---|---|
| Biên dịch TypeScript & WebGL2 Tests | **ĐẠT** | 0 lỗi TS, **104/104 test đạt** (kể cả `v4-quality.test.ts`). |
| Quyền riêng tư & Xử lý cục bộ | **ĐẠT** | 100% xử lý ảnh cục bộ, không gửi ảnh ra ngoài, không rò rỉ chữ/nút `GitHub` trong UI (`UpdateDialog.tsx`, `TopBar.tsx`). |
| Sản phẩm bàn giao v4.0.0 | **ĐẠT (lệch git)** | Đã có đủ `ICTC-Studio-Pro.exe` (239.25 MB), `ICTC-Studio-Pro-4.0.0-win-x64-Setup.exe` (136.45 MB), `SHA256SUMS.txt`, `Backup-v3.11.2/`, `Ban-phat-hanh-v4.0.0/`. Tuy nhiên đang có gói `looksDrivePack.json` (1.212 màu) mới thêm **chưa commit & chưa nằm trong bản EXE đã build**. |
| Hệ thống bản quyền Dùng thử 7 ngày | **CẦN SỬA P0** | `electron/license-config.json` đang đặt `"requireActivation": false`, làm vô hiệu hóa khóa sau 7 ngày! |
| Cập nhật tự động cho máy khách | **CẦN SỬA P0** | Repo `huyictc-source/ictc-studio-pro` là **Private** trong khi `update-config.json` để trống `manifestUrl` và `githubToken` → máy khách sẽ nhận lỗi 404. |
| Xuất ảnh >16MP (Tiled RGBA16F) | **CẦN SỬA P1** | `renderTiled16F` có rủi ro lộ đường nối ô (tile seams) khi ảnh bật `vignette` hoặc `PowerWindow` (secondary). |
| Quy trình Không phá hủy (Non-Destructive) | **ĐẠT 1 PHẦN (P1)** | `AiScanOverlay` và `FaceAiDialog` đã không phá hủy 100%; nhưng **9 hộp thoại khác** vẫn đang gọi `openFile(png)` làm mất lịch sử & crop. |

---

## 2. Chi tiết các phát hiện theo mức độ ưu tiên

### Mức P0 — Bắt buộc sửa trước khi bán thương mại / phát hành cho khách

1. **Khóa bản quyền sau 7 ngày dùng thử đang bị tắt bởi file cấu hình**
   - **Bằng chứng**: `Ma-nguon/electron/license-config.json:4` có `"requireActivation": false`, ghi đè mặc định `true` trong `Ma-nguon/electron/license.cjs:103`.
   - **Hệ quả**: Khách dùng hết 7 ngày vẫn không bị khóa (`locked === false`), không ép mua Key Pro.
   - **Cách sửa**: Đổi `"requireActivation": true` trong `electron/license-config.json` (và gắn URL/Key Supabase nếu muốn chống dùng chung 1 key cho nhiều máy).

2. **Tự động cập nhật sẽ lỗi 404 trên máy khách do repo Private**
   - **Bằng chứng**: `Ma-nguon/electron/update-config.json:2-4` chỉ có `"repo": "huyictc-source/ictc-studio-pro"`, để trống `manifestUrl` và `githubToken`.
   - **Hệ quả**: `updater.cjs` gọi `https://api.github.com/repos/huyictc-source/ictc-studio-pro/releases/latest` không có token → GitHub trả 404, khách bấm "Cập nhật" sẽ báo lỗi kết nối.
   - **Cách sửa**: Tạo một trang/tệp `manifest.json` công khai (ví dụ trên Cloudflare R2 / Netlify / GitHub Public Release mirror) và điền URL vào `manifestUrl`, hoặc tách riêng 1 repo Public chỉ chứa file Release `.exe`.

3. **Thay đổi chưa commit & chưa đồng bộ vào bộ cài (`looksDrivePack`)**
   - **Bằng chứng**: `git status` có 4 tệp chưa commit (`looksDrivePack.json` 840 KB = **1.212 bộ màu**, `looksDrivePack.ts`, `looks.ts`, `LooksPanel.tsx`). Trong đó phát hiện **55 bộ màu có thông số cực đoan** (`highlights < -50`, `whites < -50` hoặc `|exposure| > 0.5`) có nguy cơ làm ảnh xám/bạc tương tự lỗi cũ.
   - **Hệ quả**: Bản EXE v4.0.0 đã build chưa khớp mã nguồn hiện tại; nhúng thẳng 840 KB JSON vào bundle chính sẽ làm JS chính phình từ ~935 KB lên >1.7 MB.
   - **Cách sửa**: Chuẩn hóa 55 bộ màu cực đoan (hoặc lọc bỏ), chuyển `looksDrivePack.json` sang tải lười (`dynamic import()`) để không làm chậm khởi động, rồi commit và build lại.

---

### Mức P1 — Ảnh hưởng trực tiếp đến chất lượng ảnh & trải nghiệm Studio

4. **Rủi ro lộ đường nối ô (Tile Seams) khi xuất ảnh >16MP có Vignette hoặc Power Window**
   - **Bằng chứng**: `Ma-nguon/src/lib/export.ts:154-209` (`renderTiled16F`) truyền `cropOverride: subCrop` vào `tileRenderer.render()`. Trong shader `finish.frag.ts:242` (`vignette`) và `adjustments.frag.ts` (`PowerWindow`), tọa độ `v_uv` được tính trên **từng ô 2048×2048** thay vì toàn khung ảnh.
   - **Cách sửa**: Truyền thêm uniform `u_tileRect (offsetX, offsetY, scaleX, scaleY)` để chuyển `v_uv` về tọa độ toàn ảnh trước khi tính `vignette`, `grain` và `PowerWindow`; hoặc chỉ dùng `renderTiled16F` khi không có Vignette/PowerWindow.

5. **9 hộp thoại công cụ vẫn ghi đè ảnh bằng PNG (`openFile`) làm mất lịch sử Undo & Crop**
   - **Bằng chứng**: `AiUpscaleDialog.tsx:83`, `BodyShapeDialog.tsx:111`, `BokehDialog.tsx:109`, `IdPhotoDialog.tsx:208`, `OverlayDialog.tsx:91`, `RelightDialog.tsx:99`, `RetouchDialog.tsx:133`, `SharpQualityDialog.tsx:93`, `SkyReplaceDialog.tsx:117`.
   - **Cách sửa**: Mở rộng mô hình lớp không phá hủy (như `Edit.faceRetouch`) hoặc lưu ảnh trước/sau vào `history` dạng snapshot bitmap có giới hạn để `Ctrl+Z` luôn hoạt động nhất quán trên mọi công cụ.

6. **`LooksPanel.tsx`: `baseEditRef` có thể bị lệch nếu người dùng chỉnh slider tay xen giữa 2 lần đổi preset**
   - **Bằng chứng**: `Ma-nguon/src/components/LooksPanel.tsx:175-184`. Khi người dùng chọn preset A → chỉnh thêm thanh `Exposure` bên bảng phải → chọn preset B, `baseEditRef` vẫn là trạng thái trước khi chọn A nên phần `Exposure` chỉnh tay sẽ bị mất.
   - **Cách sửa**: Tách `activeLookId` + `activeLookAmount` vào `Edit` (lớp 5 độc lập), hoặc reset `baseEditRef` khi phát hiện `edit` thay đổi từ nguồn ngoài `LooksPanel`.

7. **`blendLook()` chưa kẹp biên (clamp) các thanh trượt theo `ADJUSTMENT_SPECS`**
   - **Bằng chứng**: `Ma-nguon/src/types/looks.ts:1836-1842`. Khi cộng `baseAdj[k] + delta`, giá trị có thể vượt quá `min/max` của thanh trượt (ví dụ `contrast > 100` hoặc `exposure > 5`).
   - **Cách sửa**: Clamp theo `ADJUSTMENT_SPECS` ngay trong `blendLook()`.

---

### Mức P2 — Hoàn thiện nhỏ & Tối ưu thương mại

8. **Fallback phiên bản cũ trong `UpdateDialog.tsx:142`**: Đang ghi `'3.3.1'` (`v{result?.currentVersion ?? '3.3.1'}`), nên cập nhật thành `'4.0.0'`.
9. **Chứng chỉ ký số Windows (Code Signing)**: Hiện `"signExecutable": false` để giữ icon `rcedit`, nên máy khách mới tải về sẽ gặp cảnh báo Windows SmartScreen cho đến khi ký chứng chỉ OV/EV.
10. **Kiểm định trực quan thực tế**: Bộ test 104/104 chạy trên Chromium/SwiftShader đảm bảo đúng toán học pipeline, nhưng vẫn cần kiểm tra mù trên 10–20 ảnh cưới/chân dung/ngược sáng thật ở zoom 100%–200% trên màn hình hiệu chuẩn.

---

## 3. Đề xuất kế hoạch xử lý nhanh (`v4.0.1` Hotfix)
Nếu triển khai ngay bản vá **`v4.0.1`**, chỉ cần tập trung 5 điểm có tác động lớn nhất:
1. Bật `"requireActivation": true` trong `electron/license-config.json` để khóa dùng thử 7 ngày hoạt động thật.
2. Sửa `u_tileRect` (hoặc điều kiện fallback an toàn) trong `renderTiled16F` để xuất ảnh >16MP không bao giờ bị vệt nối ô khi có Vignette/Window.
3. Clamp đầu ra `blendLook()` theo `ADJUSTMENT_SPECS` + cập nhật fallback `'4.0.0'` trong `UpdateDialog.tsx`.
4. Chuẩn hóa 55 bộ màu cực đoan trong `looksDrivePack.json` + tách `dynamic import()` để không làm nặng thời gian mở app.
5. Chạy lại toàn bộ test, đóng gói & phát hành **`v4.0.1`**.
