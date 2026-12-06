import { api, errorMessage } from '../api.js';
import { UserEditor } from './userEditor.js';
import { UserRoleEditor } from './userRoleEditor.js';

const { createElement: h, useEffect, useState } = window.React;
const initialQuery = { q: '', status: '', roleId: '', sort: '-createdAt', page: 1, limit: 10 };

export function UsersPage({ user, permissions, notify, refreshProfile }) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState(initialQuery);
  const [revision, setRevision] = useState(0);
  const [list, setList] = useState({ loading: true });
  const [roleList, setRoleList] = useState({ data: [], loading: true });
  const [dialog, setDialog] = useState(null);
  const [mutating, setMutating] = useState(false);
  const canReadRoles = permissions.has('roles:read');
  const canAssignRoles = canReadRoles && permissions.has('roles:assign');
  const roleId = canReadRoles ? query.roleId : '';

  function updateQuery(changes) {
    setQuery((current) => ({ ...current, page: 1, ...changes }));
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const term = search.trim();
      const q = term.length >= 2 ? term : '';
      setQuery((current) => q === current.q ? current : { ...current, q, page: 1 });
    }, 400);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const { q, status, sort, page, limit } = query;
  useEffect(() => {
    const controller = new AbortController();
    setList({ loading: true });

    async function load() {
      try {
        const params = { ...(q && { q }), ...(status && { status }), ...(roleId && { roleId }), sort, page, limit };
        const { data } = await api.get('/users', { params, signal: controller.signal });
        if (controller.signal.aborted) return;
        const last = Math.max(1, data.meta.totalPages);
        if (page > last) {
          setQuery((current) => current.page === page ? { ...current, page: last } : current);
          return;
        }
        setList({ data });
      } catch (error) {
        if (!controller.signal.aborted) setList({ error: errorMessage(error) });
      }
    }

    void load();
    return () => controller.abort();
  }, [q, status, roleId, sort, page, limit, revision]);

  useEffect(() => {
    if (!canReadRoles) return;
    const controller = new AbortController();

    async function load() {
      setRoleList((current) => ({ ...current, loading: true, error: null }));
      try {
        const data = await listRoles(controller.signal);
        if (!controller.signal.aborted) setRoleList({ data });
      } catch (error) {
        if (!controller.signal.aborted) setRoleList((current) => ({ ...current, loading: false, error: errorMessage(error) }));
      }
    }

    void load();
    return () => controller.abort();
  }, [canReadRoles, revision]);

  function reload() {
    setRevision((value) => value + 1);
  }

  function changed() {
    reload();
    if (dialog?.user?.id === user.id) void refreshProfile();
  }

  function saved(message) {
    changed();
    setDialog(null);
    notify('success', message);
  }

  function missing(message) {
    changed();
    setDialog(null);
    notify('error', message);
  }

  async function changeStatus(target, remove) {
    if (mutating) return;
    if (remove && !window.confirm('Xóa người dùng ' + target.fullName + '?')) return;

    setMutating(true);
    try {
      const path = '/users/' + target.id;
      const nextStatus = target.status === 'locked' ? 'active' : 'locked';
      if (remove) await api.delete(path);
      else await api.patch(path, { status: nextStatus });
      reload();
      notify('success', remove ? 'Đã xóa người dùng.' : nextStatus === 'active' ? 'Đã mở khóa tài khoản.' : 'Đã khóa tài khoản.');
    } catch (error) {
      if (error.response?.status === 404) reload();
      notify('error', errorMessage(error));
    } finally {
      setMutating(false);
    }
  }

  const roles = roleList.data;
  const dialogProps = { roles, permissions, onClose: () => setDialog(null), onSaved: saved, onMissing: missing };

  return h('section', { className: 'card users-card', 'aria-labelledby': 'users-title' },
    h('div', { className: 'section-heading' },
      h('h1', { id: 'users-title' }, 'Người dùng'),
      permissions.has('users:create') && h('button', {
        type: 'button', className: 'primary', onClick: () => setDialog({ type: 'create' }),
      }, '+ Thêm người dùng')
    ),
    h('div', { className: 'filters' },
      h('label', null, 'Tìm kiếm',
        h('input', {
          type: 'search', placeholder: 'Họ tên hoặc email', value: search, onChange: (event) => setSearch(event.target.value),
        })
      ),
      selectField('Trạng thái', status, [['', 'Tất cả'], ['active', 'Hoạt động'], ['locked', 'Đã khóa']],
        (value) => updateQuery({ status: value })),
      canReadRoles && selectField('Vai trò', roleId, [['', 'Tất cả'], ...roles.map((role) => [role.id, role.name])],
        (value) => updateQuery({ roleId: value }), roleList.loading || Boolean(roleList.error)),
      selectField('Sắp xếp', sort, [['-createdAt', 'Mới nhất'], ['createdAt', 'Cũ nhất'], ['fullName', 'Họ tên A–Z'],
        ['-fullName', 'Họ tên Z–A'], ['email', 'Email A–Z'], ['-lastLoginAt', 'Đăng nhập gần đây']],
      (value) => updateQuery({ sort: value }))
    ),
    canReadRoles && roleList.error && h('p', { className: 'notice error', role: 'alert' }, roleList.error),
    list.loading && h('p', { className: 'muted', role: 'status' }, 'Đang tải người dùng…'),
    list.error && h('div', null,
      h('p', { className: 'notice error', role: 'alert' }, list.error),
      h('button', { type: 'button', onClick: reload }, 'Thử lại')
    ),
    list.data && h(UserTable, {
      rows: list.data.data, meta: list.data.meta, user, permissions, canAssignRoles,
      canOpenRoles: roles.length > 0, mutating, onOpen: setDialog, onStatus: changeStatus,
    }),
    list.data && h('div', { className: 'pagination' },
      selectField('Dòng mỗi trang', limit, [5, 10, 20].map((size) => [size, String(size)]),
        (value) => updateQuery({ limit: Number(value) })),
      h('span', null, 'Tổng ', list.data.meta.totalItems, ' người dùng'),
      h('div', { className: 'actions' },
        h('button', { type: 'button', disabled: page <= 1, onClick: () => updateQuery({ page: page - 1 }) }, 'Trước'),
        h('span', null, 'Trang ', page, '/', Math.max(1, list.data.meta.totalPages)),
        h('button', {
          type: 'button', disabled: page >= list.data.meta.totalPages, onClick: () => updateQuery({ page: page + 1 }),
        }, 'Sau')
      )
    ),
    dialog?.type === 'create' && permissions.has('users:create') && h(UserEditor, dialogProps),
    dialog?.type === 'edit' && permissions.has('users:update') && h(UserEditor, { ...dialogProps, user: dialog.user }),
    dialog?.type === 'roles' && canAssignRoles && h(UserRoleEditor, {
      ...dialogProps, user: dialog.user, currentUserId: user.id, onChanged: changed,
    })
  );
}

function selectField(label, value, options, onChange, disabled = false) {
  return h('label', null, label,
    h('select', { value, disabled, onChange: (event) => onChange(event.target.value) },
      options.map(([key, name]) => h('option', { key, value: key }, name))
    )
  );
}

function UserTable({ rows, meta, user, permissions, canAssignRoles, canOpenRoles, mutating, onOpen, onStatus }) {
  const canEdit = permissions.has('users:update');
  const canDelete = permissions.has('users:delete');
  const hasActions = canEdit || canDelete || canAssignRoles;
  const columns = ['STT', 'Họ tên', 'Email', 'Vai trò', 'Trạng thái'];
  if (hasActions) columns.push('Thao tác');

  if (!rows.length) return h('p', { className: 'muted empty' }, 'Không có người dùng phù hợp.');

  return h('div', { className: 'table-scroll', tabIndex: 0, 'aria-label': 'Bảng người dùng' },
    h('table', { className: 'data-table' },
      h('thead', null, h('tr', null, columns.map((name) => h('th', { key: name, scope: 'col' }, name)))),
      h('tbody', null, rows.map((row, index) => {
        const self = row.id === user.id;
        const locked = row.status === 'locked';
        return h('tr', { key: row.id },
          h('td', null, (meta.page - 1) * meta.limit + index + 1),
          h('th', { scope: 'row' }, row.fullName, self && h('small', null, ' (bạn)')),
          h('td', null, row.email),
          h('td', null, row.roles.length
            ? h('ul', { className: 'badges' }, row.roles.map((role) => h('li', { key: role.id, className: 'badge' }, role.name)))
            : '—'),
          h('td', null, h('span', { className: locked ? 'badge warning' : 'badge' }, locked ? 'Đã khóa' : 'Hoạt động')),
          hasActions && h('td', null, h('div', { className: 'actions row-actions' },
            canEdit && h('button', { type: 'button', disabled: mutating, onClick: () => onOpen({ type: 'edit', user: row }) }, 'Sửa'),
            canAssignRoles && h('button', {
              type: 'button', disabled: mutating || !canOpenRoles, onClick: () => onOpen({ type: 'roles', user: row }),
            }, 'Vai trò'),
            canEdit && h('button', { type: 'button', disabled: self || mutating, onClick: () => onStatus(row, false) },
              locked ? 'Mở khóa' : 'Khóa'),
            canDelete && h('button', {
              type: 'button', className: 'danger', disabled: self || mutating, onClick: () => onStatus(row, true),
            }, 'Xóa')
          ))
        );
      }))
    )
  );
}

async function listRoles(signal) {
  const roles = [];
  let page = 1;
  let lastPage;
  do {
    const { data } = await api.get('/roles', { params: { page, limit: 100 }, signal });
    roles.push(...data.data);
    lastPage = data.meta.totalPages;
    page += 1;
  } while (page <= lastPage);
  return roles;
}
