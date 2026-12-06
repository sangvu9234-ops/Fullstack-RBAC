# Fullstack RBAC

Bài tập IT4409 về quản lý người dùng và phân quyền theo vai trò.

Hệ thống sẽ gồm frontend React, REST API trên Node.js/Express và MongoDB.
Người dùng có thể có nhiều vai trò. Backend xác thực người dùng bằng JWT
và kiểm tra quyền của từng thao tác dựa trên các vai trò trong cơ sở dữ liệu.

## Chạy và triển khai

Xem [hướng dẫn chạy với Docker Compose và triển khai Render/Atlas](docs/TRIEN-KHAI.md).
Cấu hình mặc định phục vụ frontend và API chung địa chỉ. Hướng dẫn cũng có cách đưa frontend lên Netlify để minh họa preflight CORS.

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
mặc định chỉ gồm danh mục quyền và vai trò.

## Tạo tài khoản và đăng nhập

1. Sao chép `backend/seed.accounts.example.json` thành `backend/seed.accounts.local.json`.
   Điền thông tin theo đề và đặt mật khẩu riêng cho từng tài khoản. Mật khẩu
   phải có ít nhất 8 ký tự, gồm chữ hoa, chữ số và ký tự đặc biệt, tối đa 72 byte.
2. Chạy `npm run seed --prefix backend -- seed.accounts.local.json`. Lệnh này
   thêm vai trò tùy chỉnh `project-reader` và các tài khoản theo tệp dữ liệu.
   Chạy lại lệnh sẽ giữ nguyên tài khoản đã có.
3. Đặt `JWT_SECRET` trong `backend/.env` bằng một chuỗi ngẫu nhiên, chẳng hạn giá trị
   do lệnh sau sinh ra: `node -p "require('node:crypto').randomBytes(32).toString('hex')"`.
   Sau đó khởi động backend.
4. Gửi `POST /api/v1/auth/tokens` với JSON gồm `grantType` bằng `password`, `email`
   và `password`. Phản hồi thành công có `tokenType`, `accessToken` và `expiresIn`.

## Giao diện đăng nhập

Sau khi cấu hình và chạy backend, mở `http://localhost:3001` và đăng nhập bằng
tài khoản đã khởi tạo. Giao diện gọi API trên cùng địa chỉ và lưu token trong
`sessionStorage` của tab. Nếu phục vụ frontend trên một origin riêng, sửa thẻ meta
`rbac-api-base` trong `frontend/index.html` và thêm origin đó vào `CORS_ORIGINS`.

## Xem hồ sơ đăng nhập

Gọi `GET /api/v1/me` với header `Authorization: Bearer <accessToken>`.
API trả thông tin tài khoản, danh sách vai trò và mảng mã quyền hiệu lực
đã sắp xếp. Backend đọc trạng thái tài khoản và quyền từ MongoDB mỗi lần gọi.
Quyền thay đổi có hiệu lực ở lần gọi kế tiếp. Tài khoản bị khóa hoặc xóa
không dùng được token đã cấp trước đó.

## Tra cứu người dùng

Hai API sau yêu cầu Bearer token và quyền `users:read`.

- `GET /api/v1/users` nhận `q`, `status`, `roleId`, `sort`, `page` và `limit`.
  Mặc định trả 10 bản ghi đầu tiên, sắp xếp mới nhất trước. Phản hồi gồm
  `data` và `meta` với tổng số bản ghi, số trang và kích thước trang.
- `GET /api/v1/users/:userId` trả chi tiết người dùng hoặc lỗi `USER_NOT_FOUND`
  khi ID sai định dạng, bản ghi không tồn tại hoặc đã bị xóa mềm.

## Tạo người dùng

`POST /api/v1/users` yêu cầu quyền `users:create`. Body nhận `email`,
`fullName`, `password` và hai trường tùy chọn `phone`, `roleIds`.
Khi không chọn vai trò, tài khoản nhận vai trò `member`. Nếu chọn vai trò,
người tạo cần quyền `roles:assign` và phải có đủ quyền của vai trò được chọn.
Tạo thành công trả mã `201` và header `Location` trỏ tới API chi tiết.

## Cập nhật và xóa mềm người dùng

- `PATCH /api/v1/users/:userId` yêu cầu quyền `users:update` và chỉ nhận
  `fullName`, `phone`, `email`, `status`. Dùng `status: "locked"` để khóa,
  `status: "active"` để mở khóa và `phone: null` để bỏ số điện thoại.
- `DELETE /api/v1/users/:userId` yêu cầu quyền `users:delete`, trả `204`
  và giữ bản ghi với trạng thái `deleted`.
- API từ chối tự khóa, tự xóa và thao tác làm mất super-admin hoạt động cuối cùng.
  Dùng MongoDB Atlas hoặc replica set để khóa hay xóa một super-admin đang hoạt động
  khi hệ thống còn quản trị viên khác. MongoDB standalone không hỗ trợ giao dịch
  cần thiết cho trường hợp này.

## Vai trò của người dùng

- `GET /api/v1/users/:userId/roles` yêu cầu `users:read` và trả danh sách vai trò.
- `PUT /api/v1/users/:userId/roles/:roleId` gán vai trò. `DELETE` trên cùng đường dẫn
  gỡ vai trò. Cả hai yêu cầu `roles:assign`, trả `204` và có thể gọi lặp lại.
- API chặn tự gỡ vai trò và chặn gán hoặc gỡ vai trò chứa quyền mà người gọi
  không có. Khi gỡ `super-admin` khỏi người dùng đang hoạt động, hệ thống
  dùng cùng cơ chế giao dịch với thao tác khóa và xóa mềm.

## Quản lý thông tin vai trò và đọc danh mục quyền

- `GET /api/v1/roles` hỗ trợ tìm kiếm theo tên hoặc mã, phân trang và sắp xếp. API
  danh sách và `GET /api/v1/roles/:roleId` trả số tài khoản chưa xóa đang giữ vai trò.
- `POST /api/v1/roles` tạo vai trò với mã duy nhất và bộ quyền thuộc danh mục.
  Người gọi chỉ có thể cấp quyền mình đang có. `PATCH /api/v1/roles/:roleId`
  chỉ sửa tên và mô tả.
- `GET /api/v1/roles/:roleId/permissions` liệt kê quyền của vai trò.
  `GET /api/v1/permissions?resource=users` lọc danh mục quyền theo tài nguyên.

## Thay bộ quyền và xóa vai trò

- `PUT /api/v1/roles/:roleId/permissions` thay toàn bộ bộ quyền của vai trò tùy chỉnh.
  Người gọi cần `roles:update` và phải có mọi quyền được thêm hoặc bớt.
- `DELETE /api/v1/roles/:roleId` cần `roles:delete` và chỉ xóa vai trò tùy chỉnh
  không còn được gán cho tài khoản đang hoạt động hoặc đang bị khóa.
- Dùng MongoDB Atlas hoặc replica set để xóa, gán và gỡ vai trò tùy chỉnh, kể cả
  khi tạo người dùng hoặc chạy seed tài khoản mẫu có `project-reader`.
  Các thao tác này dùng giao dịch để tránh xóa vai trò trong lúc có người gán nó.

## Giao diện quản lý người dùng

Tài khoản có `users:read` thấy tab Người dùng. Trang dùng API để tìm kiếm,
lọc, sắp xếp và phân trang. Các nút thêm, sửa, khóa, xóa và gán vai trò
hiển thị theo quyền từ `/me`. Khi lưu nhiều thay đổi vai trò, giao diện giữ
các thay đổi đã thành công và hiển thị lỗi theo từng vai trò.

## Giao diện quản lý vai trò

Tài khoản có `roles:read` thấy tab Vai trò. Trang hiển thị bộ quyền và số tài
khoản đang giữ từng vai trò. Các nút thêm, sửa và xóa xuất hiện theo quyền.
Hộp thoại nhóm quyền theo tài nguyên, giữ nguyên quyền hệ thống và khóa các
quyền vượt quá quyền của người đang đăng nhập.

## Kiểm thử API bằng Postman

1. Chạy backend với một cơ sở dữ liệu thử trên MongoDB Atlas hoặc replica set.
   Khởi tạo bốn tài khoản thử có vai trò `super-admin`, `user-manager`, `auditor`
   và `member`. Dùng tài khoản riêng cho mỗi vai trò.
2. Import [collection T01–T24](postman/Fullstack-RBAC.postman_collection.json)
   và [môi trường mẫu](postman/Fullstack-RBAC.local.postman_environment.json).
   Chọn môi trường vừa import. Đặt `baseUrl` nếu API không chạy ở địa chỉ mặc
   định, nhập email và mật khẩu của bốn tài khoản trong Postman, rồi đặt
   `allowTestWrites=true`. Giữ tệp môi trường trong Git ở trạng thái chưa điền mật khẩu.
3. Chọn **Run collection** và chạy cả ba thư mục theo thứ tự. Bước chuẩn bị
   đăng nhập, tạo dữ liệu có mã riêng cho từng lần chạy và lưu token trong
   biến cục bộ. T15 chỉ thu hồi quyền của một tài khoản tạm do bộ kiểm thử tạo.
4. Xem kết quả T01–T24 trong Runner. Bước cuối xóa mềm người dùng thử và xóa
   vai trò thử. Nếu dừng giữa chừng, dữ liệu thử có thể còn lại trong cơ sở
   dữ liệu. Dùng Console để xem cảnh báo khi thiếu cấu hình.

## Các mốc phát triển

1. Khởi tạo kho mã và thống nhất môi trường Node.js 24.
2. Thiết lập backend, mô hình User–Role–Permission và dữ liệu khởi tạo.
3. Xây dựng xác thực, API hồ sơ và middleware kiểm tra quyền.
4. Hoàn thiện nghiệp vụ người dùng, vai trò và giao diện quản trị.
5. Kiểm thử theo đề, triển khai và ghi lại kết quả trong báo cáo.
