import mongoose from 'mongoose';
import { User } from '../models/User.js';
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
  const profileFields = [];

  for (const [field, value] of Object.entries({ email, fullName, phone })) {
    if ((value == null && field === 'phone') || typeof value === 'string') {
      profile[field] = value;
      profileFields.push(field);
    } else if (value == null) {
      invalid(field, 'REQUIRED', 'Trường này là bắt buộc.');
    } else {
      invalid(field, 'INVALID_VALUE', 'Giá trị phải là chuỗi.');
    }
  }

  const user = new User(profile);
  try {
    await user.validate(profileFields);
  } catch (error) {
    if (!(error instanceof mongoose.Error.ValidationError)) throw error;
    for (const [field, failure] of Object.entries(error.errors)) {
      const required = failure.kind === 'required';
      invalid(field, required ? 'REQUIRED' : 'INVALID_VALUE',
        required ? 'Trường này là bắt buộc.' : 'Giá trị không đúng định dạng hoặc độ dài.');
    }
  }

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
