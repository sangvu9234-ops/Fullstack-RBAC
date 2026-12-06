import mongoose from 'mongoose';
import { readConfig } from './config.js';
import { permissions, systemRoles } from './data/rbac.js';
import { prepareAccounts, SeedInputError } from './data/seedAccounts.js';
import { Permission } from './models/Permission.js';
import { Role } from './models/Role.js';
import { User } from './models/User.js';
import { RoleTransactionUnavailable, withRoleMembership } from './utils/roleMembership.js';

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
  const roles = await Role.find({ code: { $in: roleCodes } }).select('code isSystem').lean();
  const byCode = new Map(roles.map((role) => [role.code, role]));

  for (const { user, roles: codes } of accounts) {
    const selected = codes.map((code) => byCode.get(code));
    if (selected.some((role) => !role)) throw new SeedInputError('Có vai trò chưa được khởi tạo.');

    await withRoleMembership(selected, async (currentRoles, session) => {
      if (currentRoles.length !== selected.length) {
        throw new SeedInputError('Vai trò đã thay đổi trong lúc khởi tạo tài khoản.');
      }
      const now = new Date();
      await User.updateOne({ email: user.email }, {
        $setOnInsert: {
          fullName: user.fullName,
          phone: user.phone,
          passwordHash: user.passwordHash,
          roles: currentRoles.map((role) => role._id),
          createdAt: now,
          updatedAt: now,
        },
      }, { upsert: true, timestamps: false, runValidators: true, session });
    });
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
  const inputError = error instanceof SeedInputError || error instanceof RoleTransactionUnavailable;
  console.error('Không thể khởi tạo dữ liệu:', inputError ? error.message : error.code ?? error.name);
  process.exitCode = 1;
} finally {
  try {
    await mongoose.disconnect();
  } catch (error) {
    console.error('Không thể đóng kết nối MongoDB:', error.name);
    process.exitCode = 1;
  }
}
