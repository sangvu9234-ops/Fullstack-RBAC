import { User } from '../models/User.js';

export function roleView(role, userCount) {
  const createdAt = role.createdAt ?? role._id.getTimestamp();
  return {
    id: String(role._id),
    code: role.code,
    name: role.name,
    description: role.description ?? '',
    isSystem: role.isSystem,
    permissions: role.permissions,
    userCount,
    createdAt,
    updatedAt: role.updatedAt ?? createdAt,
  };
}

export async function listRoleViews(roles) {
  if (roles.length === 0) return [];
  const ids = roles.map((role) => role._id);
  const counts = await User.aggregate([
    { $match: { status: { $ne: 'deleted' }, roles: { $in: ids } } },
    { $project: { roles: { $setIntersection: ['$roles', ids] } } },
    { $unwind: '$roles' },
    { $group: { _id: '$roles', count: { $sum: 1 } } },
  ]);
  const byRole = new Map(counts.map(({ _id, count }) => [String(_id), count]));
  return roles.map((role) => roleView(role, byRole.get(String(role._id)) ?? 0));
}

export async function roleWithUserCount(role) {
  const count = await User.countDocuments({ roles: role._id, status: { $ne: 'deleted' } });
  return roleView(role, count);
}
