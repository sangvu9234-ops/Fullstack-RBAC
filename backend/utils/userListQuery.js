import mongoose from 'mongoose';

const statuses = new Set(['active', 'locked']);
const sortFields = new Set(['fullName', 'email', 'createdAt', 'lastLoginAt']);

export function parseUserListQuery(query) {
  const { q, status, roleId, sort = '-createdAt' } = query;
  const details = [];
  const filter = { status: { $ne: 'deleted' } };

  function invalid(field, message) {
    details.push({ field, issue: 'INVALID_VALUE', message });
  }

  if (q !== undefined) {
    const term = typeof q === 'string' ? q.trim() : '';
    if (term.length < 2) {
      invalid('q', 'Từ khóa cần có ít nhất 2 ký tự.');
    } else {
      const escaped = term.replace(/[.*+?^{}()|[\]\\$]/g, '\\$&');
      const match = { $regex: escaped, $options: 'i' };
      filter.$or = [{ fullName: match }, { email: match }];
    }
  }
  if (status !== undefined) {
    if (statuses.has(status)) filter.status = status;
    else invalid('status', 'Trạng thái phải là active hoặc locked.');
  }
  if (roleId !== undefined) {
    if (typeof roleId === 'string' && mongoose.isObjectIdOrHexString(roleId)) filter.roles = roleId;
    else invalid('roleId', 'Mã vai trò phải là ObjectId hợp lệ.');
  }

  const sortField = typeof sort === 'string' ? sort.replace(/^-/, '') : '';
  if (!sortFields.has(sortField)) {
    invalid('sort', 'Chỉ sắp xếp theo fullName, email, createdAt hoặc lastLoginAt.');
  }
  const direction = typeof sort === 'string' && sort.startsWith('-') ? -1 : 1;

  const page = readInteger(query.page, 1);
  const limit = readInteger(query.limit, 10);
  const offset = (page - 1) * limit;
  if (!Number.isSafeInteger(page) || page < 1) {
    invalid('page', 'Số trang phải là số nguyên dương.');
  } else if (Number.isSafeInteger(limit) && limit >= 1 && limit <= 100 && !Number.isSafeInteger(offset)) {
    invalid('page', 'Số trang vượt phạm vi hỗ trợ.');
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    invalid('limit', 'Số bản ghi mỗi trang phải từ 1 đến 100.');
  }

  return { details, filter, sort: { [sortField]: direction, _id: direction }, page, limit, offset };
}

function readInteger(value, fallback) {
  if (value === undefined) return fallback;
  return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
}
