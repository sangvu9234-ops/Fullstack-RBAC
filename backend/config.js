export function readConfig(env = process.env) {
  const port = Number(env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT phải là số nguyên trong khoảng 1–65535.');
  }

  return {
    port,
    mongoUri: env.MONGODB_URI?.trim() || undefined,
    corsOrigins: new Set((env.CORS_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean)),
  };
}
