import { api, errorMessage, getAccessToken, requestAccessToken, sessionExpiredEvent, setAccessToken } from './api.js';
import { Login } from './components/login.js';
import { Profile } from './components/profile.js';

const { createElement: h, Fragment, useEffect, useState } = window.React;

export function mountApp(root) {
  window.ReactDOM.createRoot(root).render(h(App));
}

function App() {
  const [screen, setScreen] = useState(() => ({ kind: getAccessToken() ? 'loading' : 'sign-in' }));

  async function loadProfile() {
    const token = getAccessToken();
    if (!token) return;
    setScreen({ kind: 'loading' });

    try {
      const { data } = await api.get('/me');
      if (getAccessToken() === token) setScreen({ kind: 'profile', user: data });
    } catch (error) {
      if (getAccessToken() === token) setScreen({ kind: 'error', message: errorMessage(error) });
    }
  }

  useEffect(() => {
    function expireSession() {
      setScreen({ kind: 'sign-in', notice: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
    }
    window.addEventListener(sessionExpiredEvent, expireSession);
    void loadProfile();
    return () => window.removeEventListener(sessionExpiredEvent, expireSession);
  }, []);

  async function login(email, password) {
    setAccessToken(await requestAccessToken(email, password));
    await loadProfile();
  }

  function logout() {
    setAccessToken(null);
    setScreen({ kind: 'sign-in' });
  }

  if (screen.kind === 'sign-in') return h(Login, { onLogin: login, notice: screen.notice });
  if (screen.kind === 'loading') {
    return h('main', { className: 'auth-layout' },
      h('p', { className: 'notice', role: 'status' }, 'Đang tải hồ sơ…')
    );
  }
  if (screen.kind === 'error') {
    return h('main', { className: 'auth-layout' },
      h('section', { className: 'card auth-card' },
        h('h1', null, 'Không tải được hồ sơ'),
        h('p', { className: 'notice error', role: 'alert' }, screen.message),
        h('div', { className: 'actions' },
          h('button', { type: 'button', className: 'primary', onClick: loadProfile }, 'Thử lại'),
          h('button', { type: 'button', onClick: logout }, 'Đăng xuất')
        )
      )
    );
  }

  return h(Fragment, null,
    h('header', { className: 'topbar' },
      h('div', { className: 'topbar-content' },
        h('span', { className: 'brand' }, 'Fullstack RBAC'),
        h('div', { className: 'actions account-actions' },
          h('span', { className: 'account-name' }, screen.user.fullName),
          h('button', { type: 'button', onClick: logout }, 'Đăng xuất')
        )
      )
    ),
    h('main', { className: 'workspace' }, h(Profile, { user: screen.user }))
  );
}
