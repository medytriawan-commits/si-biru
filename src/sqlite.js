// Pembungkus SQLite bawaan Node.js (node:sqlite, Node >= 22.13).
// Tidak butuh kompilasi (tanpa Visual Studio / Python), jadi `npm install` lancar di Windows.
// Menyediakan .pragma() dan .transaction() agar pemakaian sama seperti better-sqlite3.
const { DatabaseSync } = require('node:sqlite');

function openDatabase(file) {
  const db = new DatabaseSync(file);
  db.pragma = (sql) => db.exec(`PRAGMA ${sql}`);
  db.transaction = (fn) => (...args) => {
    db.exec('BEGIN');
    try {
      const out = fn(...args);
      db.exec('COMMIT');
      return out;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };
  return db;
}

/** Jenis pelanggaran constraint dari error SQLite ('unique' | 'foreignkey' | null). */
function constraintKind(err) {
  const msg = String(err?.message || '');
  if (err?.errcode === 2067 || err?.errcode === 1555 || /UNIQUE constraint failed/i.test(msg)) return 'unique';
  if (err?.errcode === 787 || /FOREIGN KEY constraint failed/i.test(msg)) return 'foreignkey';
  return null;
}

module.exports = { openDatabase, constraintKind };
