# Hướng Dẫn Triển Khai Hệ Thống Quản Lý Bản Quyền & Thống Kê (Cấp độ 2)

Hệ thống cho phép bạn quản lý chính xác **ai đang dùng ICTC Studio Pro**, cấp/khóa **Mã bản quyền (`ICTC-XXXX-XXXX-XXXX`)** giới hạn số máy, và xem **máy nào đang Online trực tiếp** — chi phí **0đ/tháng** với Supabase Free Tier.

## Bước 1: Tạo cơ sở dữ liệu trên Supabase (2 phút)
1. Truy cập [supabase.com](https://supabase.com) → đăng nhập → bấm **New Project** (đặt tên `ictc-studio-admin`).
2. Vào menu **SQL Editor** → mở file `supabase-schema.sql` trong thư mục này → dán toàn bộ nội dung và bấm **Run**.
3. Vào **Project Settings → API** và lấy 3 thông số:
   - **Project URL** (ví dụ: `https://abcxyz.supabase.co`)
   - **`anon` `public` key** (dùng để gắn vào app khách hàng)
   - **`service_role` `secret` key** (CHỈ dùng cho trang quản trị của riêng bạn, tuyệt đối không đưa cho khách!)

## Bước 2: Mở Trang Quản Trị & Cấp Key
1. Mở thẳng file `dashboard.html` bằng trình duyệt Chrome/Edge trên máy của bạn.
2. Dán **Project URL** và **`service_role` key** → bấm **Kết nối & Tải dữ liệu**.
3. Tạo mã bản quyền mới cho từng khách hàng (ví dụ: *Studio Ánh Dương*, gói *Pro 2 máy*) → copy mã `ICTC-XXXX-XXXX-XXXX` gửi khách.

## Bước 3: Kết nối phần mềm ICTC Studio Pro với máy chủ của bạn
1. Mở file `Ma-nguon/electron/license-config.json` (hoặc đặt cạnh `ICTC-Studio-Pro.exe`).
2. Điền **Project URL** và **`anon` public key** vào:
```json
{
  "supabaseUrl": "https://abcxyz.supabase.co",
  "supabaseAnonKey": "eyJhbGciOi...",
  "requireActivation": false,
  "offlineGraceDays": 14
}
```
- Đặt `"requireActivation": false` nếu muốn khách dùng tự do + vẫn có thể nhập Key Pro để thống kê; đặt `true` nếu muốn bắt buộc nhập Key mới mở khóa ứng dụng.
- Build lại (`npm.cmd run build && npm.cmd run installer:windows`) để phát hành bản cài đặt đã gắn sẵn máy chủ của bạn!
