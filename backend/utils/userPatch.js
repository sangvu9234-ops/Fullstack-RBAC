import { validateUserProfile } from './userProfile.js';

const profileFields = new Set(['email', 'fullName', 'phone']);

export async function parseUserPatch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { details: [{ field: 'body', issue: 'INVALID_VALUE', message: 'Body phải là đối tượng JSON.' }] };
  }

  const details = [];
  const profile = {};

  for (const [field, value] of Object.entries(body)) {
    if (field === 'status') {
      if (value !== 'active' && value !== 'locked') {
        details.push({ field, issue: 'INVALID_VALUE', message: 'Trạng thái phải là active hoặc locked.' });
      }
    } else if (!profileFields.has(field)) {
      details.push({ field, issue: 'FIELD_NOT_ALLOWED', message: 'Trường không được phép.' });
    } else if (typeof value === 'string' || (field === 'phone' && value === null)) {
      profile[field] = value;
    } else {
      details.push({ field, issue: 'INVALID_VALUE', message: 'Giá trị phải là chuỗi.' });
    }
  }

  const normalized = await validateUserProfile(profile, details);
  const changes = Object.fromEntries(Object.keys(profile).map((field) => [field, normalized[field]]));
  if (Object.hasOwn(body, 'status')) changes.status = body.status;
  return { details, changes };
}
