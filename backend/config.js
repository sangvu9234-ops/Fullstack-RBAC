export function readConfig(env = process.env) {
  const port = Number(env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT phải là số nguyên trong khoảng 1–65535.');
  }

  const jwtSecret = env.JWT_SECRET?.trim() || undefined;
  if (jwtSecret && Buffer.byteLength(jwtSecret) < 32) {
    throw new Error('JWT_SECRET phải dài ít nhất 32 byte.');
  }

  const accessTokenTtl = Number(env.ACCESS_TOKEN_TTL ?? 3600);
  if (!Number.isSafeInteger(accessTokenTtl) || accessTokenTtl < 1) {
    throw new Error('ACCESS_TOKEN_TTL phải là số nguyên dương (giây).');
  }

  return {
    port,
    jwtSecret,
    accessTokenTtl,
    mongoUri: env.MONGODB_URI?.trim() || undefined,
    corsOrigins: new Set((env.CORS_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean)),
  };
}
