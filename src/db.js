const path = require('path');
const fs = require('fs');
const { openDatabase } = require('./sqlite');
const bcrypt = require('bcryptjs');
const config = require('./config');
const wilayah = require('./seed-data');

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(config.uploadDir, { recursive: true });

const db = openDatabase(path.join(config.dataDir, 'si-biru.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','operator')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS kecamatan (
  id INTEGER PRIMARY KEY,
  kode TEXT,
  nama TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kelurahan (
  id INTEGER PRIMARY KEY,
  kecamatan_id INTEGER NOT NULL REFERENCES kecamatan(id) ON DELETE RESTRICT,
  nama TEXT NOT NULL,
  UNIQUE (kecamatan_id, nama)
);

CREATE TABLE IF NOT EXISTS kelompok (
  id INTEGER PRIMARY KEY,
  kelurahan_id INTEGER NOT NULL REFERENCES kelurahan(id) ON DELETE RESTRICT,
  nama TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS penerima (
  id INTEGER PRIMARY KEY,
  kelompok_id INTEGER NOT NULL REFERENCES kelompok(id) ON DELETE RESTRICT,
  nomor_bnba TEXT NOT NULL,
  nama TEXT NOT NULL,
  nik TEXT NOT NULL UNIQUE CHECK (length(nik) = 16),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS laporan (
  id INTEGER PRIMARY KEY,
  penerima_id INTEGER NOT NULL REFERENCES penerima(id) ON DELETE CASCADE,
  tahap INTEGER NOT NULL CHECK (tahap BETWEEN 1 AND 10),
  program TEXT NOT NULL DEFAULT 'PROGRAM BEDAH RUMAH',
  UNIQUE (penerima_id, tahap)
);

CREATE TABLE IF NOT EXISTS foto_material (
  id INTEGER PRIMARY KEY,
  laporan_id INTEGER NOT NULL REFERENCES laporan(id) ON DELETE CASCADE,
  urutan INTEGER NOT NULL DEFAULT 0,
  keterangan TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Lembar Foto Penilaian Komponen Rumah & Keswadayaan
CREATE TABLE IF NOT EXISTS penilaian_kk (
  penerima_id INTEGER PRIMARY KEY REFERENCES penerima(id) ON DELETE CASCADE,
  alamat TEXT NOT NULL DEFAULT '',
  rt_rw TEXT NOT NULL DEFAULT '',
  kabupaten TEXT NOT NULL DEFAULT 'Pagar Alam',
  provinsi TEXT NOT NULL DEFAULT 'SUMATERA SELATAN'
);

CREATE TABLE IF NOT EXISTS foto_penilaian (
  id INTEGER PRIMARY KEY,
  penerima_id INTEGER NOT NULL REFERENCES penerima(id) ON DELETE CASCADE,
  slot TEXT NOT NULL,
  file_name TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (penerima_id, slot)
);

-- Lampiran Foto Surat Pernyataan Menempati Rumah Tidak Layak Huni dan Tanah
CREATE TABLE IF NOT EXISTS lampiran_rtlh (
  penerima_id INTEGER PRIMARY KEY REFERENCES penerima(id) ON DELETE CASCADE,
  tempat_lahir TEXT NOT NULL DEFAULT '',
  tanggal_lahir TEXT NOT NULL DEFAULT '',
  pekerjaan TEXT NOT NULL DEFAULT '',
  telepon TEXT NOT NULL DEFAULT '',
  alamat TEXT NOT NULL DEFAULT '',
  tanggal_surat TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS foto_lampiran (
  id INTEGER PRIMARY KEY,
  penerima_id INTEGER NOT NULL REFERENCES penerima(id) ON DELETE CASCADE,
  slot TEXT NOT NULL,
  file_name TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (penerima_id, slot)
);

CREATE INDEX IF NOT EXISTS idx_penerima_kelompok ON penerima(kelompok_id);
CREATE INDEX IF NOT EXISTS idx_foto_laporan ON foto_material(laporan_id, urutan);
`);

// Seed wilayah (idempoten)
const insKec = db.prepare('INSERT OR IGNORE INTO kecamatan (kode, nama, label) VALUES (?, ?, ?)');
const getKec = db.prepare('SELECT id FROM kecamatan WHERE nama = ?');
const insKel = db.prepare('INSERT OR IGNORE INTO kelurahan (kecamatan_id, nama) VALUES (?, ?)');
db.transaction(() => {
  for (const k of wilayah) {
    insKec.run(k.kode, k.nama, k.label);
    const { id } = getKec.get(k.nama);
    for (const kel of k.kelurahan) insKel.run(id, kel);
  }
})();

// Seed admin pertama dari env
if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0) {
  if (!config.adminPassword || config.adminPassword.length < 8) {
    console.error('ADMIN_PASSWORD wajib diisi (min. 8 karakter) untuk membuat akun admin pertama.');
    process.exit(1);
  }
  db.prepare('INSERT INTO users (username, nama, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(config.adminUser, 'Administrator', bcrypt.hashSync(config.adminPassword, 10), 'admin');
  console.log(`[seed] Admin dibuat: ${config.adminUser} (segera ganti password!)`);
}

module.exports = db;
