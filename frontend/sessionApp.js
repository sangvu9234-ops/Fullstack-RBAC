import { api, errorMessage, getAccessToken, permissionDeniedEvent, requestAccessToken, sessionExpiredEvent, setAccessToken } from './api.js';
import { Login } from './components/login.js';
import { Profile } from './components/profile.js';
import { RolesPage } from './components/rolesPage.js';
import { UsersPage } from './components/usersPage.js';

const { createElement: h, Fragment, useEffect, useRef, useState } = window.React;

export function mountApp(root) {
  window.ReactDOM.createRoot(root).render(h(App));
}

function App() {
  const [screen, setScreen] = useState(() => ({ kind: getAccessToken() ? 'loading' : 'sign-in' }));

  const [activeTab, setActiveTab] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const refreshSequence = useRef(0);

  function notify(kind, message) {
    window.clearTimeout(toastTimer.current);
    setToast({ kind, message });
    if (kind === 'success') toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }

  async function refreshProfile() {
    const token = getAccessToken();
    if (!token) return;
    const sequence = ++refreshSequence.current;
    try {
      const { data } = await api.get('/me');
      if (getAccessToken() === token && refreshSequence.current === sequence) {
        setScreen((current) => current.kind === 'profile' ? { ...current, user: data } : current);
      }
    } catch {
      // Giữ hồ sơ đang hiển thị nếu lỗi mạng; interceptor xử lý token hết hạn.
    }
  }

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
      window.clearTimeout(toastTimer.current);
      setToast(null);
      setScreen({ kind: 'sign-in', notice: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
    }

    function permissionDenied(event) {
      notify('error', event.detail);
      void refreshProfile();
    }

    window.addEventListener(sessionExpiredEvent, expireSession);
    window.addEventListener(permissionDeniedEvent, permissionDenied);
    void loadProfile();
    return () => {
      window.removeEventListener(sessionExpiredEvent, expireSession);
      window.removeEventListener(permissionDeniedEvent, permissionDenied);
      window.clearTimeout(toastTimer.current);
    };
  }, []);

  async function login(email, password) {
    setAccessToken(await requestAccessToken(email, password));
    setActiveTab(null);
    await loadProfile();
  }

  function logout() {
    setAccessToken(null);
    window.clearTimeout(toastTimer.current);
    setToast(null);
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

  const permissions = new Set(screen.user.permissions);
  const canReadUsers = permissions.has('users:read');
  const canReadRoles = permissions.has('roles:read');
  const available = [
    ...(canReadUsers ? ['users'] : []),
    ...(canReadRoles ? ['roles'] : []),
    'profile',
  ];
  const tab = available.includes(activeTab) ? activeTab : available[0];
  const pageProps = { user: screen.user, permissions, notify, refreshProfile };
  const page = tab === 'users' ? h(UsersPage, pageProps)
    : tab === 'roles' ? h(RolesPage, pageProps)
      : h(Profile, { user: screen.user });

  return h(Fragment, null,
    h('header', { className: 'topbar' },
      h('div', { className: 'topbar-content' },
        h('span', { className: 'brand' }, 'Fullstack RBAC'),
        h('div', { className: 'actions account-actions' },
          h('div', { className: 'account-details' },
            h('span', { className: 'account-name' }, screen.user.fullName),
            h('span', { className: 'muted account-email' }, screen.user.email),
            screen.user.roles.length > 0 && h('ul', { className: 'badges', 'aria-label': 'Vai trò của tôi' },
              screen.user.roles.map((role) => h('li', { key: role.id, className: 'badge' }, role.name))
            )
          ),
          h('button', { type: 'button', onClick: logout }, 'Đăng xuất')
        )
      )
    ),
    h('main', { className: 'workspace' },
      h('nav', { className: 'tabs', 'aria-label': 'Quản lý tài khoản' },
        canReadUsers && h('button', { type: 'button', 'aria-pressed': tab === 'users', onClick: () => setActiveTab('users') },
          'Người dùng'),
        canReadRoles && h('button', { type: 'button', 'aria-pressed': tab === 'roles', onClick: () => setActiveTab('roles') },
          'Vai trò'),
        h('button', { type: 'button', 'aria-pressed': tab === 'profile', onClick: () => setActiveTab('profile') },
          'Hồ sơ của tôi')
      ),
      page
    ),
    toast && h('div', { className: 'toast notice ' + toast.kind, role: toast.kind === 'error' ? 'alert' : 'status' },
      h('span', null, toast.message),
      h('button', { type: 'button', 'aria-label': 'Đóng thông báo', onClick: () => setToast(null) }, '×')
    )
  );
}
