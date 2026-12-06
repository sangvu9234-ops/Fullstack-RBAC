import mongoose from 'mongoose';
import { validateUserProfile } from './userProfile.js';
import { isStrongPassword } from './password.js';

const allowedFields = new Set(['email', 'fullName', 'phone', 'password', 'roleIds']);

export async function parseNewUser(body) {
  const details = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { details: [{ field: 'body', issue: 'INVALID_VALUE', message: 'Body phải là đối tượng JSON.' }] };
  }

  function invalid(field, issue, message) {
    details.push({ field, issue, message });
  }

  for (const field of Object.keys(body)) {
    if (!allowedFields.has(field)) invalid(field, 'FIELD_NOT_ALLOWED', 'Trường không được phép.');
  }

  const { email, fullName, phone, password, roleIds = [] } = body;
  const profile = {};

  for (const [field, value] of Object.entries({ email, fullName, phone })) {
    if ((value == null && field === 'phone') || typeof value === 'string') {
      profile[field] = value;
    } else if (value == null) {
      invalid(field, 'REQUIRED', 'Trường này là bắt buộc.');
    } else {
      invalid(field, 'INVALID_VALUE', 'Giá trị phải là chuỗi.');
    }
  }

  const user = await validateUserProfile(profile, details);

  if (password == null || password === '') {
    invalid('password', 'REQUIRED', 'Mật khẩu là bắt buộc.');
  } else if (!isStrongPassword(password)) {
    invalid('password', 'WEAK_PASSWORD',
      'Mật khẩu phải có ít nhất 8 ký tự, gồm chữ hoa, chữ số và ký tự đặc biệt, tối đa 72 byte.');
  }

  if (!Array.isArray(roleIds) || roleIds.some((id) => typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id))) {
    invalid('roleIds', 'INVALID_VALUE', 'roleIds phải là mảng ObjectId hợp lệ.');
  }

  if (details.length) return { details };
  return { details, user, password, roleIds: [...new Set(roleIds.map((id) => id.toLowerCase()))] };
}
