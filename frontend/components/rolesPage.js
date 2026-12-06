import { api, errorMessage } from '../api.js';
import { Pagination, selectField } from './listControls.js';
import { RoleEditor } from './roleEditor.js';

const { createElement: h, useEffect, useState } = window.React;
const initialQuery = { q: '', sort: 'name', page: 1, limit: 10 };

export function RolesPage({ permissions, notify, refreshProfile }) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState(initialQuery);
  const [revision, setRevision] = useState(0);
  const [list, setList] = useState({ loading: true });
  const [editor, setEditor] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const canCreate = permissions.has('roles:create');
  const canUpdate = permissions.has('roles:update');
  const canDelete = permissions.has('roles:delete');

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

  const { q, sort, page, limit } = query;
  useEffect(() => {
    const controller = new AbortController();
    setList({ loading: true });

    async function load() {
      try {
        const { data } = await api.get('/roles', {
          params: { ...(q && { q }), sort, page, limit },
          signal: controller.signal,
        });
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
  }, [q, sort, page, limit, revision]);

  function reload() {
    setRevision((value) => value + 1);
  }

  function saved(message) {
    setEditor(null);
    reload();
    notify('success', message);
    void refreshProfile();
  }

  function missing(message) {
    setEditor(null);
    reload();
    notify('error', message);
  }

  async function remove(role) {
    if (deleting || !window.confirm('Xóa vai trò ' + role.name + '?')) return;
    setDeleting(true);

    try {
      await api.delete('/roles/' + role.id);
      reload();
      notify('success', 'Đã xóa vai trò.');
    } catch (error) {
      if (error.response?.status === 404 || error.response?.status === 409) reload();
      notify('error', errorMessage(error));
    } finally {
      setDeleting(false);
    }
  }

  return h('section', { className: 'card roles-card', 'aria-labelledby': 'roles-title' },
    h('div', { className: 'section-heading' },
      h('h1', { id: 'roles-title' }, 'Vai trò'),
      canCreate && h('button', {
        type: 'button', className: 'primary', disabled: deleting,
        onClick: () => setEditor({ type: 'create' }),
      }, '+ Thêm vai trò')
    ),
    h('div', { className: 'filters' },
      h('label', null, 'Tìm kiếm',
        h('input', {
          type: 'search', placeholder: 'Tên hoặc mã vai trò', value: search,
          onChange: (event) => setSearch(event.target.value),
        })
      ),
      selectField('Sắp xếp', sort, [['name', 'Tên A–Z'], ['-name', 'Tên Z–A'], ['code', 'Mã A–Z'],
        ['-createdAt', 'Mới nhất'], ['createdAt', 'Cũ nhất']], (value) => updateQuery({ sort: value }))
    ),
    list.loading && h('p', { className: 'muted', role: 'status' }, 'Đang tải vai trò…'),
    list.error && h('div', null,
      h('p', { className: 'notice error', role: 'alert' }, list.error),
      h('button', { type: 'button', onClick: reload }, 'Thử lại')
    ),
    list.data && h(RoleTable, {
      rows: list.data.data, canUpdate, canDelete, deleting,
      onEdit: (role) => setEditor({ type: 'edit', role }), onDelete: remove,
    }),
    list.data && h(Pagination, {
      meta: list.data.meta, itemLabel: 'vai trò',
      onLimit: (value) => updateQuery({ limit: value }),
      onPage: (value) => updateQuery({ page: value }),
    }),
    editor && (editor.type === 'create' ? canCreate : canUpdate) && h(RoleEditor, {
      role: editor.role, permissions, onClose: () => setEditor(null),
      onSaved: saved, onChanged: reload, onMissing: missing,
    })
  );
}

function RoleTable({ rows, canUpdate, canDelete, deleting, onEdit, onDelete }) {
  if (!rows.length) return h('p', { className: 'muted empty' }, 'Không có vai trò phù hợp.');

  const hasActions = canUpdate || canDelete;
  const headers = ['Mã', 'Tên', 'Quyền', 'Người dùng', 'Loại'];
  if (hasActions) headers.push('Thao tác');

  return h('div', { className: 'table-scroll', tabIndex: 0, 'aria-label': 'Bảng vai trò' },
    h('table', { className: 'data-table roles-table' },
      h('thead', null, h('tr', null, headers.map((label) => h('th', { key: label, scope: 'col' }, label)))),
      h('tbody', null, rows.map((role) =>
        h('tr', { key: role.id },
          h('td', null, h('code', null, role.code)),
          h('th', { scope: 'row' }, role.name,
            role.description && h('p', { className: 'muted role-description' }, role.description)),
          h('td', null,
            h('span', { className: 'muted permission-count' }, role.permissions.length, ' quyền'),
            role.permissions.length > 0 && h('ul', { className: 'badges' }, role.permissions.map((code) =>
              h('li', { key: code, className: 'badge' }, h('code', null, code))))
          ),
          h('td', null, role.userCount),
          h('td', null, h('span', { className: 'badge' }, role.isSystem ? 'Hệ thống' : 'Tùy chỉnh')),
          hasActions && h('td', null, h('div', { className: 'actions row-actions' },
            canUpdate && h('button', { type: 'button', disabled: deleting, onClick: () => onEdit(role) }, 'Sửa'),
            canDelete && !role.isSystem && h('button', {
              type: 'button', className: 'danger', disabled: deleting, onClick: () => onDelete(role),
            }, 'Xóa')
          ))
        )
      ))
    )
  );
}
