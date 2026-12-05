import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { sendError } from '../utils/http.js';

const fallbackHash = await bcrypt.hash('unavailable-account', 12);
const emailPattern = /^\S+@\S+\.\S+$/;

export function createAuthRouter({ jwtSecret, accessTokenTtl, isDatabaseReady }) {
  const router = Router();

  router.post('/tokens', async (request, response) => {
    response.set('Cache-Control', 'no-store');

    const { grantType, email, password } = request.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const details = [];

    if (grantType !== 'password') {
      details.push(invalidField('grantType', 'grantType phải là password.'));
    }
    if (!emailPattern.test(normalizedEmail)) {
      details.push(invalidField('email', 'Email không đúng định dạng.'));
    }
    if (typeof password !== 'string' || password.length === 0 || Buffer.byteLength(password) > 72) {
      details.push(invalidField('password', 'Cần nhập mật khẩu hợp lệ.'));
    }
    if (details.length) {
      return sendError(response, 400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', details);
    }
    if (!jwtSecret || !isDatabaseReady()) {
      return sendError(response, 503, 'SERVICE_UNAVAILABLE', 'Dịch vụ đăng nhập chưa sẵn sàng.');
    }

    const user = await User.findOne({ email: normalizedEmail, status: { $in: ['active', 'locked'] } })
      .select('+passwordHash');
    const passwordMatches = await bcrypt.compare(password, user?.passwordHash ?? fallbackHash);
    if (!user || !passwordMatches) return invalidCredentials(response);
    if (user.status === 'locked') {
      return sendError(response, 403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa.');
    }

    const result = await User.updateOne(
      { _id: user._id, passwordHash: user.passwordHash, status: 'active' },
      { $set: { lastLoginAt: new Date() } },
    );
    if (!result.matchedCount) return invalidCredentials(response);

    const accessToken = jwt.sign({}, jwtSecret, {
      algorithm: 'HS256', subject: String(user._id), expiresIn: accessTokenTtl,
    });
    return response.json({ tokenType: 'Bearer', accessToken, expiresIn: accessTokenTtl });
  });

  return router;
}

function invalidField(field, message) {
  return { field, issue: 'INVALID_VALUE', message };
}

function invalidCredentials(response) {
  return sendError(response, 401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
}
