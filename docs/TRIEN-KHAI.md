# Chạy và triển khai Fullstack RBAC

## Chạy local

Cài Node.js 24 và Docker Compose. Từ thư mục gốc của repo, chạy:

```powershell
docker compose up -d --wait
npm ci --prefix backend
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path backend/seed.accounts.local.json)) {
  Copy-Item backend/seed.accounts.example.json backend/seed.accounts.local.json
}
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Chỉ sao chép hai tệp mẫu khi chưa có tệp local. Cấu hình Compose chạy MongoDB replica
set một nút và chỉ mở cổng trên máy local. URI trong `backend/.env.example` phù hợp
với cấu hình này. Có thể dùng Atlas hoặc một replica set hiện hữu bằng cách đổi URI.

Điền giá trị vừa tạo vào `JWT_SECRET` trong `backend/.env`. Điền danh sách tài khoản
và mật khẩu riêng vào `backend/seed.accounts.local.json`, rồi chạy:

```powershell
npm run seed --prefix backend -- seed.accounts.local.json
npm start --prefix backend
```

Mở `http://localhost:3001`. Docker giữ dữ liệu trong volume `mongo-data` khi chạy
`docker compose down`.

## Triển khai trên Render và MongoDB Atlas

1. Tạo cluster Atlas và tài khoản database có quyền `readWrite` trên cơ sở dữ liệu
   dự án. Trong Network Access, thêm IP máy dùng để seed và dải IP outbound của
   dịch vụ Render. Dùng URI của cluster có tên database ở phần đường dẫn, ví dụ
   `it4409_rbac`.
2. Đặt URI Atlas vào `backend/.env` trên máy dùng để seed và chạy lệnh seed ở trên.
   Tạo tài khoản riêng cho người chấm theo bốn vai trò hệ thống. Dùng mật khẩu mới
   dành riêng cho các tài khoản này.
3. Trong Render Dashboard, tạo Blueprint từ repo và nhánh `main`. Render đọc
   `render.yaml`, dùng Node.js 24, cài backend qua `npm ci` và khởi động bằng
   `npm start --prefix backend`. Điền `MONGODB_URI` trong Dashboard. Render
   tự sinh `JWT_SECRET`. Không cần tạo tệp `.env` trên host.
4. Dùng URL HTTPS do Render cấp để mở giao diện. API ở cùng địa chỉ dưới
   `/api/v1`. Render dùng `/readyz` để nhận biết khi backend đã kết nối MongoDB.
   Nếu Render chưa kết nối được, đối chiếu dải IP outbound trong Dashboard với
   Network Access của Atlas rồi triển khai lại.

Blueprint chọn gói Free. Dịch vụ có thể ngủ khi không có truy cập, vì vậy lần mở
đầu tiên sau thời gian nhàn rỗi có thể lâu hơn. Cấu hình trên phục vụ frontend và
API cùng origin nên các lời gọi API thông thường không tạo preflight CORS.

## Tách frontend khi cần minh họa preflight CORS

1. Trên Render, tạo thêm **Static Site** từ cùng repo, để root directory ở thư
   mục gốc. Đặt build command `node scripts/build-frontend.mjs` và publish
   directory `dist/frontend`.
2. Ở Static Site, đặt `BACKEND_BASE_URL` thành URL HTTPS của backend, kết thúc
   bằng `/api/v1`. Biến này là địa chỉ công khai.
3. Trên Web Service, đặt `CORS_ORIGINS` bằng origin HTTPS của Static Site, không
   kèm đường dẫn hay dấu gạch chéo cuối. Nếu dùng nhiều origin, phân cách chúng
   bằng dấu phẩy. Triển khai lại dịch vụ sau khi thay đổi.
4. Mở giao diện từ Static Site. Ở cấu hình này, trình duyệt gửi preflight cho
   các lời gọi chéo origin cần kiểm tra, chẳng hạn PATCH có Bearer token.

Tài liệu tham chiếu: [Render Blueprint](https://render.com/docs/blueprint-spec),
[IP outbound của Render](https://render.com/docs/outbound-ip-addresses),
[Atlas Network Access](https://www.mongodb.com/docs/atlas/security/ip-access-list/).
