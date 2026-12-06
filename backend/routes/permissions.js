import { Router } from 'express';
import { requirePermission } from '../middleware/auth.js';
import { sendError } from '../utils/http.js';
import { permissionList } from '../utils/permissions.js';

export function createPermissionsRouter(authenticate) {
  const router = Router();
  router.get('/', authenticate, requirePermission('permissions:read'), async (request, response) => {
    const { resource } = request.query;
    if (resource !== undefined && (typeof resource !== 'string' || !resource.trim())) {
      return sendError(response, 400, 'INVALID_QUERY_PARAMETER', 'Tham số truy vấn không hợp lệ.', [
        { field: 'resource', issue: 'INVALID_VALUE', message: 'resource phải là chuỗi không rỗng.' },
      ]);
    }

    return response.json(await permissionList(resource === undefined ? {} : { resource: resource.trim() }));
  });
  return router;
}
