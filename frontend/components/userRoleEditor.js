import { api, errorMessage } from '../api.js';
import { Dialog } from './dialog.js';
import { RoleChoices } from './userEditor.js';

const { createElement: h, useState } = window.React;

export function UserRoleEditor({ user, currentUserId, roles, permissions, onClose, onSaved, onChanged, onMissing }) {
  const [original, setOriginal] = useState(() => user.roles.map((role) => role.id));
  const [selected, setSelected] = useState(original);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState([]);
  const lockedIds = user.id === currentUserId ? original : [];

  async function submit(event) {
    event.preventDefault();
    if (pending) return;

    const changes = [
      ...selected.filter((id) => !original.includes(id)).map((id) => ({ id, add: true })),
      ...original.filter((id) => !selected.includes(id)).map((id) => ({ id, add: false })),
    ];
    if (changes.length === 0) return onClose();

    setPending(true);
    setErrors([]);
    try {
      const outcomes = await Promise.allSettled(changes.map(({ id, add }) => {
        const path = '/users/' + user.id + '/roles/' + id;
        return add ? api.put(path) : api.delete(path);
      }));
      const applied = new Set(original);
      const failures = [];
      let missingUser = false;

      outcomes.forEach((outcome, index) => {
        const { id, add } = changes[index];
        if (outcome.status === 'fulfilled') {
          if (add) applied.add(id);
          else applied.delete(id);
          return;
        }

        missingUser ||= outcome.reason.response?.data?.error?.code === 'USER_NOT_FOUND';
        const name = roles.find((role) => role.id === id)?.name || id;
        failures.push((add ? 'Gán ' : 'Gỡ ') + name + ': ' + errorMessage(outcome.reason));
      });

      if (missingUser) return onMissing(failures.join(' '));
      if (failures.length === 0) return onSaved('Đã cập nhật vai trò.');
      setOriginal([...applied]);
      setErrors(failures);
      onChanged();
    } finally {
      setPending(false);
    }
  }

  return h(Dialog, { title: 'Vai trò của ' + user.fullName, busy: pending, onClose },
    h('form', { onSubmit: submit },
      errors.length > 0 && h('ul', { className: 'notice error', role: 'alert' },
        errors.map((message, index) => h('li', { key: index }, message))
      ),
      h('fieldset', { disabled: pending },
        h(RoleChoices, { roles, selected, onChange: setSelected, permissions, lockedIds }),
        h('div', { className: 'actions dialog-actions' },
          h('button', { type: 'button', onClick: onClose }, 'Hủy'),
          h('button', { type: 'submit', className: 'primary' }, pending ? 'Đang lưu…' : 'Lưu')
        )
      )
    )
  );
}
