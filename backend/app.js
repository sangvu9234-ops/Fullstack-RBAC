import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { authenticate } from './middleware/auth.js';
import { createAuthRouter } from './routes/auth.js';
import { createPermissionsRouter } from './routes/permissions.js';
import { createRolesRouter } from './routes/roles.js';
import { createUsersRouter } from './routes/users.js';
import { sendError } from './utils/http.js';
import { RoleTransactionUnavailable } from './utils/roleMembership.js';
import { userView } from './utils/userView.js';

const frontendPath = fileURLToPath(new URL('../frontend/', import.meta.url));

export function createApp({ corsOrigins, isDatabaseReady, jwtSecret, accessTokenTtl }) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/healthz', (_request, response) => response.json({ status: 'ok' }));
  app.get('/readyz', (_request, response) => {
    const ready = isDatabaseReady();
    return response.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'unavailable' });
  });

  app.use('/api/v1', cors({
    origin: (origin, callback) => callback(null, Boolean(origin && corsOrigins.has(origin))),
  }), express.json({ limit: '100kb' }));
  app.use('/api/v1/auth', createAuthRouter({ jwtSecret, accessTokenTtl, isDatabaseReady }));
  const requireAuth = authenticate({ jwtSecret, isDatabaseReady });
  app.use('/api/v1/users', createUsersRouter(requireAuth));
  app.use('/api/v1/roles', createRolesRouter(requireAuth));
  app.use('/api/v1/permissions', createPermissionsRouter(requireAuth));
  app.get('/api/v1/me', requireAuth, (request, response) => {
    return response.json({
      ...userView(request.user),
      permissions: [...request.permissions].sort(),
    });
  });

  app.use(express.static(frontendPath));

  app.use((_request, response) => sendError(response, 404, 'ENDPOINT_NOT_FOUND', 'Endpoint không tồn tại.'));
  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);

    if (error.type === 'entity.parse.failed') {
      return sendError(response, 400, 'MALFORMED_JSON', 'Body không phải JSON hợp lệ.');
    }
    if (error.type === 'entity.too.large') {
      return sendError(response, 413, 'PAYLOAD_TOO_LARGE', 'Body vượt giới hạn kích thước.');
    }
    if (error.status === 415) {
      return sendError(response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Định dạng request không được hỗ trợ.');
    }

    if (error instanceof RoleTransactionUnavailable) {
      return sendError(response, 503, 'SERVICE_UNAVAILABLE', error.message);
    }

    console.error('Lỗi xử lý request:', error.name);
    return sendError(response, 500, 'INTERNAL_ERROR', 'Máy chủ gặp lỗi.');
  });

  return app;
}
