import mongoose from 'mongoose';
import { User } from '../models/User.js';

export async function validateUserProfile(profile, details) {
  const fields = Object.keys(profile);
  if (fields.length === 0) return new User();

  const user = new User(profile);
  try {
    await user.validate(fields);
  } catch (error) {
    if (!(error instanceof mongoose.Error.ValidationError)) throw error;
    for (const [field, failure] of Object.entries(error.errors)) {
      const required = failure.kind === 'required';
      details.push({
        field,
        issue: required ? 'REQUIRED' : 'INVALID_VALUE',
        message: required ? 'Trường này là bắt buộc.' : 'Giá trị không đúng định dạng hoặc độ dài.',
      });
    }
  }
  return user;
}
