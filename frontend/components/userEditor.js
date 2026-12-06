import { api, errorMessage } from '../api.js';
import { Dialog } from './dialog.js';

const { createElement: h, useState } = window.React;
const fieldNames = ['email', 'fullName', 'phone', 'password', 'roleIds'];

export function UserEditor({ user, roles, permissions, onClose, onSaved, onMissing }) {
  const creating = !user;
  const canChooseRoles = creating && permissions.has('roles:assign') && permissions.has('roles:read');
  const [selected, setSelected] = useState([]);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (pending) return;

    const data = new FormData(event.currentTarget);
    const values = {
      email: data.get('email').trim().toLowerCase(),
      fullName: data.get('fullName').trim(),
      phone: data.get('phone').trim() || null,
    };
    const password = creating ? data.get('password').trim() : undefined;
    const violations = validate(values, password);
    setErrors(violations);
    setNotice('');
    if (Object.keys(violations).length) return;

    const changes = creating
      ? { ...values, password, ...(selected.length ? { roleIds: selected } : {}) }
      : Object.fromEntries(Object.entries(values).filter(([field, value]) => value !== (user[field] ?? null)));

    if (Object.keys(changes).length === 0) return onClose();

    setPending(true);
    try {
      if (creating) await api.post('/users', changes);
      else await api.patch('/users/' + user.id, changes);
      onSaved(creating ? 'Đã thêm người dùng.' : 'Đã cập nhật người dùng.');
    } catch (error) {
      if (error.response?.status === 404) return onMissing(errorMessage(error));

      const result = error.response?.data?.error;
      const details = {};
      if (result?.code === 'EMAIL_ALREADY_EXISTS') details.email = result.message;
      if (result?.code === 'ROLE_NOT_FOUND') details.roleIds = result.message;
      for (const item of result?.details ?? []) {
        if (fieldNames.includes(item.field)) details[item.field] = item.message;
      }
      setErrors(details);
      if (Object.keys(details).length === 0) setNotice(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return h(Dialog, { title: creating ? 'Thêm người dùng' : 'Sửa người dùng', busy: pending, onClose },
    h('form', { onSubmit: submit, noValidate: true },
      notice && h('p', { className: 'notice error', role: 'alert' }, notice),
      h('fieldset', { disabled: pending },
        input('email', 'Email', 'email', user?.email, errors, true, 'email'),
        input('fullName', 'Họ tên', 'text', user?.fullName, errors, true, 'name'),
        input('phone', 'Số điện thoại', 'tel', user?.phone, errors, false, 'tel'),
        creating && input('password', 'Mật khẩu', 'password', '', errors, true, 'new-password'),
        canChooseRoles && h('div', null,
          h('h3', null, 'Vai trò'),
          roles.length
            ? h(RoleChoices, { roles, selected, onChange: setSelected, permissions })
            : h('p', { className: 'muted' }, 'Tài khoản mới sẽ nhận vai trò Thành viên.'),
          errors.roleIds && h('p', { className: 'field-error', role: 'alert' }, errors.roleIds)
        ),
        h('div', { className: 'actions dialog-actions' },
          h('button', { type: 'button', onClick: onClose }, 'Hủy'),
          h('button', { type: 'submit', className: 'primary' }, pending ? 'Đang lưu…' : 'Lưu')
        )
      )
    )
  );
}

function input(name, label, type, value, errors, required, autoComplete) {
  const id = 'user-editor-' + name;
  return h('div', { className: 'form-field' },
    h('label', { htmlFor: id }, label + (required ? ' *' : '')),
    h('input', {
      id, name, type, required, autoComplete, defaultValue: value ?? '',
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name] ? id + '-error' : undefined,
    }),
    errors[name] && h('p', { id: id + '-error', className: 'field-error', role: 'alert' }, errors[name])
  );
}

function validate({ email, fullName, phone }, password) {
  const errors = {};
  if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Nhập email hợp lệ.';
  if (fullName.length < 2 || fullName.length > 100) errors.fullName = 'Họ tên cần từ 2 đến 100 ký tự.';
  if (phone && !/^\+[1-9]\d{7,14}$/.test(phone)) errors.phone = 'Nhập số có mã quốc gia, ví dụ +84901234567.';
  if (password !== undefined &&
      (!/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password) ||
        new TextEncoder().encode(password).length > 72)) {
    errors.password = 'Cần ít nhất 8 ký tự, gồm chữ hoa, số và ký tự đặc biệt, tối đa 72 byte.';
  }
  return errors;
}

export function RoleChoices({ roles, selected, onChange, permissions, lockedIds = [] }) {
  return h('div', { className: 'role-choices' }, roles.map((role) => {
    const checked = selected.includes(role.id);
    const forbidden = role.permissions.some((code) => !permissions.has(code));
    const locked = lockedIds.includes(role.id);

    return h('label', { className: 'check-row', key: role.id },
      h('input', {
        type: 'checkbox', checked, disabled: forbidden || locked,
        onChange: () => onChange(checked ? selected.filter((id) => id !== role.id) : [...selected, role.id]),
      }),
      h('span', null, role.name,
        h('small', { className: 'muted' }, ' (' + role.code + ', ' + role.permissions.length + ' quyền)'),
        forbidden && h('small', { className: 'muted' }, ' · Vượt quyền của bạn'),
        locked && h('small', { className: 'muted' }, ' · Không thể tự gỡ')
      )
    );
  }));
}
