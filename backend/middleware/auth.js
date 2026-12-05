import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Role } from '../models/Role.js';
import { User } from '../models/User.js';
import { sendError } from '../utils/http.js';

export function authenticate({ jwtSecret, isDatabaseReady }) {
  return async (request, response, next) => {
    response.set('Cache-Control', 'no-store');

    const match = /^Bearer\s+(\S+)$/i.exec(request.get('Authorization') ?? '');
    if (!match) {
      return sendError(response, 401, 'UNAUTHENTICATED', 'Cần gửi access token bằng Bearer.');
    }
    if (!jwtSecret) return serviceUnavailable(response);

    let payload;
    try {
      payload = jwt.verify(match[1], jwtSecret, { algorithms: ['HS256'] });
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        return sendError(response, 401, 'TOKEN_EXPIRED', 'Access token đã hết hạn. Vui lòng đăng nhập lại.');
      }
      return sendError(response, 401, 'INVALID_TOKEN', 'Access token không hợp lệ.');
    }

    if (typeof payload?.sub !== 'string' || !mongoose.isObjectIdOrHexString(payload.sub)) {
      return sendError(response, 401, 'INVALID_TOKEN', 'Access token không hợp lệ.');
    }
    if (!isDatabaseReady()) return serviceUnavailable(response);

    const user = await User.findOne({ _id: payload.sub, status: 'active' })
      .select('email fullName phone status roles lastLoginAt createdAt updatedAt')
      .populate({ path: 'roles', model: Role, select: 'code name permissions' })
      .lean();

    if (!user) {
      return sendError(response, 401, 'INVALID_TOKEN', 'Phiên đăng nhập không còn hiệu lực.');
    }

    request.user = user;
    request.permissions = new Set(user.roles.flatMap((role) => role.permissions));
    next();
  };
}

function serviceUnavailable(response) {
  return sendError(response, 503, 'SERVICE_UNAVAILABLE', 'Dịch vụ xác thực chưa sẵn sàng.');
}

export function requirePermission(permission) {
  return (request, response, next) => {
    if (!request.permissions?.has(permission)) {
      return sendError(response, 403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.');
    }
    next();
  };
}
