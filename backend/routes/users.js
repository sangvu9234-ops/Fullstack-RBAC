import { Router } from 'express';
import mongoose from 'mongoose';
import { requirePermission } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { sendError } from '../utils/http.js';
import { userView } from '../utils/userView.js';
import { parseUserListQuery } from '../utils/userListQuery.js';

const roleSummary = { path: 'roles', select: 'code name' };

export function createUsersRouter(authenticate) {
  const router = Router();
  const canReadUsers = requirePermission('users:read');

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

  return router;
}

function userNotFound(response) {
  return sendError(response, 404, 'USER_NOT_FOUND', 'Không tìm thấy người dùng.');
}
