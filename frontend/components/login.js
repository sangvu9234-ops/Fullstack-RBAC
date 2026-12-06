import { errorMessage } from '../api.js';

const { createElement: h, useState } = window.React;

export function Login({ onLogin, notice }) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (pending) return;

    const fields = new FormData(event.currentTarget);
    setError('');
    setPending(true);
    try {
      await onLogin(fields.get('email').trim(), fields.get('password'));
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return h('main', { className: 'auth-layout' },
    h('section', { className: 'card auth-card', 'aria-labelledby': 'sign-in-title' },
      h('p', { className: 'brand' }, 'Fullstack RBAC'),
      h('h1', { id: 'sign-in-title' }, 'Đăng nhập'),
      error ? h('p', { className: 'notice error', role: 'alert' }, error)
        : notice && h('p', { className: 'notice', role: 'status' }, notice),
      h('form', { onSubmit: submit },
        h('fieldset', { disabled: pending },
          h('label', { htmlFor: 'login-email' }, 'Email'),
          h('input', { id: 'login-email', name: 'email', type: 'email', autoComplete: 'username', required: true }),
          h('label', { htmlFor: 'login-password' }, 'Mật khẩu'),
          h('input', { id: 'login-password', name: 'password', type: 'password', autoComplete: 'current-password', required: true }),
          h('button', { type: 'submit', className: 'primary' }, pending ? 'Đang đăng nhập…' : 'Đăng nhập')
        )
      )
    )
  );
}
