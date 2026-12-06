const root = document.getElementById('root');

try {
  if (!window.React || !window.ReactDOM || !window.axios) {
    throw new Error('Thiếu thư viện giao diện.');
  }
  const { mountApp } = await import('./sessionApp.js');
  mountApp(root);
} catch {
  root.textContent = 'Không tải được giao diện. Kiểm tra kết nối rồi tải lại trang.';
}
