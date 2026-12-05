// Pengolahan data identitas untuk Lampiran Foto RTLH.
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** "1945-07-01" -> "01 Juli 1945". Teks kosong / tidak valid -> ''. */
function tanggalIndonesia(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m || !BULAN[m[2] - 1]) return '';
  return `${m[3]} ${BULAN[m[2] - 1]} ${m[1]}`;
}

/** true bila "YYYY-MM-DD" adalah tanggal yang benar-benar ada. */
function tanggalSah(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso);
}

/**
 * Tanggal lahir dari NIK (digit 7-12 = HHBBTT; perempuan: hari + 40).
 * Abad ditebak dengan anggapan penerima berusia minimal 17 tahun.
 */
function tanggalLahirDariNik(nik, tahunKini = new Date().getFullYear()) {
  const m = /^\d{6}(\d{2})(\d{2})(\d{2})\d{4}$/.exec(String(nik || ''));
  if (!m) return '';
  let hari = Number(m[1]);
  if (hari > 40) hari -= 40;
  const yy = Number(m[3]);
  const tahun = 2000 + yy <= tahunKini - 17 ? 2000 + yy : 1900 + yy;
  const iso = `${tahun}-${m[2]}-${String(hari).padStart(2, '0')}`;
  return tanggalSah(iso) ? iso : '';
}

/** Gabungkan alamat + "003/002" menjadi "Gang Serasan RT 003 RW 002". */
function gabungAlamat(alamat, rtRw) {
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(rtRw || '');
  const rt = m ? `RT ${m[1]} RW ${m[2]}` : String(rtRw || '').trim();
  if (!alamat) return rt;
  if (!rt || /\bRT\b/i.test(alamat)) return alamat;
  return `${alamat} ${rt}`;
}

module.exports = { tanggalIndonesia, tanggalSah, tanggalLahirDariNik, gabungAlamat };
