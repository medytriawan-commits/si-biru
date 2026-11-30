const path = require('path');

const root = path.resolve(__dirname, '..');
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(root, 'data');
const isProd = process.env.NODE_ENV === 'production';

if (isProd && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  console.error('SESSION_SECRET wajib diisi (min. 32 karakter) di production.');
  process.exit(1);
}

module.exports = {
  isProd,
  port: Number(process.env.PORT) || 3000,
  dataDir,
  uploadDir: path.join(dataDir, 'uploads'),
  sessionSecret: process.env.SESSION_SECRET || 'dev-secret-ganti-di-production-minimal-32-karakter',
  adminUser: process.env.ADMIN_USER || 'admin',
  adminPassword: process.env.ADMIN_PASSWORD || (isProd ? null : 'admin123'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 15,
  trustProxy: process.env.TRUST_PROXY === '1',
};
