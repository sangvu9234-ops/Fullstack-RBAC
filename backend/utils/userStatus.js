import mongoose from 'mongoose';
import { Role } from '../models/Role.js';
import { User } from '../models/User.js';

export async function updateVisibleUser(userId, changes) {
  const filter = { _id: userId, status: { $ne: 'deleted' } };
  if (Object.keys(changes).length === 0) return { user: await User.findOne(filter) };

  if (changes.status !== 'locked' && changes.status !== 'deleted') {
    return { user: await update(filter, changes) };
  }

  const adminRole = await Role.findOne({ code: 'super-admin' }).select('_id').lean();
  if (!adminRole) return { user: await update(filter, changes) };

  const activeAdmin = { status: 'active', roles: adminRole._id };
  const unprotected = { ...filter, $nor: [activeAdmin] };
  const user = await update(unprotected, changes);
  if (user) return { user };

  const target = await User.exists(filter);
  if (!target) return { user: null };

  try {
    return await mongoose.connection.transaction(async (session) => {
      // Mọi thao tác giảm số super-admin active phải ghi vào cùng bản ghi
      // vai trò trong giao dịch trước khi kiểm tra người dùng còn lại.
      const guard = await Role.updateOne(
        { _id: adminRole._id }, { $inc: { membershipRevision: 1 } }, { session },
      );
      if (guard.matchedCount === 0) return { protectionUnavailable: true };

      const current = await User.exists({ _id: userId, ...activeAdmin }).session(session);
      if (current && !(await User.exists({ _id: { $ne: userId }, ...activeAdmin }).session(session))) {
        return { lastAdmin: true };
      }
      return { user: await update(filter, changes, session) };
    });
  } catch (error) {
    if (error.code !== 20 || !/transaction numbers are only allowed/i.test(error.message)) throw error;

    // MongoDB standalone vẫn có thể cập nhật người dùng thường và từ chối
    // thao tác với quản trị viên duy nhất, nhưng không thể bảo vệ giao dịch.
    const ordinary = await update(unprotected, changes);
    if (ordinary) return { user: ordinary };
    if (!(await User.exists({ _id: userId, ...activeAdmin }))) return { user: null };
    if (!(await User.exists({ _id: { $ne: userId }, ...activeAdmin }))) return { lastAdmin: true };
    return { protectionUnavailable: true };
  }
}

function update(filter, changes, session) {
  return User.findOneAndUpdate(filter, { $set: changes }, {
    returnDocument: 'after',
    runValidators: true,
    session,
  });
}
