// Data referensi wilayah Kota Pagar Alam, Sumatera Selatan (kode Kemendagri 16.72).
// `label` = cara penulisan kecamatan di kop laporan (mengikuti contoh: "KEC PAGARALAM SELATAN").
// Kelurahan bertanda `verifikasi: true` belum dipastikan dari sumber resmi
// dan sengaja TIDAK di-seed; tambahkan lewat menu Master Data setelah dicek
// ke Kepmendagri kode & data wilayah terbaru.

module.exports = [
  {
    kode: '16.72.01', nama: 'Pagar Alam Utara', label: 'PAGARALAM UTARA',
    kelurahan: [
      'Alun Dua', 'Bangun Jaya', 'Bangun Rejo', 'Beringin Jaya', 'Curup Jare',
      'Dempo Makmur', 'Kuripan Babas', 'Pagar Alam', 'Selibar', 'Sukorejo',
    ],
  },
  {
    kode: '16.72.02', nama: 'Pagar Alam Selatan', label: 'PAGARALAM SELATAN',
    // 8 kelurahan menurut BPS; 6 di bawah ini sudah terverifikasi.
    kelurahan: [
      'Besemah Serasan', 'Nendagung', 'Sidorejo', 'Tebat Giri Indah',
      'Tumbak Ulas', 'Ulu Rurah',
    ],
  },
  {
    kode: '16.72.03', nama: 'Dempo Utara', label: 'DEMPO UTARA',
    kelurahan: [
      'Agung Lawangan', 'Bumi Agung', 'Burung Dinang', 'Jangkar Mas',
      'Muara Siban', 'Pagar Wangi', 'Reba Tinggi',
    ],
  },
  {
    kode: '16.72.04', nama: 'Dempo Selatan', label: 'DEMPO SELATAN',
    kelurahan: ['Atung Bungsu', 'Kance Diwe', 'Lubuk Buntak', 'Penjalang', 'Prahu Dipo'],
  },
  {
    kode: '16.72.05', nama: 'Dempo Tengah', label: 'DEMPO TENGAH',
    // 5 kelurahan menurut BPS; 3 di bawah ini sudah terverifikasi.
    kelurahan: ['Candi Jaya', 'Karang Dalo', 'Pelang Kenidai'],
  },
];
