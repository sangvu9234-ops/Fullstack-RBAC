# Fullstack RBAC

Bài tập IT4409 về quản lý người dùng và phân quyền theo vai trò.

Hệ thống sẽ gồm frontend React, REST API trên Node.js/Express và MongoDB.
Người dùng có thể có nhiều vai trò. Backend xác thực người dùng bằng JWT
và kiểm tra quyền của từng thao tác dựa trên các vai trò trong cơ sở dữ liệu.

## Chạy backend

Cài Node.js 24 và chạy từ thư mục gốc:

```sh
npm ci --prefix backend
npm start --prefix backend
```

Backend chạy trên cổng 3001 theo mặc định. Sao chép `backend/.env.example`
thành `backend/.env` và điền `MONGODB_URI` để kết nối MongoDB.
`CORS_ORIGINS` nhận danh sách origin frontend, phân cách bằng dấu phẩy.

- `GET /healthz` trả 200 khi tiến trình HTTP hoạt động.
- `GET /readyz` trả 200 khi đã kết nối MongoDB và 503 khi chưa kết nối.
- Các API nghiệp vụ sẽ dùng tiền tố `/api/v1`.

## Khởi tạo danh mục RBAC

Sau khi đặt `MONGODB_URI`, chạy `npm run seed --prefix backend` từ thư mục gốc.
Lệnh thêm 10 mã quyền và bốn vai trò hệ thống `super-admin`, `user-manager`,
`auditor`, `member`. Có thể chạy lại để bổ sung mục còn thiếu. Dữ liệu seed
ở mốc này gồm danh mục quyền và vai trò.

## Các mốc phát triển

1. Khởi tạo kho mã và thống nhất môi trường Node.js 24.
2. Thiết lập backend, mô hình User–Role–Permission và dữ liệu khởi tạo.
3. Xây dựng xác thực, API hồ sơ và middleware kiểm tra quyền.
4. Hoàn thiện nghiệp vụ người dùng, vai trò và giao diện quản trị.
5. Kiểm thử theo đề, triển khai và ghi lại kết quả trong báo cáo.
