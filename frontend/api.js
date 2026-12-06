const tokenKey = 'rbac_token';
const loginPath = '/auth/tokens';
const baseURL = document.querySelector('meta[name="rbac-api-base"]')?.content || '/api/v1';
let fallbackToken = null;
let useMemory = false;

export const api = window.axios.create({ baseURL, timeout: 10000, allowAbsoluteUrls: false });
export const sessionExpiredEvent = 'rbac:session-expired';
export const permissionDeniedEvent = 'rbac:permission-denied';

export function getAccessToken() {
  if (useMemory) return fallbackToken;
  try {
    return window.sessionStorage.getItem(tokenKey);
  } catch {
    return fallbackToken;
  }
}

export function setAccessToken(token) {
  fallbackToken = token;
  try {
    if (token) window.sessionStorage.setItem(tokenKey, token);
    else window.sessionStorage.removeItem(tokenKey);
  } catch {
    useMemory = true;
  }
}

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token && config.url !== loginPath) {
    config.headers.set('Authorization', 'Bearer ' + token);
  }
  return config;
});

api.interceptors.response.use((response) => response, (error) => {
  const sentAuthorization = error.config?.headers?.get?.('Authorization');
  const token = getAccessToken();
  const currentAuthorization = token ? 'Bearer ' + token : undefined;
  if (error.response?.status === 401 && error.config?.url !== loginPath && sentAuthorization === currentAuthorization) {
    setAccessToken(null);
    window.dispatchEvent(new Event(sessionExpiredEvent));
  }
  if (error.response?.status === 403 && token && sentAuthorization === currentAuthorization && error.config?.url !== '/me') {
    window.dispatchEvent(new CustomEvent(permissionDeniedEvent, { detail: errorMessage(error) }));
  }
  return Promise.reject(error);
});

export async function requestAccessToken(email, password) {
  const response = await api.post(loginPath, { grantType: 'password', email, password });
  if (typeof response.data?.accessToken !== 'string' || !response.data.accessToken) {
    throw new Error('Máy chủ trả phản hồi đăng nhập không hợp lệ.');
  }
  return response.data.accessToken;
}

export function errorMessage(error) {
  if (error.response) return error.response.data?.error?.message || 'Máy chủ không thể xử lý yêu cầu.';
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return 'Máy chủ phản hồi quá chậm. Vui lòng thử lại.';
  }
  if (window.axios.isAxiosError(error)) return 'Không thể kết nối tới máy chủ. Vui lòng thử lại.';
  return error.message || 'Có lỗi xảy ra. Vui lòng thử lại.';
}
