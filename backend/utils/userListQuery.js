import mongoose from 'mongoose';
import { parseListQuery } from './listQuery.js';

const statuses = new Set(['active', 'locked']);

export function parseUserListQuery(query) {
  const parsed = parseListQuery(query, {
    searchFields: ['fullName', 'email'],
    sortFields: ['fullName', 'email', 'createdAt', 'lastLoginAt'],
    defaultSort: '-createdAt',
  });

  const { status, roleId } = query;
  const { filter, details } = parsed;
  filter.status = { $ne: 'deleted' };
  if (status !== undefined) {
    if (statuses.has(status)) filter.status = status;
    else details.push({ field: 'status', issue: 'INVALID_VALUE', message: 'Trạng thái phải là active hoặc locked.' });
  }
  if (roleId !== undefined) {
    if (typeof roleId === 'string' && mongoose.isObjectIdOrHexString(roleId)) filter.roles = roleId;
    else details.push({ field: 'roleId', issue: 'INVALID_VALUE', message: 'Mã vai trò phải là ObjectId hợp lệ.' });
  }
  return parsed;
}
