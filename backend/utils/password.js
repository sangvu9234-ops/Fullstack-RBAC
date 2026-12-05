const strongPassword = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

export function isStrongPassword(value) {
  return typeof value === 'string' && Buffer.byteLength(value) <= 72 && strongPassword.test(value);
}
