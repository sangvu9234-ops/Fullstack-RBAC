import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, immutable: true },
  resource: { type: String, required: true },
  action: { type: String, required: true },
  description: { type: String, default: '' },
});

export const Permission = mongoose.model('Permission', schema);
