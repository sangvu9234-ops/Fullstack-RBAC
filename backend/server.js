import { once } from 'node:events';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { ConfigurationError, readConfig } from './config.js';
import { Role } from './models/Role.js';
import { User } from './models/User.js';

try {
  const config = readConfig();
  const { port, mongoUri } = config;
  if (mongoUri) {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    await Promise.all([User.init(), Role.init()]);
  }

  const app = createApp({
    ...config,
    isDatabaseReady: () => mongoose.connection.readyState === 1,
  });
  const server = app.listen(port);
  await once(server, 'listening');
  console.log(`Backend đang chạy trên cổng ${port}.`);

  let stopping = false;
  function shutdown() {
    if (stopping) return;
    stopping = true;
    server.close(async (error) => {
      if (error) process.exitCode = 1;
      await disconnectDatabase();
    });
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch (error) {
  const reason = error instanceof ConfigurationError ? error.message : error.code ?? error.name;
  console.error('Không thể khởi động backend:', reason);
  process.exitCode = 1;
  await disconnectDatabase();
}

async function disconnectDatabase() {
  try {
    await mongoose.disconnect();
  } catch (error) {
    console.error('Không thể đóng kết nối MongoDB:', error.name);
    process.exitCode = 1;
  }
}
