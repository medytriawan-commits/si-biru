const bcrypt = require('bcryptjs');
const db = require('./db');

const qUser = db.prepare('SELECT * FROM users WHERE username = ?');
const qUserId = db.prepare('SELECT id, username, nama, role FROM users WHERE id = ?');

function login(username, password) {
  const u = qUser.get(String(username || '').trim());
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) return null;
  return { id: u.id, username: u.username, nama: u.nama, role: u.role };
}

function requireAuth(req, res, next) {
  const user = req.session?.uid && qUserId.get(req.session.uid);
  if (!user) return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Hanya admin yang boleh melakukan ini.' });
  next();
}

module.exports = { login, requireAuth, requireAdmin };
