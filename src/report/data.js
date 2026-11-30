const db = require('../db');

const ROMAWI = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const romawi = (n) => ROMAWI[n] || String(n);

const qLaporan = db.prepare(`
  SELECT l.id AS laporan_id, l.tahap, l.program,
         p.id AS penerima_id, p.nama, p.nik, p.nomor_bnba,
         kp.nama AS kelompok, kl.nama AS kelurahan, kc.label AS kecamatan_label
  FROM laporan l
  JOIN penerima p ON p.id = l.penerima_id
  JOIN kelompok kp ON kp.id = p.kelompok_id
  JOIN kelurahan kl ON kl.id = kp.kelurahan_id
  JOIN kecamatan kc ON kc.id = kl.kecamatan_id
  WHERE l.id = ?`);

const qFoto = db.prepare(
  'SELECT id, keterangan, file_name, width, height FROM foto_material WHERE laporan_id = ? ORDER BY urutan, id'
);

/** Mengambil satu laporan lengkap dengan foto-fotonya. */
function getLaporanLengkap(laporanId) {
  const lap = qLaporan.get(laporanId);
  if (!lap) return null;
  lap.foto = qFoto.all(laporanId);
  lap.judulTahap = `FOTO MATERIAL TAHAP ${romawi(lap.tahap)}`;
  lap.baris = [
    lap.judulTahap,
    lap.program.toUpperCase(),
    `KELURAHAN ${lap.kelurahan.toUpperCase()} KEC ${lap.kecamatan_label.toUpperCase()}`,
  ];
  lap.identitas = [
    ['Nama Kelompok', lap.kelompok],
    ['Nomor BNBA', lap.nomor_bnba],
    ['Nama Penerima Bantuan', lap.nama],
    ['NIK', lap.nik],
  ];
  return lap;
}

/** Membagi foto per halaman (default 6 foto = 3 baris x 2 kolom, seperti contoh). */
function paginate(foto, perHalaman = 6) {
  const pages = [];
  for (let i = 0; i < foto.length; i += perHalaman) pages.push(foto.slice(i, i + perHalaman));
  return pages.length ? pages : [[]];
}

module.exports = { getLaporanLengkap, paginate, romawi };
