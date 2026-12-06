export function userView(user) {
  return {
    id: String(user._id),
    email: user.email,
    fullName: user.fullName,
    phone: user.phone ?? null,
    status: user.status,
    roles: user.roles.map(roleSummaryView),
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function roleSummaryView(role) {
  return { id: String(role._id), code: role.code, name: role.name };
}
