import { Router } from 'express';
import mongoose from 'mongoose';
import { requirePermission } from '../middleware/auth.js';
import { Role } from '../models/Role.js';
import { sendError } from '../utils/http.js';
import { parseListQuery } from '../utils/listQuery.js';
import { permissionList, readPermissionCodes } from '../utils/permissions.js';
import { parseRoleInput } from '../utils/roleInput.js';
import { listRoleViews, roleView, roleWithUserCount } from '../utils/roleView.js';

export function createRolesRouter(authenticate) {
  const router = Router();
  const canReadRoles = requirePermission('roles:read');

  router.get('/', authenticate, canReadRoles, listRoles);
  router.get('/:roleId', authenticate, canReadRoles, getRole);
  router.get('/:roleId/permissions', authenticate, canReadRoles, getRolePermissions);
  router.post('/', authenticate, requirePermission('roles:create'), createRole);
  router.patch('/:roleId', authenticate, requirePermission('roles:update'), patchRole);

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

function roleNotFound(response) {
  return sendError(response, 404, 'ROLE_NOT_FOUND', 'Không tìm thấy vai trò.');
}

function invalidBody(response, details) {
  return sendError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', details);
}
