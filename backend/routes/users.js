import bcrypt from 'bcryptjs';
import { Router } from 'express';
import mongoose from 'mongoose';
import { requirePermission } from '../middleware/auth.js';
import { Role } from '../models/Role.js';
import { User } from '../models/User.js';
import { sendError } from '../utils/http.js';
import { withRoleMembership } from '../utils/roleMembership.js';
import { parseUserPatch } from '../utils/userPatch.js';
import { updateVisibleUser, updateVisibleUserRole } from '../utils/userStatus.js';
import { parseNewUser } from '../utils/newUser.js';
import { roleSummaryView, userView } from '../utils/userView.js';
import { parseUserListQuery } from '../utils/userListQuery.js';

const roleSummary = { path: 'roles', select: 'code name' };

export function createUsersRouter(authenticate) {
  const router = Router();
  const canReadUsers = requirePermission('users:read');
  const canAssignRoles = requirePermission('roles:assign');

  router.get('/', authenticate, canReadUsers, async (request, response) => {
    const { details, filter, sort, page, limit, offset } = parseUserListQuery(request.query);
    if (details.length) {
      return sendError(response, 400, 'INVALID_QUERY_PARAMETER', 'Tham số truy vấn không hợp lệ.', details);
    }

    const [users, totalItems] = await Promise.all([
      User.find(filter).sort(sort).skip(offset).limit(limit).populate(roleSummary).lean(),
      User.countDocuments(filter),
    ]);

    return response.json({
      data: users.map(userView),
      meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
    });
  });

  router.get('/:userId', authenticate, canReadUsers, async (request, response) => {
    const { userId } = request.params;
    if (!mongoose.isObjectIdOrHexString(userId)) return userNotFound(response);

    const user = await User.findOne({ _id: userId, status: { $ne: 'deleted' } })
      .populate(roleSummary)
      .lean();

    if (!user) return userNotFound(response);
    return response.json(userView(user));
  });

  router.get('/:userId/roles', authenticate, canReadUsers, listUserRoles);
  router.put('/:userId/roles/:roleId', authenticate, canAssignRoles, changeUserRole);
  router.delete('/:userId/roles/:roleId', authenticate, canAssignRoles, changeUserRole);

  router.post('/', authenticate, requirePermission('users:create'), createUser);
  router.patch('/:userId', authenticate, requirePermission('users:update'), patchUser);
  router.delete('/:userId', authenticate, requirePermission('users:delete'), deleteUser);

  return router;
}

async function listUserRoles(request, response) {
  const { userId } = request.params;
  if (!mongoose.isObjectIdOrHexString(userId)) return userNotFound(response);

  const user = await User.findOne({ _id: userId, status: { $ne: 'deleted' } })
    .select('roles').populate(roleSummary).lean();
  if (!user) return userNotFound(response);

  const data = user.roles.map(roleSummaryView);
  return response.json({ data, meta: { totalItems: data.length } });
}

async function changeUserRole(request, response) {
  const { userId, roleId } = request.params;
  if (!mongoose.isObjectIdOrHexString(userId)) return userNotFound(response);
  if (!mongoose.isObjectIdOrHexString(roleId)) return roleNotFound(response);
  if (!(await User.exists({ _id: userId, status: { $ne: 'deleted' } }))) {
    return userNotFound(response);
  }

  const remove = request.method === 'DELETE';
  if (remove && request.user._id.equals(userId)) {
    return sendError(response, 403, 'SELF_ACTION_FORBIDDEN', 'Không thể tự gỡ vai trò của mình.');
  }

  const role = await Role.findById(roleId).select('code isSystem permissions').lean();
  if (!role) return roleNotFound(response);
  if (exceedsPermissions([role], request.permissions)) return privilegeEscalation(response);

  const result = await withRoleMembership([role], async ([current], session) => {
    if (!current) return { missingRole: true };
    if (exceedsPermissions([current], request.permissions)) return { exceedsPermissions: true };
    return updateVisibleUserRole(userId, current, remove, session);
  });
  if (result.missingRole) return roleNotFound(response);
  if (result.exceedsPermissions) return privilegeEscalation(response);
  if (!result.user) return updateFailure(response, result);
  return response.status(204).end();
}

function exceedsPermissions(roles, actorPermissions) {
  return roles.some((role) => role.permissions.some((permission) => !actorPermissions.has(permission)));
}

function privilegeEscalation(response) {
  return sendError(response, 403, 'PRIVILEGE_ESCALATION', 'Không thể thay đổi vai trò vượt quá quyền hiện tại.');
}

function selectedRoleNotFound(response) {
  return sendError(response, 400, 'ROLE_NOT_FOUND', 'Có vai trò không tồn tại trong roleIds.');
}

function roleNotFound(response) {
  return sendError(response, 404, 'ROLE_NOT_FOUND', 'Không tìm thấy vai trò.');
}

async function createUser(request, response) {
  const { details, user, password, roleIds } = await parseNewUser(request.body);
  if (details.length) {
    return sendError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', details);
  }

  const hasExplicitRoles = roleIds.length > 0;
  if (hasExplicitRoles && !request.permissions.has('roles:assign')) {
    return sendError(response, 403, 'FORBIDDEN', 'Cần quyền roles:assign để chọn vai trò.');
  }

  const roleFilter = hasExplicitRoles ? { _id: { $in: roleIds } } : { code: 'member' };
  const roles = await Role.find(roleFilter).select('code name isSystem permissions').lean();
  if (hasExplicitRoles && roles.length !== roleIds.length) return selectedRoleNotFound(response);
  if (roles.length === 0) {
    return sendError(response, 503, 'SERVICE_UNAVAILABLE', 'Vai trò mặc định member chưa được khởi tạo.');
  }
  if (exceedsPermissions(roles, request.permissions)) return privilegeEscalation(response);
  if (await User.exists({ email: user.email })) return emailAlreadyExists(response);

  const passwordHash = await bcrypt.hash(password, 12);
  let result;
  try {
    result = await withRoleMembership(roles, async (currentRoles, session) => {
      if (currentRoles.length !== roles.length) return { missingRole: true };
      if (exceedsPermissions(currentRoles, request.permissions)) return { exceedsPermissions: true };

      const created = new User({
        email: user.email, fullName: user.fullName, phone: user.phone, passwordHash,
        roles: currentRoles.map((role) => role._id),
      });
      await created.save({ session });
      return { id: created.id, data: userView({ ...created.toObject(), roles: currentRoles }) };
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email) return emailAlreadyExists(response);
    throw error;
  }

  if (result.missingRole) return selectedRoleNotFound(response);
  if (result.exceedsPermissions) return privilegeEscalation(response);
  return response.location('/api/v1/users/' + result.id).status(201).json(result.data);
}

async function patchUser(request, response) {
  const { userId } = request.params;
  if (!mongoose.isObjectIdOrHexString(userId)) return userNotFound(response);

  const { details, changes } = await parseUserPatch(request.body);
  if (details.length) {
    return sendError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', details);
  }
  if (changes.status === 'locked' && request.user._id.equals(userId)) {
    return sendError(response, 403, 'SELF_ACTION_FORBIDDEN', 'Không thể tự khóa tài khoản.');
  }

  let result;
  try {
    result = await updateVisibleUser(userId, changes);
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email) return emailAlreadyExists(response);
    throw error;
  }

  if (!result.user) return updateFailure(response, result);
  await result.user.populate(roleSummary);
  return response.json(userView(result.user));
}

async function deleteUser(request, response) {
  const { userId } = request.params;
  if (!mongoose.isObjectIdOrHexString(userId)) return userNotFound(response);
  if (request.user._id.equals(userId)) {
    return sendError(response, 403, 'SELF_ACTION_FORBIDDEN', 'Không thể tự xóa tài khoản.');
  }

  const result = await updateVisibleUser(userId, { status: 'deleted' });
  if (!result.user) return updateFailure(response, result);
  return response.status(204).end();
}

function updateFailure(response, result) {
  if (result.lastAdmin) {
    return sendError(response, 409, 'LAST_SUPER_ADMIN', 'Phải còn ít nhất một super-admin đang hoạt động.');
  }
  if (result.protectionUnavailable) {
    return sendError(response, 503, 'SERVICE_UNAVAILABLE', 'Chưa thể bảo vệ super-admin khi cập nhật.');
  }
  return userNotFound(response);
}

function emailAlreadyExists(response) {
  return sendError(response, 409, 'EMAIL_ALREADY_EXISTS', 'Email đã tồn tại.');
}

function userNotFound(response) {
  return sendError(response, 404, 'USER_NOT_FOUND', 'Không tìm thấy người dùng.');
}
