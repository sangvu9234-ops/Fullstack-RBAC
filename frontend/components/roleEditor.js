import { api, errorMessage } from '../api.js';
import { Dialog } from './dialog.js';

const { createElement: h, useEffect, useState } = window.React;
const resourceNames = { users: 'Người dùng', roles: 'Vai trò', permissions: 'Danh mục quyền' };
const formFields = new Set(['code', 'name', 'description', 'permissions']);

export function RoleEditor({ role, permissions, onClose, onSaved, onChanged, onMissing }) {
  const creating = !role;
  const canReadCatalog = permissions.has('permissions:read');
  const [baseline, setBaseline] = useState(() => ({ name: role?.name ?? '', description: role?.description ?? '' }));
  const [selected, setSelected] = useState(() => role?.permissions ?? []);
  const [catalog, setCatalog] = useState({ loading: canReadCatalog });
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!canReadCatalog) return;
    const controller = new AbortController();
    setCatalog({ loading: true });

    async function load() {
      try {
        const { data } = await api.get('/permissions', { signal: controller.signal });
        if (!controller.signal.aborted) setCatalog({ items: data.data });
      } catch (error) {
        if (!controller.signal.aborted) setCatalog({ error: errorMessage(error) });
      }
    }

    void load();
    return () => controller.abort();
  }, [canReadCatalog, revision]);

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    if (creating && canReadCatalog && !catalog.items) return;

    const form = new FormData(event.currentTarget);
    const name = form.get('name').trim();
    const description = form.get('description').trim();
    const code = creating ? form.get('code').trim() : '';
    const violations = {};
    if (creating && !/^[a-z][a-z0-9-]{2,49}$/.test(code)) {
      violations.code = 'Mã cần 3–50 ký tự, bắt đầu bằng chữ thường, chỉ gồm chữ thường, số và dấu gạch ngang.';
    }
    if (name.length < 2 || name.length > 100) violations.name = 'Tên cần từ 2 đến 100 ký tự.';
    setErrors(violations);
    setNotice('');
    if (Object.keys(violations).length > 0) return;

    const values = { name, description };
    const changes = Object.fromEntries(Object.entries(values).filter(([field, value]) => value !== baseline[field]));
    const initialPermissions = new Set(role?.permissions ?? []);
    const permissionsChanged = !creating && !role.isSystem && canReadCatalog && catalog.items
      && (selected.length !== initialPermissions.size || selected.some((permission) => !initialPermissions.has(permission)));
    if (!creating && Object.keys(changes).length === 0 && !permissionsChanged) return onClose();

    setPending(true);
    let metadataSaved = false;
    try {
      if (creating) {
        await api.post('/roles', { code, ...values, permissions: canReadCatalog ? selected : [] });
        return onSaved('Đã thêm vai trò.');
      }

      const path = '/roles/' + role.id;
      if (Object.keys(changes).length > 0) {
        const { data } = await api.patch(path, changes);
        setBaseline({ name: data.name, description: data.description });
        metadataSaved = true;
      }
      if (permissionsChanged) await api.put(path + '/permissions', { permissions: selected });
      return onSaved('Đã cập nhật vai trò.');
    } catch (error) {
      if (error.response?.status === 404) return onMissing(errorMessage(error));
      if (metadataSaved) onChanged();

      const result = error.response?.data?.error;
      const details = {};
      if (result?.code === 'ROLE_CODE_EXISTS') details.code = result.message;
      for (const item of result?.details ?? []) {
        if (formFields.has(item.field)) details[item.field] = [details[item.field], item.message].filter(Boolean).join(' ');
      }
      setErrors(details);

      if (metadataSaved) {
        setNotice('Tên và mô tả đã lưu. Bộ quyền chưa cập nhật. ' + errorMessage(error));
      } else if (Object.keys(details).length === 0) {
        setNotice(errorMessage(error));
      }
    } finally {
      setPending(false);
    }
  }

  return h(Dialog, { title: creating ? 'Thêm vai trò' : 'Sửa vai trò', busy: pending, onClose },
    h('form', { onSubmit: submit, noValidate: true },
      notice && h('p', { className: 'notice error', role: 'alert' }, notice),
      h('fieldset', { disabled: pending },
        creating && roleField('code', 'Mã vai trò *', '', errors.code),
        roleField('name', 'Tên vai trò *', role?.name, errors.name),
        roleField('description', 'Mô tả', role?.description, errors.description, 'textarea'),
        h('div', null,
          h('h3', null, 'Bộ quyền'),
          role?.isSystem && h('p', { className: 'muted' }, 'Bộ quyền của vai trò hệ thống được cố định.'),
          !canReadCatalog && h('p', { className: 'muted' }, creating
            ? 'Tài khoản này có thể tạo vai trò với bộ quyền rỗng.'
            : 'Bạn không có quyền xem danh mục quyền.'),
          canReadCatalog && catalog.loading && h('p', { className: 'muted', role: 'status' }, 'Đang tải danh mục quyền…'),
          canReadCatalog && catalog.error && h('div', { className: 'notice error', role: 'alert' },
            h('p', null, catalog.error),
            h('button', { type: 'button', onClick: () => setRevision((value) => value + 1) }, 'Tải lại quyền')
          ),
          canReadCatalog && catalog.items && h(PermissionGroups, {
            items: catalog.items, selected, permissions, systemRole: role?.isSystem, onChange: setSelected,
          }),
          errors.permissions && h('p', { className: 'field-error', role: 'alert' }, errors.permissions)
        ),
        h('div', { className: 'actions dialog-actions' },
          h('button', { type: 'button', onClick: onClose }, 'Hủy'),
          h('button', {
            type: 'submit', className: 'primary', disabled: creating && canReadCatalog && !catalog.items,
          }, pending ? 'Đang lưu…' : 'Lưu')
        )
      )
    )
  );
}

function roleField(name, label, value, error, tag = 'input') {
  const id = 'role-editor-' + name;
  return h('div', { className: 'form-field' },
    h('label', { htmlFor: id }, label),
    h(tag, {
      id, name, defaultValue: value ?? '',
      ...(tag === 'textarea' ? { rows: 3 } : { required: true }),
      'aria-invalid': Boolean(error),
      'aria-describedby': error ? id + '-error' : undefined,
    }),
    error && h('p', { id: id + '-error', className: 'field-error', role: 'alert' }, error)
  );
}

function PermissionGroups({ items, selected, permissions, systemRole, onChange }) {
  if (items.length === 0) return h('p', { className: 'muted' }, 'Danh mục quyền trống.');
  const groups = Map.groupBy(items, (item) => item.resource);

  return h('div', { className: 'permission-groups' },
    [...groups].map(([resource, entries]) =>
      h('fieldset', { key: resource, className: 'permission-group' },
        h('legend', null, resourceNames[resource] || resource),
        entries.map(({ code, description }) => {
          const checked = selected.includes(code);
          const forbidden = !permissions.has(code);
          return h('label', { key: code, className: 'check-row' },
            h('input', {
              type: 'checkbox', checked, disabled: Boolean(systemRole) || forbidden,
              onChange: () => onChange(checked ? selected.filter((value) => value !== code) : [...selected, code]),
            }),
            h('span', null,
              description || code,
              h('small', { className: 'muted' }, ' (' + code + ')'),
              forbidden && h('small', { className: 'muted' }, ' · Vượt quyền của bạn')
            )
          );
        })
      )
    )
  );
}
