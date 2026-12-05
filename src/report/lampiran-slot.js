// "Lampiran Foto Surat Pernyataan Menempati Rumah Tidak Layak Huni dan Tanah".
// Daftar kotak foto & ukurannya pada formulir (1 halaman A4 per penerima).
const JUDUL = ['LAMPIRAN FOTO SURAT PERNYATAAN MENEMPATI', 'RUMAH TIDAK LAYAK HUNI DAN TANAH'];
const SUBJUDUL = ['FOTO KOMPONEN YANG TIDAK MEMENUHI ATAU TIDAK TERPENUHI SALAH', 'SATU PERSYARATAN RUMAH LAYAK HUNI'];

const BAGIAN = [
  {
    judul: 'Komponen yang tidak memenuhi syarat',
    kolom: 3,
    foto: { lebar: 4.7, tinggi: 3.6 }, // cm
    slot: [
      ['struktur', 'Struktur'],
      ['kenyamanan', 'Kenyamanan Rumah'],
      ['non_struktur', 'Non Struktur'],
    ],
  },
  {
    judul: 'Tampak rumah',
    kolom: 2,
    foto: { lebar: 5.4, tinggi: 4.0 }, // cm
    slot: [
      ['depan', 'Tampak depan rumah'],
      ['belakang', 'Tampak belakang rumah'],
      ['samping', 'Tampak Samping Rumah'],
      ['mck', 'Sisi lain dari foto di atas/MCK'],
    ],
  },
];

const SEMUA_SLOT = BAGIAN.flatMap((b) => b.slot.map(([kode]) => kode));

module.exports = { JUDUL, SUBJUDUL, BAGIAN, SEMUA_SLOT };
