import mongoose from 'mongoose';
import { Role } from '../models/Role.js';

export async function parseRoleInput(body, { create = false } = {}) {
  const details = [];
  const fields = create ? ['code', 'name', 'description', 'permissions'] : ['name', 'description'];
  const values = {};

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { details: [{ field: 'body', issue: 'INVALID_TYPE', message: 'Body phải là đối tượng JSON.' }] };
  }

  for (const [field, value] of Object.entries(body)) {
    if (!fields.includes(field)) {
      details.push({ field, issue: 'FIELD_NOT_ALLOWED', message: 'Trường không được phép.' });
    } else if (field !== 'permissions') {
      if (typeof value === 'string') values[field] = value;
      else details.push({ field, issue: 'INVALID_TYPE', message: 'Giá trị phải là chuỗi.' });
    }
  }

  const role = new Role(values);
  if (!details.length && (create || Object.keys(values).length > 0)) {
    try {
      await role.validate(create ? ['code', 'name', 'description'] : Object.keys(values));
    } catch (error) {
      if (!(error instanceof mongoose.Error.ValidationError)) throw error;
      for (const [field, failure] of Object.entries(error.errors)) {
        const required = failure.kind === 'required';
        details.push({
          field,
          issue: required ? 'REQUIRED' : 'INVALID_VALUE',
          message: required ? 'Trường này là bắt buộc.' : 'Giá trị không đúng định dạng hoặc độ dài.',
        });
      }
    }
  }

  const changes = Object.fromEntries(Object.keys(values).map((field) => [field, role[field]]));
  return { details, changes, role };
}
