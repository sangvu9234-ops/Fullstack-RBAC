import mongoose from 'mongoose';
import { readConfig } from './config.js';
import { permissions, systemRoles } from './data/rbac.js';
import { Permission } from './models/Permission.js';
import { Role } from './models/Role.js';
import { User } from './models/User.js';

async function insertMissing(Model, records) {
  for (const record of records) {
    await Model.updateOne({ code: record.code }, { $setOnInsert: record }, {
      upsert: true,
      runValidators: true,
    });
  }
}

try {
  const { mongoUri } = readConfig();
  if (!mongoUri) {
    console.error('Cần đặt MONGODB_URI trong backend/.env trước khi chạy seed.');
    process.exitCode = 1;
  } else {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    await Promise.all([Permission.init(), Role.init(), User.init()]);

    await insertMissing(Permission, permissions);
    await insertMissing(Role, systemRoles);
    console.log(`Đã khởi tạo danh mục gồm ${permissions.length} quyền và ${systemRoles.length} vai trò hệ thống.`);
  }
} catch (error) {
  console.error('Không thể khởi tạo danh mục RBAC:', error.code ?? error.name);
  process.exitCode = 1;
} finally {
  try {
    await mongoose.disconnect();
  } catch (error) {
    console.error('Không thể đóng kết nối MongoDB:', error.name);
    process.exitCode = 1;
  }
}
