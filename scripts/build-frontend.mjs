import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const rawBaseUrl = process.env.BACKEND_BASE_URL;
const baseUrl = rawBaseUrl && URL.canParse(rawBaseUrl) ? new URL(rawBaseUrl) : null;
if (!baseUrl || baseUrl.protocol !== 'https:' || baseUrl.pathname !== '/api/v1'
    || baseUrl.search || baseUrl.hash || baseUrl.username || baseUrl.password) {
  throw new Error('BACKEND_BASE_URL phải là URL HTTPS công khai kết thúc bằng /api/v1.');
}

const source = new URL('../frontend/', import.meta.url);
const destination = new URL('../dist/frontend/', import.meta.url);
const indexUrl = new URL('index.html', source);
const defaultMeta = '<meta name="rbac-api-base" content="/api/v1">';
const html = await readFile(indexUrl, 'utf8');
if (!html.includes(defaultMeta)) throw new Error('Không tìm thấy cấu hình API trong frontend/index.html.');

const escapedUrl = baseUrl.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const meta = '<meta name="rbac-api-base" content="' + escapedUrl + '">';
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
await writeFile(new URL('index.html', destination), html.replace(defaultMeta, () => meta), 'utf8');
console.log('Đã chuẩn bị frontend trong dist/frontend.');
