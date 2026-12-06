import mongoose from 'mongoose';
import { permissionCodes } from '../data/rbac.js';

const schema = new mongoose.Schema({
  code: {
    type: String, required: true, unique: true, immutable: true, match: /^[a-z][a-z0-9-]{2,49}$/,
  },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  description: { type: String, default: '' },
  isSystem: { type: Boolean, default: false, immutable: true },
  membershipRevision: { type: Number, select: false },
  permissions: [{ type: String, enum: permissionCodes, required: true }],
}, { timestamps: true });

export const Role = mongoose.model('Role', schema);
