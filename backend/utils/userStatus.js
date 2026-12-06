import mongoose from 'mongoose';
import { Role } from '../models/Role.js';
import { User } from '../models/User.js';

export async function updateVisibleUser(userId, changes) {
  const apply = (filter, session) => {
    if (Object.keys(changes).length === 0) return User.findOne(filter);
    return User.findOneAndUpdate(filter, { $set: changes }, {
      returnDocument: 'after', runValidators: true, session,
    });
  };

  const removesActiveStatus = changes.status === 'locked' || changes.status === 'deleted';
  const adminRole = removesActiveStatus
    ? await Role.findOne({ code: 'super-admin' }).select('_id').lean()
    : null;
  return mutateVisibleUser(userId, apply, adminRole?._id);
}

export async function updateVisibleUserRole(userId, role, remove, membershipSession) {
  const apply = async (filter, session) => {
    const roles = remove ? role._id : { $ne: role._id };
    const change = remove ? { $pull: { roles: role._id } } : { $addToSet: { roles: role._id } };
    const result = await User.updateOne({ ...filter, roles }, change, { session });
    if (result.matchedCount > 0) return true;

    // Thao tác lặp lại thành công nếu tài khoản còn tồn tại.
    return Boolean(await User.exists(filter).session(session ?? null));
  };

  if (membershipSession) {
    return { user: await apply({ _id: userId, status: { $ne: 'deleted' } }, membershipSession) };
  }

  const protectedRole = remove && role.code === 'super-admin' ? role._id : undefined;
  return mutateVisibleUser(userId, apply, protectedRole);
}

async function mutateVisibleUser(userId, apply, adminRoleId) {
  const filter = { _id: userId, status: { $ne: 'deleted' } };
  if (!adminRoleId) return { user: await apply(filter) };

  const activeAdmin = { status: 'active', roles: adminRoleId };
  const unprotected = { ...filter, $nor: [activeAdmin] };
  const user = await apply(unprotected);
  if (user) return { user };
  if (!(await User.exists(filter))) return { user: null };

  try {
    return await mongoose.connection.transaction(async (session) => {
      // Khóa, xóa mềm và gỡ super-admin cùng ghi vào bản ghi vai trò
      // trước khi kiểm tra người quản trị đang hoạt động còn lại.
      const guard = await Role.updateOne(
        { _id: adminRoleId }, { $inc: { membershipRevision: 1 } }, { session, timestamps: false },
      );
      if (guard.matchedCount === 0) return { protectionUnavailable: true };

      const current = await User.exists({ _id: userId, ...activeAdmin }).session(session);
      if (current && !(await User.exists({ _id: { $ne: userId }, ...activeAdmin }).session(session))) {
        return { lastAdmin: true };
      }
      return { user: await apply(filter, session) };
    });
  } catch (error) {
    if (error.code !== 20 || !/transaction numbers are only allowed/i.test(error.message)) throw error;

    const ordinary = await apply(unprotected);
    if (ordinary) return { user: ordinary };
    if (!(await User.exists({ _id: userId, ...activeAdmin }))) return { user: null };
    if (!(await User.exists({ _id: { $ne: userId }, ...activeAdmin }))) return { lastAdmin: true };
    return { protectionUnavailable: true };
  }
}
