const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { constraintKind } = require('../sqlite');
const config = require('../config');
const { login, requireAuth, requireAdmin } = require('../auth');
const { ValidationError, clean, validasiPenerima } = require('../validate');
const { getLaporanLengkap } = require('../report/data');
const { buatDocx } = require('../report/docx');
const { renderPrint } = require('../report/print');
const importRoutes = require('./import');
const penilaianRoutes = require('./penilaian');
const lampiranRoutes = require('./lampiran');

const r = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const id = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ValidationError('ID tidak valid.');
  return n;
};
const notFound = (what) => Object.assign(new Error(`${what} tidak ditemukan.`), { status: 404 });

const SARAN_MATERIAL = [
  'Bata', 'Papan', 'Semen', 'Pasir', 'Batu split', 'Besi 10 mm', 'Besi 8 mm', 'Kawat baja',
  'Paku', 'Paku seng', 'Seng', 'Kayu kaso', 'Kayu reng', 'Cat', 'Keramik', 'Kusen',
];

// ---------- Auth ----------
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

r.post('/login', loginLimiter, (req, res) => {
  const u = login(req.body.username, req.body.password);
  if (!u) return res.status(401).json({ error: 'Username atau password salah.' });
  req.session.uid = u.id;
  res.json(u);
});
r.post('/logout', (req, res) => { req.session = null; res.json({ ok: true }); });

r.use(requireAuth);

r.get('/me', (req, res) => res.json(req.user));
r.post('/me/password', (req, res) => {
  const { lama, baru } = req.body;
  if (!login(req.user.username, lama)) throw new ValidationError('Password lama salah.');
  if (!baru || String(baru).length < 8) throw new ValidationError('Password baru minimal 8 karakter.');
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(String(baru), 10), req.user.id);
  res.json({ ok: true });
});

// ---------- Ringkasan ----------
r.get('/stats', (req, res) => {
  const one = (sql) => db.prepare(sql).get().n;
  res.json({
    penerima: one('SELECT COUNT(*) n FROM penerima'),
    kelompok: one('SELECT COUNT(*) n FROM kelompok'),
    kelurahan: one('SELECT COUNT(DISTINCT kp.kelurahan_id) n FROM kelompok kp JOIN penerima p ON p.kelompok_id = kp.id'),
    laporan: one('SELECT COUNT(*) n FROM laporan l WHERE EXISTS (SELECT 1 FROM foto_material f WHERE f.laporan_id = l.id)'),
    foto: one('SELECT COUNT(*) n FROM foto_material'),
  });
});
r.get('/material-saran', (req, res) => res.json(SARAN_MATERIAL));

// ---------- Master wilayah ----------
r.get('/kecamatan', (req, res) => res.json(db.prepare('SELECT * FROM kecamatan ORDER BY nama').all()));
r.put('/kecamatan/:id', requireAdmin, (req, res) => {
  const label = clean(req.body.label).toUpperCase();
  if (!label) throw new ValidationError('Label laporan wajib diisi.');
  db.prepare('UPDATE kecamatan SET label = ? WHERE id = ?').run(label, id(req.params.id));
  res.json({ ok: true });
});

r.get('/kelurahan', (req, res) => {
  const rows = db.prepare(`
    SELECT kl.*, kc.nama AS kecamatan,
      (SELECT COUNT(*) FROM kelompok kp WHERE kp.kelurahan_id = kl.id) AS jumlah_kelompok
    FROM kelurahan kl JOIN kecamatan kc ON kc.id = kl.kecamatan_id
    WHERE (? IS NULL OR kl.kecamatan_id = ?) ORDER BY kc.nama, kl.nama`)
    .all(req.query.kecamatan_id || null, req.query.kecamatan_id || null);
  res.json(rows);
});
r.post('/kelurahan', requireAdmin, (req, res) => {
  const nama = clean(req.body.nama);
  if (!nama) throw new ValidationError('Nama kelurahan wajib diisi.');
  const info = db.prepare('INSERT INTO kelurahan (kecamatan_id, nama) VALUES (?, ?)').run(id(req.body.kecamatan_id), nama);
  res.status(201).json({ id: info.lastInsertRowid });
});
r.put('/kelurahan/:id', requireAdmin, (req, res) => {
  const nama = clean(req.body.nama);
  if (!nama) throw new ValidationError('Nama kelurahan wajib diisi.');
  db.prepare('UPDATE kelurahan SET nama = ?, kecamatan_id = ? WHERE id = ?').run(nama, id(req.body.kecamatan_id), id(req.params.id));
  res.json({ ok: true });
});
r.delete('/kelurahan/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM kelurahan WHERE id = ?').run(id(req.params.id));
  res.json({ ok: true });
});

r.get('/kelompok', (req, res) => {
  const k = req.query.kelurahan_id || null;
  res.json(db.prepare(`
    SELECT kp.*, kl.nama AS kelurahan, kc.nama AS kecamatan,
      (SELECT COUNT(*) FROM penerima p WHERE p.kelompok_id = kp.id) AS jumlah_penerima
    FROM kelompok kp JOIN kelurahan kl ON kl.id = kp.kelurahan_id JOIN kecamatan kc ON kc.id = kl.kecamatan_id
    WHERE (? IS NULL OR kp.kelurahan_id = ?) ORDER BY kl.nama, kp.nama`).all(k, k));
});
r.post('/kelompok', (req, res) => {
  const nama = clean(req.body.nama);
  if (!nama) throw new ValidationError('Nama kelompok wajib diisi.');
  const info = db.prepare('INSERT INTO kelompok (kelurahan_id, nama) VALUES (?, ?)').run(id(req.body.kelurahan_id), nama);
  res.status(201).json({ id: info.lastInsertRowid });
});
r.put('/kelompok/:id', (req, res) => {
  const nama = clean(req.body.nama);
  if (!nama) throw new ValidationError('Nama kelompok wajib diisi.');
  db.prepare('UPDATE kelompok SET nama = ?, kelurahan_id = ? WHERE id = ?').run(nama, id(req.body.kelurahan_id), id(req.params.id));
  res.json({ ok: true });
});
r.delete('/kelompok/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM kelompok WHERE id = ?').run(id(req.params.id));
  res.json({ ok: true });
});

// ---------- Penerima ----------
const SELECT_PENERIMA = `
  SELECT p.*, kp.nama AS kelompok, kp.kelurahan_id, kl.nama AS kelurahan, kc.nama AS kecamatan,
    (SELECT COUNT(*) FROM foto_material f JOIN laporan l ON l.id = f.laporan_id WHERE l.penerima_id = p.id) AS jumlah_foto
  FROM penerima p JOIN kelompok kp ON kp.id = p.kelompok_id
  JOIN kelurahan kl ON kl.id = kp.kelurahan_id JOIN kecamatan kc ON kc.id = kl.kecamatan_id`;

r.get('/penerima', (req, res) => {
  const where = [];
  const args = [];
  if (req.query.q) {
    where.push('(p.nama LIKE ? OR p.nik LIKE ? OR p.nomor_bnba LIKE ? OR kp.nama LIKE ?)');
    const q = `%${clean(req.query.q)}%`;
    args.push(q, q, q, q);
  }
  if (req.query.kelurahan_id) { where.push('kp.kelurahan_id = ?'); args.push(id(req.query.kelurahan_id)); }
  if (req.query.kelompok_id) { where.push('p.kelompok_id = ?'); args.push(id(req.query.kelompok_id)); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const total = db.prepare(`SELECT COUNT(*) n FROM penerima p JOIN kelompok kp ON kp.id = p.kelompok_id ${w}`).get(...args).n;
  const rows = db.prepare(`${SELECT_PENERIMA} ${w} ORDER BY kl.nama, kp.nama, p.nama LIMIT ? OFFSET ?`)
    .all(...args, limit, (page - 1) * limit);
  res.json({ total, page, limit, rows });
});

r.get('/penerima/:id', (req, res) => {
  const p = db.prepare(`${SELECT_PENERIMA} WHERE p.id = ?`).get(id(req.params.id));
  if (!p) throw notFound('Penerima');
  p.laporan = db.prepare(`
    SELECT l.*, (SELECT COUNT(*) FROM foto_material f WHERE f.laporan_id = l.id) AS jumlah_foto
    FROM laporan l WHERE l.penerima_id = ? ORDER BY l.tahap`).all(p.id);
  res.json(p);
});

function simpanPenerima(body, penerimaId) {
  const v = validasiPenerima(body);
  const kelompokId = id(body.kelompok_id);
  if (penerimaId) {
    db.prepare(`UPDATE penerima SET kelompok_id=?, nomor_bnba=?, nama=?, nik=?, updated_at=datetime('now') WHERE id=?`)
      .run(kelompokId, v.nomor_bnba, v.nama, v.nik, penerimaId);
    return penerimaId;
  }
  const info = db.prepare('INSERT INTO penerima (kelompok_id, nomor_bnba, nama, nik) VALUES (?, ?, ?, ?)')
    .run(kelompokId, v.nomor_bnba, v.nama, v.nik);
  db.prepare('INSERT INTO laporan (penerima_id, tahap) VALUES (?, 1)').run(info.lastInsertRowid);
  return info.lastInsertRowid;
}
r.post('/penerima', (req, res) => res.status(201).json({ id: simpanPenerima(req.body) }));
r.put('/penerima/:id', (req, res) => res.json({ id: simpanPenerima(req.body, id(req.params.id)) }));
r.delete('/penerima/:id', requireAdmin, (req, res) => {
  const pid = id(req.params.id);
  const files = db.prepare(`
    SELECT f.file_name FROM foto_material f JOIN laporan l ON l.id = f.laporan_id WHERE l.penerima_id = ?
    UNION ALL SELECT file_name FROM foto_penilaian WHERE penerima_id = ?
    UNION ALL SELECT file_name FROM foto_lampiran WHERE penerima_id = ?`).all(pid, pid, pid);
  db.prepare('DELETE FROM penerima WHERE id = ?').run(pid);
  files.forEach((f) => fs.rm(path.join(config.uploadDir, f.file_name), { force: true }, () => {}));
  res.json({ ok: true });
});

// ---------- Laporan per tahap ----------
r.post('/penerima/:id/laporan', (req, res) => {
  const tahap = Number(req.body.tahap);
  if (!Number.isInteger(tahap) || tahap < 1 || tahap > 10) throw new ValidationError('Tahap harus 1–10.');
  const info = db.prepare('INSERT INTO laporan (penerima_id, tahap, program) VALUES (?, ?, ?)')
    .run(id(req.params.id), tahap, clean(req.body.program) || 'PROGRAM BEDAH RUMAH');
  res.status(201).json({ id: info.lastInsertRowid });
});
r.get('/laporan/:id', (req, res) => {
  const lap = getLaporanLengkap(id(req.params.id));
  if (!lap) throw notFound('Laporan');
  res.json(lap);
});
r.put('/laporan/:id', (req, res) => {
  const program = clean(req.body.program);
  if (!program) throw new ValidationError('Nama program wajib diisi.');
  db.prepare('UPDATE laporan SET program = ? WHERE id = ?').run(program.toUpperCase(), id(req.params.id));
  res.json({ ok: true });
});
r.delete('/laporan/:id', requireAdmin, (req, res) => {
  const lid = id(req.params.id);
  const files = db.prepare('SELECT file_name FROM foto_material WHERE laporan_id = ?').all(lid);
  db.prepare('DELETE FROM laporan WHERE id = ?').run(lid);
  files.forEach((f) => fs.rm(path.join(config.uploadDir, f.file_name), { force: true }, () => {}));
  res.json({ ok: true });
});

// ---------- Foto material ----------
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => cb(/^image\/(jpeg|png|webp)$/.test(file.mimetype)
    ? null : new ValidationError('Hanya file gambar (JPG/PNG/WEBP) yang diizinkan.'), true),
});

r.post('/laporan/:id/foto', upload.array('foto', 20), wrap(async (req, res) => {
  const lid = id(req.params.id);
  if (!db.prepare('SELECT 1 FROM laporan WHERE id = ?').get(lid)) throw notFound('Laporan');
  const ket = [].concat(req.body.keterangan ?? []);
  let urut = db.prepare('SELECT COALESCE(MAX(urutan), 0) m FROM foto_material WHERE laporan_id = ?').get(lid).m;
  const ins = db.prepare('INSERT INTO foto_material (laporan_id, urutan, keterangan, file_name, width, height) VALUES (?, ?, ?, ?, ?, ?)');
  const hasil = [];
  for (const [i, file] of (req.files || []).entries()) {
    const name = `${crypto.randomUUID()}.jpg`;
    const info = await sharp(file.buffer).rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toFile(path.join(config.uploadDir, name));
    const row = ins.run(lid, ++urut, clean(ket[i]).slice(0, 120), name, info.width, info.height);
    hasil.push({ id: row.lastInsertRowid });
  }
  res.status(201).json(hasil);
}));

r.put('/foto/:id', (req, res) => {
  db.prepare('UPDATE foto_material SET keterangan = ? WHERE id = ?').run(clean(req.body.keterangan).slice(0, 120), id(req.params.id));
  res.json({ ok: true });
});
r.delete('/foto/:id', (req, res) => {
  const f = db.prepare('SELECT file_name FROM foto_material WHERE id = ?').get(id(req.params.id));
  if (!f) throw notFound('Foto');
  db.prepare('DELETE FROM foto_material WHERE id = ?').run(id(req.params.id));
  fs.rm(path.join(config.uploadDir, f.file_name), { force: true }, () => {});
  res.json({ ok: true });
});
r.post('/laporan/:id/urutan', (req, res) => {
  const ids = (req.body.ids || []).map(id);
  const up = db.prepare('UPDATE foto_material SET urutan = ? WHERE id = ? AND laporan_id = ?');
  const lid = id(req.params.id);
  db.transaction(() => ids.forEach((fid, i) => up.run(i + 1, fid, lid)))();
  res.json({ ok: true });
});
r.get('/foto/:id/file', (req, res) => {
  const f = db.prepare('SELECT file_name FROM foto_material WHERE id = ?').get(id(req.params.id));
  if (!f) throw notFound('Foto');
  res.set('Cache-Control', 'private, max-age=86400');
  res.sendFile(path.join(config.uploadDir, f.file_name));
});

// ---------- Unduh Word & cetak ----------
const safeName = (s) => String(s).replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_').slice(0, 80);
const sendDocx = (res, buf, name) => {
  res.set({
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${name}.docx"`,
  });
  res.send(buf);
};

r.get('/laporan/:id/docx', wrap(async (req, res) => {
  const lap = getLaporanLengkap(id(req.params.id));
  if (!lap) throw notFound('Laporan');
  sendDocx(res, await buatDocx([lap]), safeName(`Foto_Material_Tahap_${lap.tahap}_${lap.nomor_bnba}_${lap.nama}`));
}));
r.get('/laporan/:id/cetak', (req, res) => {
  const lap = getLaporanLengkap(id(req.params.id));
  if (!lap) throw notFound('Laporan');
  res.send(renderPrint([lap], `${lap.judulTahap} — ${lap.nama}`));
});

function laporanKelompok(kelompokId, tahap) {
  const ids = db.prepare(`
    SELECT l.id FROM laporan l JOIN penerima p ON p.id = l.penerima_id
    WHERE p.kelompok_id = ? AND l.tahap = ?
      AND EXISTS (SELECT 1 FROM foto_material f WHERE f.laporan_id = l.id)
    ORDER BY p.nomor_bnba, p.nama`).all(kelompokId, tahap);
  if (!ids.length) throw new ValidationError('Belum ada laporan berfoto untuk kelompok & tahap ini.');
  return ids.map((x) => getLaporanLengkap(x.id));
}
r.get('/kelompok/:id/docx', wrap(async (req, res) => {
  const tahap = Number(req.query.tahap) || 1;
  const list = laporanKelompok(id(req.params.id), tahap);
  sendDocx(res, await buatDocx(list), safeName(`Foto_Material_Tahap_${tahap}_${list[0].kelompok}`));
}));
r.get('/kelompok/:id/cetak', (req, res) => {
  const tahap = Number(req.query.tahap) || 1;
  const list = laporanKelompok(id(req.params.id), tahap);
  res.send(renderPrint(list, `${list[0].judulTahap} — Kelompok ${list[0].kelompok}`));
});

// ---------- Impor / ekspor Excel ----------
r.use('/', importRoutes);

// ---------- Lembar Foto Penilaian Komponen Rumah & Keswadayaan ----------
r.use('/', penilaianRoutes);

// ---------- Lampiran Foto Surat Pernyataan Rumah Tidak Layak Huni ----------
r.use('/', lampiranRoutes);

// ---------- Pengguna (admin) ----------
r.get('/users', requireAdmin, (req, res) => res.json(db.prepare('SELECT id, username, nama, role, created_at FROM users ORDER BY id').all()));
r.post('/users', requireAdmin, (req, res) => {
  const username = clean(req.body.username).toLowerCase();
  const nama = clean(req.body.nama);
  const role = req.body.role === 'admin' ? 'admin' : 'operator';
  if (!/^[a-z0-9_.]{3,30}$/.test(username)) throw new ValidationError('Username 3–30 karakter (huruf kecil, angka, _ .).');
  if (!nama) throw new ValidationError('Nama wajib diisi.');
  if (!req.body.password || String(req.body.password).length < 8) throw new ValidationError('Password minimal 8 karakter.');
  const info = db.prepare('INSERT INTO users (username, nama, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(username, nama, bcrypt.hashSync(String(req.body.password), 10), role);
  res.status(201).json({ id: info.lastInsertRowid });
});
r.delete('/users/:id', requireAdmin, (req, res) => {
  const uid = id(req.params.id);
  if (uid === req.user.id) throw new ValidationError('Tidak bisa menghapus akun sendiri.');
  db.prepare('DELETE FROM users WHERE id = ?').run(uid);
  res.json({ ok: true });
});

// ---------- Error handler ----------
// eslint-disable-next-line no-unused-vars
r.use((err, req, res, next) => {
  let status = err.status || 500;
  let msg = err.message;
  const ck = constraintKind(err);
  if (ck === 'unique') { status = 409; msg = 'Data sudah ada (duplikat). Periksa NIK / nama.'; }
  else if (ck === 'foreignkey') { status = 409; msg = 'Data masih dipakai oleh data lain, tidak bisa dihapus.'; }
  else if (err.code === 'LIMIT_FILE_SIZE') { status = 400; msg = `Ukuran file maksimal ${config.maxUploadMb} MB.`; }
  if (status >= 500) { console.error(err); msg = 'Terjadi kesalahan pada server.'; }
  res.status(status).json({ error: msg });
});

module.exports = r;
