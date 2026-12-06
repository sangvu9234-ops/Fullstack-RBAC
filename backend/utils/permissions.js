import { Permission } from '../models/Permission.js';

export async function permissionList(filter) {
  const data = await Permission.find(filter)
    .select('code resource action description -_id')
    .sort({ resource: 1, code: 1 })
    .lean();
  return { data, meta: { totalItems: data.length } };
}

export async function readPermissionCodes(values) {
  if (!Array.isArray(values) || values.some((code) => typeof code !== 'string')) {
    return {
      error: 'VALIDATION_ERROR',
      details: [{ field: 'permissions', issue: 'INVALID_TYPE', message: 'permissions phải là mảng mã quyền.' }],
    };
  }

  const codes = [...new Set(values)];
  if (codes.length === 0) return { codes };
  const known = await Permission.find({ code: { $in: codes } }).select('code -_id').lean();
  const knownCodes = new Set(known.map(({ code }) => code));
  const unknown = codes.filter((code) => !knownCodes.has(code));
  if (unknown.length) {
    return {
      error: 'PERMISSION_NOT_FOUND',
      details: unknown.map((code) => ({
        field: 'permissions', issue: 'NOT_FOUND', message: `Quyền "${code}" không tồn tại.`,
      })),
    };
  }
  return { codes };
}
