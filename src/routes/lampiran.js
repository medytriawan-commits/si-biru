// Menu "Lampiran Foto RTLH" (lampiran foto Surat Pernyataan Menempati Rumah Tidak Layak Huni dan Tanah).
// Nama & NIK diambil langsung dari tabel penerima, jadi seluruh penerima yang sudah ada otomatis tampil.
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');
const db = require('../db');
const config = require('../config');
const { ValidationError, clean } = require('../validate');
const { BAGIAN, SEMUA_SLOT } = require('../report/lampiran-slot');
const { tanggalSah, tanggalLahirDariNik, gabungAlamat } = require('../report/lampiran-data');
const { buatDocxLampiran } = require('../report/lampiran-docx');

const r = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const id = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ValidationError('ID tidak valid.');
  return n;
};
const cekSlot = (s) => {
  if (!SEMUA_SLOT.includes(s)) throw new ValidationError('Jenis foto tidak dikenal.');
  return s;
};
const hapusFile = (name) => fs.rm(path.join(config.uploadDir, name), { force: true }, () => {});

const SELECT = `
  SELECT p.id, p.kelompok_id, p.nomor_bnba, p.nama, p.nik,
    kp.nama AS kelompok, kp.kelurahan_id, kl.nama AS kelurahan, kc.nama AS kecamatan,
    COALESCE(d.tempat_lahir, '') AS tempat_lahir, COALESCE(d.tanggal_lahir, '') AS tanggal_lahir,
    COALESCE(d.pekerjaan, '') AS pekerjaan, COALESCE(d.telepon, '') AS telepon,
    COALESCE(d.alamat, '') AS alamat, COALESCE(d.tanggal_surat, '') AS tanggal_surat,
    k.alamat AS alamat_kk, k.rt_rw AS rt_rw_kk,
    (SELECT COUNT(*) FROM foto_lampiran f WHERE f.penerima_id = p.id) AS jumlah_foto
  FROM penerima p
  JOIN kelompok kp ON kp.id = p.kelompok_id
  JOIN kelurahan kl ON kl.id = kp.kelurahan_id
  JOIN kecamatan kc ON kc.id = kl.kecamatan_id
  LEFT JOIN lampiran_rtlh d ON d.penerima_id = p.id
  LEFT JOIN penilaian_kk k ON k.penerima_id = p.id`;

// Isian yang masih kosong diambilkan dari data yang sudah ada:
// tanggal lahir dari NIK, alamat dari menu "Lembar Foto Penilaian".
function isiOtomatis({ alamat_kk: alamatKk, rt_rw_kk: rtRw, ...d }) {
  const dariNik = !d.tanggal_lahir;
  return {
    ...d,
    tanggal_lahir: d.tanggal_lahir || tanggalLahirDariNik(d.nik),
    tanggal_lahir_dari_nik: dariNik,
    alamat: d.alamat || gabungAlamat(alamatKk, rtRw),
  };
}

// Urutan alami: "Nendagung 2" sebelum "Nendagung 10".
const urutkan = (rows) => rows.sort((a, b) => a.kelurahan.localeCompare(b.kelurahan, 'id')
  || a.kelompok.localeCompare(b.kelompok, 'id', { numeric: true })
  || a.nama.localeCompare(b.nama, 'id'));

function daftar(kelurahanId) {
  const k = kelurahanId ? id(kelurahanId) : null;
  return urutkan(db.prepare(`${SELECT} WHERE (? IS NULL OR kp.kelurahan_id = ?)`).all(k, k)).map(isiOtomatis);
}

function lengkap(penerimaId) {
  const row = db.prepare(`${SELECT} WHERE p.id = ?`).get(penerimaId);
  if (!row) throw Object.assign(new Error('Penerima tidak ditemukan.'), { status: 404 });
  const d = isiOtomatis(row);
  const rows = db.prepare('SELECT id, slot, file_name, width, height FROM foto_lampiran WHERE penerima_id = ?').all(d.id);
  d.foto = Object.fromEntries(rows.map((f) => [f.slot, f]));
  return d;
}

const kirimDocx = (res, buf, nama) => {
  const aman = String(nama).replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_').slice(0, 90);
  res.set({
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${aman}.docx"`,
  });
  res.send(buf);
};
const modeFoto = (v) => (v === 'utuh' ? 'utuh' : 'penuh');

r.get('/lampiran', (req, res) => res.json({ totalSlot: SEMUA_SLOT.length, rows: daftar(req.query.kelurahan_id) }));

// Unduh gabungan. ?semua=1 menyertakan penerima yang belum punya foto (kotak foto kosong).
r.get('/lampiran/docx', wrap(async (req, res) => {
  const rows = daftar(req.query.kelurahan_id).filter((x) => req.query.semua === '1' || x.jumlah_foto > 0);
  if (!rows.length) throw new ValidationError('Belum ada penerima yang memiliki foto lampiran.');
  const buf = await buatDocxLampiran(rows.map((x) => lengkap(x.id)), modeFoto(req.query.mode));
  kirimDocx(res, buf, `Lampiran_Foto_RTLH_${rows.length}_Penerima`);
}));

r.get('/lampiran/:id', (req, res) => res.json({ bagian: BAGIAN, data: lengkap(id(req.params.id)) }));

r.put('/lampiran/:id', (req, res) => {
  const d = lengkap(id(req.params.id));
  const v = (k, max) => clean(req.body[k]).slice(0, max);
  const tgl = (k, label) => {
    const s = v(k, 10);
    if (s && !tanggalSah(s)) throw new ValidationError(`${label} tidak valid.`);
    return s;
  };
  db.prepare(`
    INSERT INTO lampiran_rtlh (penerima_id, tempat_lahir, tanggal_lahir, pekerjaan, telepon, alamat, tanggal_surat)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (penerima_id) DO UPDATE SET tempat_lahir = excluded.tempat_lahir, tanggal_lahir = excluded.tanggal_lahir,
      pekerjaan = excluded.pekerjaan, telepon = excluded.telepon, alamat = excluded.alamat, tanggal_surat = excluded.tanggal_surat`)
    .run(d.id, v('tempat_lahir', 60), tgl('tanggal_lahir', 'Tanggal lahir'), v('pekerjaan', 60), v('telepon', 20),
      v('alamat', 160), tgl('tanggal_surat', 'Tanggal surat'));
  res.json({ ok: true });
});

r.get('/lampiran/:id/docx', wrap(async (req, res) => {
  const d = lengkap(id(req.params.id));
  kirimDocx(res, await buatDocxLampiran([d], modeFoto(req.query.mode)), `Lampiran_Foto_RTLH_${d.nomor_bnba}_${d.nama}`);
}));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => cb(/^image\/(jpeg|png|webp)$/.test(file.mimetype)
    ? null : new ValidationError('Hanya file gambar (JPG/PNG/WEBP) yang diizinkan.'), true),
});

r.post('/lampiran/:id/foto/:slot', upload.single('foto'), wrap(async (req, res) => {
  const d = lengkap(id(req.params.id));
  const slot = cekSlot(req.params.slot);
  if (!req.file) throw new ValidationError('Pilih foto terlebih dahulu.');
  const name = `${crypto.randomUUID()}.jpg`;
  let info;
  try {
    info = await sharp(req.file.buffer).rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toFile(path.join(config.uploadDir, name));
  } catch {
    hapusFile(name);
    throw new ValidationError('File foto rusak atau tidak bisa dibaca.');
  }
  const lama = db.prepare('SELECT file_name FROM foto_lampiran WHERE penerima_id = ? AND slot = ?').get(d.id, slot);
  db.prepare(`
    INSERT INTO foto_lampiran (penerima_id, slot, file_name, width, height) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (penerima_id, slot) DO UPDATE SET file_name = excluded.file_name, width = excluded.width, height = excluded.height`)
    .run(d.id, slot, name, info.width, info.height);
  if (lama) hapusFile(lama.file_name);
  res.status(201).json({ ok: true });
}));

r.delete('/lampiran/:id/foto/:slot', (req, res) => {
  const args = [id(req.params.id), cekSlot(req.params.slot)];
  const f = db.prepare('SELECT file_name FROM foto_lampiran WHERE penerima_id = ? AND slot = ?').get(...args);
  if (f) {
    db.prepare('DELETE FROM foto_lampiran WHERE penerima_id = ? AND slot = ?').run(...args);
    hapusFile(f.file_name);
  }
  res.json({ ok: true });
});

r.get('/lampiran/:id/foto/:slot', (req, res) => {
  const f = db.prepare('SELECT file_name FROM foto_lampiran WHERE penerima_id = ? AND slot = ?')
    .get(id(req.params.id), cekSlot(req.params.slot));
  if (!f) throw Object.assign(new Error('Foto tidak ditemukan.'), { status: 404 });
  res.set('Cache-Control', 'private, no-cache');
  res.sendFile(path.join(config.uploadDir, f.file_name));
});

module.exports = r;
