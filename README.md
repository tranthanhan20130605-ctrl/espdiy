# ESPDIY — ESP Firmware Hub (starter)

Website thư viện firmware công khai, có khu vực Admin đăng BIN và công cụ Flash qua Web Serial.

## 1. Yêu cầu

- Node.js 20 trở lên
- Tài khoản Supabase
- Trình duyệt Chromium trên máy tính (Chrome/Edge) để dùng Web Serial
- Bo mạch và cáp USB có truyền dữ liệu

## 2. Cài đặt local

```bash
npm install
cp .env.example .env
```

Mở `.env`, điền:
- `VITE_SUPABASE_URL`: Project URL trong Supabase
- `VITE_SUPABASE_ANON_KEY`: Publishable/anon key của project

Không bao giờ đưa `service_role` key vào website hoặc file `.env` có tiền tố `VITE_`.

Chạy:
```bash
npm run dev
```
Mở URL Vite hiển thị trong terminal.

## 3. Tạo database và bucket

1. Tạo project trên https://supabase.com
2. Mở SQL Editor.
3. Chạy toàn bộ nội dung `supabase/schema.sql`.
4. Trong Authentication, tạo tài khoản email/password của bạn.
5. Mở Table Editor > `espdiy_admins`, thêm một dòng với `user_id` là UUID của tài khoản vừa tạo.
6. Tắt public sign-up trong Authentication nếu không muốn người lạ tự tạo tài khoản.

Chỉ UUID có trong `espdiy_admins` mới có quyền upload và quản lý firmware. Không chia sẻ tài khoản Admin.

## 4. Đăng firmware đúng cách

### ESP8266
Arduino IDE thường tạo file ứng dụng `.bin` có thể được nạp ở `0x00000`, nhưng hãy kiểm tra đúng cấu hình board và chế độ build trước khi đăng.

### ESP32 / ESP32-C3 / ESP32-S3
Không mặc định coi file `sketch.ino.bin` là firmware hoàn chỉnh. Một bản build Arduino thường có nhiều file:
- `bootloader.bin` — thường tại `0x0000`
- `partitions.bin` — thường tại `0x8000`
- `boot_app0.bin` — thường tại `0xE000` (tùy cấu hình)
- `sketch.ino.bin` — thường tại `0x10000`

Các địa chỉ trên chỉ là ví dụ phổ biến, không phải cấu hình dùng cho mọi board/partition scheme. Hãy lấy địa chỉ và danh sách file từ lệnh nạp/verbose output của đúng phiên bản Arduino core và đúng board. Nếu không chắc, hãy thử trên bo mạch của chính bạn trước khi công khai.

Khi đăng firmware, thêm từng file BIN và nhập đúng địa chỉ dạng hex, ví dụ `0x10000`.

## 5. Flash

- Flash trực tiếp yêu cầu HTTPS hoặc localhost.
- Trên máy tính: dùng Chrome/Edge, cấp quyền cổng Serial, đóng Serial Monitor/Arduino IDE trước khi kết nối.
- Nếu không thấy cổng COM, kiểm tra cáp dữ liệu và driver USB-UART (CH340/CP210x).
- ESP32 có thể cần giữ BOOT khi kết nối/đưa vào chế độ nạp tùy board.
- Điện thoại Android: giao diện và tải BIN được hỗ trợ; Flash USB OTG chỉ hoạt động nếu trình duyệt/phiên bản Android cung cấp Web Serial tương thích. Không cam kết mọi điện thoại đều hỗ trợ.
- iPhone/iPad không được hỗ trợ Flash trực tiếp bằng Web Serial trong phiên bản này.

## 6. Triển khai tên miền

1. Đẩy thư mục này lên GitHub (repository private nếu muốn).
2. Kết nối repository với Vercel hoặc Netlify.
3. Build command: `npm run build`
4. Output directory: `dist`
5. Thêm `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` trong Environment Variables.
6. Thêm tên miền của bạn tại Vercel/Netlify và cập nhật DNS theo hướng dẫn của nhà cung cấp.
7. Trong Supabase Authentication > URL Configuration, thêm domain production vào Site URL và Redirect URLs.

## 7. Kiểm tra trước khi mở công khai

- Kiểm tra quyền Admin bằng một tài khoản thường: không được upload.
- Kiểm tra tải BIN và checksum trước khi đăng.
- Flash thử từng model board và đúng partition layout.
- Nên bổ sung checksum SHA-256, phiên bản bootloader/partition, và cảnh báo tương thích trước khi dùng rộng rãi.

## Phạm vi bản starter

Đây là mã nguồn khởi đầu có giao diện, Supabase CRUD/upload và luồng Flash nhiều file qua esptool-js. Bạn vẫn cần cấu hình Supabase, deploy và kiểm thử phần cứng thực tế trước khi website hoạt động công khai. Chưa có hệ thống khôi phục firmware, xác thực chữ ký số hoặc quy trình kiểm duyệt file tự động.
