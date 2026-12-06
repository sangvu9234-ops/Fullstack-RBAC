import mongoose from 'mongoose';
import { Role } from '../models/Role.js';

export class RoleTransactionUnavailable extends Error {
  constructor() {
    super('Cần MongoDB Atlas hoặc replica set để thay đổi việc sử dụng vai trò tùy chỉnh.');
  }
}

export async function withRoleMembership(roles, operation) {
  const custom = roles.filter((role) => !role.isSystem);
  if (custom.length === 0) return operation(roles);

  try {
    return await mongoose.connection.transaction(async (session) => {
      const currentById = new Map();
      // Gán và xóa cùng ghi vào bản ghi vai trò trước khi đọc hoặc sửa người dùng.
      // Giữ thứ tự khóa thống nhất khi một thao tác gán nhiều vai trò.
      for (const id of custom.map((role) => String(role._id)).sort()) {
        const role = await Role.findOneAndUpdate(
          { _id: id, isSystem: false },
          { $inc: { membershipRevision: 1 } },
          { returnDocument: 'after', session, timestamps: false },
        ).lean();
        if (role) currentById.set(id, role);
      }

      const current = roles.map((role) => {
        return role.isSystem ? role : currentById.get(String(role._id));
      }).filter(Boolean);
      return operation(current, session);
    });
  } catch (error) {
    if (error.code === 20 && /transaction numbers are only allowed/i.test(error.message)) {
      throw new RoleTransactionUnavailable();
    }
    throw error;
  }
}
