import mongoose from 'mongoose';
import { readConfig } from './config.js';
import { permissions, systemRoles } from './data/rbac.js';
import { prepareAccounts, SeedInputError } from './data/seedAccounts.js';
import { Permission } from './models/Permission.js';
import { Role } from './models/Role.js';
import { User } from './models/User.js';

const sampleRole = {
  code: 'project-reader',
  name: 'Xem người dùng dự án',
  isSystem: false,
  permissions: ['users:read'],
};

async function insertMissing(Model, records) {
  for (const record of records) {
    await Model.updateOne({ code: record.code }, { $setOnInsert: record }, {
      upsert: true,
      timestamps: false,
      runValidators: true,
    });
  }
}

async function insertAccounts(accounts, roleCodes) {
  const roles = await Role.find({ code: { $in: roleCodes } }).select('code').lean();
  const ids = new Map(roles.map((role) => [role.code, role._id]));

  for (const { user, roles: codes } of accounts) {
    const now = new Date();
    await User.updateOne({ email: user.email }, {
      $setOnInsert: {
        fullName: user.fullName,
        phone: user.phone,
        passwordHash: user.passwordHash,
        roles: codes.map((code) => ids.get(code)),
        createdAt: now,
        updatedAt: now,
      },
    }, { upsert: true, timestamps: false, runValidators: true });
  }
}

try {
  const { mongoUri } = readConfig();
  if (!mongoUri) throw new SeedInputError('Cần đặt MONGODB_URI trong backend/.env trước khi chạy seed.');

  const accountsPath = process.argv[2];
  const roles = accountsPath ? [...systemRoles, sampleRole] : systemRoles;
  const roleCodes = roles.map((role) => role.code);
  const accounts = accountsPath ? await prepareAccounts(accountsPath, new Set(roleCodes)) : [];

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([Permission.init(), Role.init(), User.init()]);

  await insertMissing(Permission, permissions);
  const now = new Date();
  await insertMissing(Role, roles.map((role) => ({ ...role, createdAt: now, updatedAt: now })));
  if (accountsPath) await insertAccounts(accounts, roleCodes);
  console.log(`Đã xử lý ${permissions.length} quyền, ${roles.length} vai trò và ${accounts.length} tài khoản.`);
} catch (error) {
  console.error('Không thể khởi tạo dữ liệu:', error instanceof SeedInputError ? error.message : error.code ?? error.name);
  process.exitCode = 1;
} finally {
  try {
    await mongoose.disconnect();
  } catch (error) {
    console.error('Không thể đóng kết nối MongoDB:', error.name);
    process.exitCode = 1;
  }
}
