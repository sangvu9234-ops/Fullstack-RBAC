import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  email: {
    type: String, required: true, unique: true, trim: true, lowercase: true, match: /^\S+@\S+\.\S+$/,
  },
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  phone: { type: String, default: null, match: /^\+[1-9]\d{7,14}$/ },
  passwordHash: { type: String, required: true, select: false },
  status: { type: String, enum: ['active', 'locked', 'deleted'], default: 'active' },
  roles: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true }],
  lastLoginAt: { type: Date, default: null },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, data) {
      delete data.passwordHash;
      return data;
    },
  },
});

export const User = mongoose.model('User', schema);
