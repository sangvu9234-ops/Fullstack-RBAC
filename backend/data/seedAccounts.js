import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';

const strongPassword = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

export class SeedInputError extends Error {}

export async function prepareAccounts(path, availableRoles) {
  let records;
  try {
    records = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
  } catch {
    throw new SeedInputError('Không đọc được danh sách tài khoản JSON.');
  }
  if (!Array.isArray(records) || records.length === 0) {
    throw new SeedInputError('Tệp tài khoản phải chứa một danh sách có ít nhất một phần tử.');
  }

  const emails = new Set();
  const accounts = [];
  for (const [index, record] of records.entries()) {
    const number = index + 1;
    const { email, fullName, phone, password, roles = ['member'] } = record ?? {};
    if (typeof password !== 'string' || !strongPassword.test(password) || Buffer.byteLength(password) > 72) {
      throw new SeedInputError(`Mật khẩu tài khoản #${number} không đạt yêu cầu hoặc dài quá 72 byte.`);
    }
    if (!Array.isArray(roles) || roles.length === 0 || roles.some((role) => !availableRoles.has(role))) {
      throw new SeedInputError(`Tài khoản #${number} có vai trò không hợp lệ.`);
    }
    if (typeof email !== 'string' || typeof fullName !== 'string' || (phone != null && typeof phone !== 'string')) {
      throw new SeedInputError(`Tài khoản #${number} có trường hồ sơ sai kiểu dữ liệu.`);
    }

    const user = new User({ email, fullName, phone, passwordHash: await bcrypt.hash(password, 12) });
    try {
      await user.validate();
    } catch {
      throw new SeedInputError(`Tài khoản #${number} có thông tin hồ sơ không hợp lệ.`);
    }
    if (emails.has(user.email)) throw new SeedInputError(`Email tài khoản #${number} bị trùng.`);
    emails.add(user.email);
    accounts.push({ user, roles: [...new Set(roles)] });
  }
  return accounts;
}
