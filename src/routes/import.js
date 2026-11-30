// Impor data penerima dari Excel (.xlsx) / CSV, dan ekspor kembali ke Excel.
const express = require('express');
const multer = require('multer');
const ExcelJS = require('exceljs');
const { Readable } = require('stream');
const db = require('../db');
const { ValidationError, clean, validasiPenerima, tebakKelurahan } = require('../validate');

const r = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const KOLOM = [
  { key: 'kelompok', label: 'Nama Kelompok', alias: ['kelompok', 'nama kelompok'] },
  { key: 'kelurahan', label: 'Kelurahan', alias: ['kelurahan', 'nama kelurahan', 'desa/kelurahan'] },
  { key: 'nomor_bnba', label: 'Nomor BNBA', alias: ['nomor bnba', 'no bnba', 'no. bnba', 'bnba'] },
  { key: 'nama', label: 'Nama Penerima Bantuan', alias: ['nama penerima bantuan', 'nama penerima', 'nama'] },
  { key: 'nik', label: 'NIK', alias: ['nik', 'no nik', 'nomor nik'] },
];

const norm = (s) => clean(s).toLowerCase().replace(/[^a-z0-9/. ]/g, '');

function cellText(cell) {
  const v = cell.value;
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((t) => t.text).join('');
    if (v.text) return String(v.text);
    if (v.result != null) return String(v.result);
  }
  if (typeof v === 'number') return Number.isInteger(v) ? v.toFixed(0) : String(v);
  return String(v);
}

async function bacaWorkbook(file) {
  const wb = new ExcelJS.Workbook();
  if (/\.csv$/i.test(file.originalname) || file.mimetype === 'text/csv') {
    const text = file.buffer.toString('utf8').replace(/^﻿/, '');
    const delimiter = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    await wb.csv.read(Readable.from([text]), { parserOptions: { delimiter }, map: (v) => v });
  } else {
    await wb.xlsx.load(file.buffer);
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new ValidationError('File tidak berisi sheet.');
  return ws;
}

function petakanHeader(ws) {
  // Cari baris header di 10 baris pertama.
  for (let rIdx = 1; rIdx <= Math.min(10, ws.rowCount); rIdx++) {
    const map = {};
    ws.getRow(rIdx).eachCell((cell, col) => {
      const h = norm(cellText(cell));
      const k = KOLOM.find((c) => c.alias.includes(h));
      if (k && !map[k.key]) map[k.key] = col;
    });
    if (map.kelompok && map.nama && map.nik && map.nomor_bnba) return { headerRow: rIdx, map };
  }
  throw new ValidationError('Header tidak dikenali. Wajib ada kolom: Nama Kelompok, Nomor BNBA, Nama Penerima Bantuan, NIK (Kelurahan opsional).');
}

const qKelurahan = db.prepare('SELECT id, nama FROM kelurahan WHERE lower(nama) = lower(?)');
const qKelompok = db.prepare('SELECT id, kelurahan_id FROM kelompok WHERE lower(nama) = lower(?)');
const insKelompok = db.prepare('INSERT INTO kelompok (kelurahan_id, nama) VALUES (?, ?)');
const qNik = db.prepare('SELECT id FROM penerima WHERE nik = ?');
const insPenerima = db.prepare('INSERT INTO penerima (kelompok_id, nomor_bnba, nama, nik) VALUES (?, ?, ?, ?)');
const updPenerima = db.prepare(`UPDATE penerima SET kelompok_id=?, nomor_bnba=?, nama=? , updated_at=datetime('now') WHERE id=?`);
const insLaporan = db.prepare('INSERT OR IGNORE INTO laporan (penerima_id, tahap) VALUES (?, 1)');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

r.post('/import', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw new ValidationError('Pilih file Excel/CSV terlebih dahulu.');
  const commit = req.query.mode === 'commit';
  const ws = await bacaWorkbook(req.file);
  const { headerRow, map } = petakanHeader(ws);

  const jalankan = (commit) => {
    const hasil = { total: 0, baru: 0, diperbarui: 0, kelompokBaru: [], gagal: [], contoh: [] };
    const nikDilihat = new Set();
    const kelompokCache = new Map();
    for (let i = headerRow + 1; i <= ws.rowCount; i++) {
      const row = ws.getRow(i);
      const get = (k) => (map[k] ? cellText(row.getCell(map[k])) : '');
      const raw = { kelompok: clean(get('kelompok')), kelurahan: clean(get('kelurahan')), nomor_bnba: get('nomor_bnba'), nama: get('nama'), nik: get('nik') };
      if (!Object.values(raw).some(Boolean)) continue; // baris kosong
      hasil.total++;
      try {
        const v = validasiPenerima(raw);
        if (nikDilihat.has(v.nik)) throw new ValidationError(`NIK ${v.nik} muncul lebih dari sekali di file.`);
        nikDilihat.add(v.nik);
        if (!raw.kelompok) throw new ValidationError('Nama Kelompok wajib diisi.');

        // Kelurahan: dari kolom, atau ditebak dari nama kelompok ("Tumbak Ulas 1" -> Tumbak Ulas)
        const namaKel = raw.kelurahan || tebakKelurahan(raw.kelompok);
        const kel = qKelurahan.get(namaKel);
        if (!kel) throw new ValidationError(`Kelurahan "${namaKel}" tidak ada di master data Kota Pagar Alam.`);

        let kp = kelompokCache.get(raw.kelompok.toLowerCase()) || qKelompok.get(raw.kelompok);
        if (kp && kp.kelurahan_id !== kel.id) throw new ValidationError(`Kelompok "${raw.kelompok}" sudah terdaftar di kelurahan lain.`);
        if (!kp) {
          kp = { id: commit ? insKelompok.run(kel.id, raw.kelompok).lastInsertRowid : -1, kelurahan_id: kel.id };
          hasil.kelompokBaru.push(raw.kelompok);
        }
        kelompokCache.set(raw.kelompok.toLowerCase(), kp);

        const ada = qNik.get(v.nik);
        if (ada) {
          hasil.diperbarui++;
          if (commit) updPenerima.run(kp.id, v.nomor_bnba, v.nama, ada.id);
        } else {
          hasil.baru++;
          if (commit) insLaporan.run(insPenerima.run(kp.id, v.nomor_bnba, v.nama, v.nik).lastInsertRowid);
        }
        if (hasil.contoh.length < 10) hasil.contoh.push({ baris: i, kelompok: raw.kelompok, kelurahan: kel.nama, ...v, status: ada ? 'perbarui' : 'baru' });
      } catch (e) {
        if (!(e instanceof ValidationError)) throw e;
        hasil.gagal.push({ baris: i, pesan: e.message });
      }
    }
    return hasil;
  };

  // Selalu cek dulu tanpa menulis. Impor hanya disimpan jika SEMUA baris valid (semua-atau-tidak-sama-sekali).
  const cek = jalankan(false);
  if (!commit || cek.gagal.length) {
    return res.status(commit && cek.gagal.length ? 400 : 200).json({
      mode: 'preview', ...cek,
      ...(commit ? { error: 'Impor dibatalkan: masih ada baris yang gagal. Perbaiki lalu ulangi.' } : {}),
    });
  }
  const hasil = db.transaction(() => jalankan(true))();
  res.json({ mode: 'commit', ...hasil });
}));

r.get('/import/template', wrap(async (req, res) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Data Penerima');
  ws.columns = KOLOM.map((k) => ({ header: k.label, key: k.key, width: k.key === 'nama' ? 32 : 22 }));
  ws.getColumn('nik').numFmt = '@'; // NIK sebagai TEKS agar 16 digit tidak terpotong Excel
  ws.getColumn('nomor_bnba').numFmt = '@';
  ws.addRow({ kelompok: 'Tumbak Ulas 1', kelurahan: 'Tumbak Ulas', nomor_bnba: '1205', nama: 'Contoh Nama', nik: '1672020000000000' });
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B3D91' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  const ref = wb.addWorksheet('Daftar Kelurahan');
  ref.columns = [{ header: 'Kecamatan', width: 24 }, { header: 'Kelurahan', width: 24 }];
  db.prepare('SELECT kc.nama k, kl.nama l FROM kelurahan kl JOIN kecamatan kc ON kc.id = kl.kecamatan_id ORDER BY kc.nama, kl.nama')
    .all().forEach((x) => ref.addRow([x.k, x.l]));
  ref.getRow(1).font = { bold: true };

  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="template_import_penerima.xlsx"' });
  await wb.xlsx.write(res);
  res.end();
}));

r.get('/export/penerima.xlsx', wrap(async (req, res) => {
  const rows = db.prepare(`
    SELECT kp.nama kelompok, kl.nama kelurahan, kc.nama kecamatan, p.nomor_bnba, p.nama, p.nik,
      (SELECT COUNT(*) FROM foto_material f JOIN laporan l ON l.id = f.laporan_id WHERE l.penerima_id = p.id) jumlah_foto
    FROM penerima p JOIN kelompok kp ON kp.id = p.kelompok_id JOIN kelurahan kl ON kl.id = kp.kelurahan_id
    JOIN kecamatan kc ON kc.id = kl.kecamatan_id ORDER BY kc.nama, kl.nama, kp.nama, p.nama`).all();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Penerima');
  ws.columns = [
    { header: 'Nama Kelompok', key: 'kelompok', width: 20 }, { header: 'Kelurahan', key: 'kelurahan', width: 20 },
    { header: 'Kecamatan', key: 'kecamatan', width: 20 }, { header: 'Nomor BNBA', key: 'nomor_bnba', width: 14 },
    { header: 'Nama Penerima Bantuan', key: 'nama', width: 30 }, { header: 'NIK', key: 'nik', width: 20, style: { numFmt: '@' } },
    { header: 'Jumlah Foto', key: 'jumlah_foto', width: 12 },
  ];
  rows.forEach((x) => ws.addRow(x));
  ws.getRow(1).font = { bold: true };
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="data_penerima.xlsx"' });
  await wb.xlsx.write(res);
  res.end();
}));

module.exports = r;
