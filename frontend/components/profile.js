const { createElement: h } = window.React;

export function Profile({ user }) {
  return h('section', { className: 'card profile-card', 'aria-labelledby': 'profile-title' },
    h('h1', { id: 'profile-title' }, 'Hồ sơ của tôi'),
    h('dl', { className: 'profile-fields' },
      field('Họ tên', user.fullName),
      field('Email', user.email),
      field('Số điện thoại', user.phone || 'Chưa cập nhật')
    ),
    h('div', { className: 'profile-section' },
      h('h2', null, 'Vai trò'),
      badgeList(user.roles.map((role) => ({ key: role.id, label: role.name })), 'Chưa được gán vai trò.')
    ),
    h('div', { className: 'profile-section' },
      h('h2', null, 'Quyền hiệu lực'),
      badgeList(user.permissions.map((code) => ({ key: code, label: code })), 'Không có quyền quản trị.', true)
    )
  );
}

function field(label, value) {
  return h('div', null, h('dt', null, label), h('dd', null, value));
}

function badgeList(items, empty, useCode = false) {
  if (items.length === 0) return h('p', { className: 'muted' }, empty);
  return h('ul', { className: 'badges' }, items.map(({ key, label }) =>
    h('li', { key, className: 'badge' }, useCode ? h('code', null, label) : label)
  ));
}
