// Daftar kotak foto pada "Lembar Foto Penilaian Komponen Rumah & Keswadayaan",
// urutan & pembagian halaman mengikuti formulir Excel.
const JUDUL = 'Lembar Foto Penilaian Komponen Rumah & Keswadayaan';

const BAGIAN = [
  {
    judul: 'I. RUMAH EKSISTING',
    catatan: 'Foto rumah secara utuh, bagian atap dan bawah rumah tidak terpotong',
    slot: [
      ['tampak_depan', 'Tampak Depan'],
      ['tampak_samping', 'Tampak Samping'],
      ['tampak_menyamping', 'Tampak Depan Menyamping'],
    ],
  },
  {
    judul: 'II. KOMPONEN RUMAH',
    catatan: '',
    slot: [
      ['pondasi', 'Pondasi'], ['sloof', 'Sloof'], ['kolom', 'Kolom'],
      ['ring_balok', 'Ring Balok'], ['rangka_atap', 'Rangka Atap'], ['dinding', 'Dinding'],
      ['lantai', 'Lantai'], ['penutup_atap', 'Penutup Atap'], ['air_minum', 'Akses Air Minum'],
      ['sanitasi', 'Akses Sanitasi'], ['pencahayaan', 'Pencahayaan'], ['penghawaan', 'Penghawaan'],
    ],
  },
];

const SEMUA_SLOT = BAGIAN.flatMap((b) => b.slot.map(([kode]) => kode));

module.exports = { JUDUL, BAGIAN, SEMUA_SLOT };
