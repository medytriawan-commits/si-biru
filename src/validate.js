// Aturan validasi data penerima.
class ValidationError extends Error {
  constructor(message) { super(message); this.status = 400; }
}

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

function normNik(v) {
  // Terima angka/teks; buang spasi, titik, tanda kutip pembuka Excel.
  return String(v ?? '').replace(/[\s.'`-]/g, '');
}

function validasiPenerima({ nama, nik, nomor_bnba }) {
  const out = { nama: clean(nama), nik: normNik(nik), nomor_bnba: clean(nomor_bnba) };
  if (!out.nama) throw new ValidationError('Nama Penerima Bantuan wajib diisi.');
  if (out.nama.length > 120) throw new ValidationError('Nama Penerima Bantuan terlalu panjang.');
  if (!/^\d{16}$/.test(out.nik)) throw new ValidationError(`NIK "${out.nik}" harus 16 digit angka.`);
  if (!out.nomor_bnba) throw new ValidationError('Nomor BNBA wajib diisi.');
  if (out.nomor_bnba.length > 40) throw new ValidationError('Nomor BNBA terlalu panjang.');
  return out;
}

/** "Tumbak Ulas 1" -> "Tumbak Ulas" (untuk menebak kelurahan dari nama kelompok). */
function tebakKelurahan(namaKelompok) {
  return clean(namaKelompok).replace(/\s*\d+[A-Za-z]?$/, '');
}

module.exports = { ValidationError, clean, normNik, validasiPenerima, tebakKelurahan };
