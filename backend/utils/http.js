export function sendError(response, status, code, message, details) {
  const error = { code, message };
  if (details?.length) error.details = details;
  return response.status(status).json({ error });
}
