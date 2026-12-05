export const permissions = [
  ['users:read', 'Xem danh sách và chi tiết người dùng'],
  ['users:create', 'Tạo người dùng'],
  ['users:update', 'Sửa thông tin, khóa và mở khóa người dùng'],
  ['users:delete', 'Xóa người dùng'],
  ['roles:read', 'Xem vai trò và quyền của vai trò'],
  ['roles:create', 'Tạo vai trò'],
  ['roles:update', 'Sửa vai trò và bộ quyền'],
  ['roles:delete', 'Xóa vai trò'],
  ['roles:assign', 'Gán hoặc gỡ vai trò'],
  ['permissions:read', 'Xem danh mục quyền'],
].map(([code, description]) => {
  const [resource, action] = code.split(':');
  return { code, resource, action, description };
});

export const permissionCodes = permissions.map(({ code }) => code);

export const systemRoles = [
  {
    code: 'super-admin',
    name: 'Quản trị viên tối cao',
    permissions: permissionCodes,
  },
  {
    code: 'user-manager',
    name: 'Quản lý người dùng',
    permissions: ['users:read', 'users:create', 'users:update', 'roles:read', 'roles:assign', 'permissions:read'],
  },
  {
    code: 'auditor',
    name: 'Kiểm tra viên',
    permissions: ['users:read', 'users:update', 'permissions:read'],
  },
  { code: 'member', name: 'Thành viên', permissions: [] },
].map((role) => ({ ...role, isSystem: true }));
