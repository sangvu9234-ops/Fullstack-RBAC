import { Router } from 'express';
import mongoose from 'mongoose';
import { requirePermission } from '../middleware/auth.js';
import { Role } from '../models/Role.js';
import { User } from '../models/User.js';
import { sendError } from '../utils/http.js';
import { parseListQuery } from '../utils/listQuery.js';
import { permissionList, readPermissionCodes } from '../utils/permissions.js';
import { parseRoleInput } from '../utils/roleInput.js';
import { withRoleMembership } from '../utils/roleMembership.js';
import { listRoleViews, roleView, roleWithUserCount } from '../utils/roleView.js';

export function createRolesRouter(authenticate) {
  const router = Router();
  const canReadRoles = requirePermission('roles:read');

  router.get('/', authenticate, canReadRoles, listRoles);
  router.get('/:roleId', authenticate, canReadRoles, getRole);
  router.get('/:roleId/permissions', authenticate, canReadRoles, getRolePermissions);
  router.post('/', authenticate, requirePermission('roles:create'), createRole);
  const canUpdateRoles = requirePermission('roles:update');
  router.patch('/:roleId', authenticate, canUpdateRoles, patchRole);
  router.put('/:roleId/permissions', authenticate, canUpdateRoles, replacePermissions);
  router.delete('/:roleId', authenticate, requirePermission('roles:delete'), deleteRole);

  return router;
}

async function listRoles(request, response) {
  const { details, filter, sort, page, limit, offset } = parseListQuery(request.query, {
    searchFields: ['name', 'code'],
    sortFields: ['name', 'code', 'createdAt'],
    defaultSort: 'name',
  });

  if (details.length) {
    return sendError(response, 400, 'INVALID_QUERY_PARAMETER', 'Tham số truy vấn không hợp lệ.', details);
  }

  const [roles, totalItems] = await Promise.all([
    Role.find(filter).sort(sort).skip(offset).limit(limit).lean(),
    Role.countDocuments(filter),
  ]);
  return response.json({
    data: await listRoleViews(roles),
    meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
  });
}

async function getRole(request, response) {
  const { roleId } = request.params;
  if (!mongoose.isObjectIdOrHexString(roleId)) return roleNotFound(response);

  const role = await Role.findById(roleId).lean();
  if (!role) return roleNotFound(response);
  return response.json(await roleWithUserCount(role));
}

async function getRolePermissions(request, response) {
  const { roleId } = request.params;
  if (!mongoose.isObjectIdOrHexString(roleId)) return roleNotFound(response);

  const role = await Role.findById(roleId).select('permissions').lean();
  if (!role) return roleNotFound(response);
  return response.json(await permissionList({ code: { $in: role.permissions } }));
}

async function createRole(request, response) {
  const { details, role } = await parseRoleInput(request.body, { create: true });
  if (details.length) return invalidBody(response, details);

  const { permissions = [] } = request.body;
  const result = await readPermissionCodes(permissions);
  if (result.error) {
    return sendError(response, 400, result.error, 'Danh sách quyền không hợp lệ.', result.details);
  }
  if (result.codes.some((code) => !request.permissions.has(code))) {
    return sendError(response, 403, 'PRIVILEGE_ESCALATION', 'Không thể cấp quyền mà bạn không có.');
  }

  role.permissions = result.codes;
  try {
    await role.save();
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.code) {
      return sendError(response, 409, 'ROLE_CODE_EXISTS', 'Mã vai trò đã tồn tại.');
    }
    throw error;
  }

  return response.location('/api/v1/roles/' + role.id).status(201).json(roleView(role, 0));
}

async function patchRole(request, response) {
  const { roleId } = request.params;
  if (!mongoose.isObjectIdOrHexString(roleId)) return roleNotFound(response);

  const { details, changes } = await parseRoleInput(request.body);
  if (details.length) return invalidBody(response, details);

  const role = Object.keys(changes).length
    ? await Role.findByIdAndUpdate(roleId, { $set: changes }, { returnDocument: 'after', runValidators: true }).lean()
    : await Role.findById(roleId).lean();
  if (!role) return roleNotFound(response);
  return response.json(await roleWithUserCount(role));
}

async function replacePermissions(request, response) {
  const { roleId } = request.params;
  if (!mongoose.isObjectIdOrHexString(roleId)) return roleNotFound(response);

  const role = await Role.findById(roleId).select('isSystem').lean();
  if (!role) return roleNotFound(response);
  if (role.isSystem) return systemRoleProtected(response);

  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return invalidBody(response, [{ field: 'body', issue: 'INVALID_TYPE', message: 'Body phải là đối tượng JSON.' }]);
  }
  const unexpected = Object.keys(body).filter((field) => field !== 'permissions');
  if (unexpected.length) {
    return invalidBody(response, unexpected.map((field) => ({
      field, issue: 'FIELD_NOT_ALLOWED', message: 'Trường không được phép.',
    })));
  }

  const result = await readPermissionCodes(body.permissions);
  if (result.error) {
    return sendError(response, 400, result.error, 'Danh sách quyền không hợp lệ.', result.details);
  }

  // Quyền người gọi không có phải hiện diện ở cả hai bộ quyền hoặc ở cả hai đều vắng.
  const retained = result.codes.filter((code) => !request.permissions.has(code));
  const allowedBeforeUpdate = [...new Set([...result.codes, ...request.permissions])];
  const filter = {
    _id: roleId,
    isSystem: false,
    $expr: { $setIsSubset: [{ $ifNull: ['$permissions', []] }, { $literal: allowedBeforeUpdate }] },
  };
  if (retained.length) filter.permissions = { $all: retained };

  const updated = await Role.findOneAndUpdate(filter, { $set: { permissions: result.codes } }, {
    returnDocument: 'after', runValidators: true,
  }).lean();
  if (!updated) {
    if (!(await Role.exists({ _id: roleId }))) return roleNotFound(response);
    return sendError(response, 403, 'PRIVILEGE_ESCALATION', 'Không thể thêm hoặc gỡ quyền mà bạn không có.');
  }

  return response.json(await roleWithUserCount(updated));
}

async function deleteRole(request, response) {
  const { roleId } = request.params;
  if (!mongoose.isObjectIdOrHexString(roleId)) return roleNotFound(response);

  const role = await Role.findById(roleId).select('isSystem').lean();
  if (!role) return roleNotFound(response);
  if (role.isSystem) return systemRoleProtected(response);

  const assigned = { roles: role._id, status: { $ne: 'deleted' } };
  if (await User.exists(assigned)) return roleInUse(response);

  const outcome = await withRoleMembership([role], async ([current], session) => {
    if (!current) return 'notFound';
    if (await User.exists(assigned).session(session)) return 'inUse';
    await Role.deleteOne({ _id: current._id }, { session });
    return 'deleted';
  });

  if (outcome === 'notFound') return roleNotFound(response);
  if (outcome === 'inUse') return roleInUse(response);
  return response.status(204).end();
}

function systemRoleProtected(response) {
  return sendError(response, 409, 'SYSTEM_ROLE_PROTECTED', 'Không thể xóa hoặc thay bộ quyền của vai trò hệ thống.');
}

function roleInUse(response) {
  return sendError(response, 409, 'ROLE_IN_USE', 'Vai trò đang được gán cho người dùng.');
}

function roleNotFound(response) {
  return sendError(response, 404, 'ROLE_NOT_FOUND', 'Không tìm thấy vai trò.');
}

function invalidBody(response, details) {
  return sendError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', details);
}
