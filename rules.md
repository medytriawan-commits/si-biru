# rules.md — Si-Biru (Sistem Laporan Foto Material Bedah Rumah)

Dokumen ini adalah aturan baku proyek. Semua pengembangan (manusia maupun AI assistant)
**wajib** mengikuti aturan di bawah. Jika ada perubahan kebutuhan, perbarui dokumen ini lebih dulu.

---

## 1. Tujuan

Membangun aplikasi web fullstack untuk menghasilkan laporan **"FOTO MATERIAL TAHAP …"
Program Bedah Rumah** di Kota Pagar Alam, Sumatera Selatan, dalam bentuk **file Word (.docx)**
yang bisa diunduh dan dicetak, dengan tata letak **identik** dengan dokumen contoh
(`1._Cifrianus-new.docx`).

Data yang dikelola/diimpor:

| Field | Keterangan |
|---|---|
| **Nama Kelompok** | Nama kelompok penerima, mis. `Tumbak Ulas 1`. Setiap kelompok milik **satu kelurahan** di Kota Pagar Alam. |
| **Nomor BNBA** | Nomor urut By Name By Address, mis. `1205`. |
| **Nama Penerima Bantuan** | Nama lengkap penerima. |
| **NIK** | Nomor Induk Kependudukan, 16 digit. |

Ditambah per laporan: **tahap** (I, II, …), **nama program** (default `PROGRAM BEDAH RUMAH`),
dan **foto material + keterangan** (mis. `Semen 39 zak`).

---

## 2. Stack teknologi (jangan diganti tanpa alasan kuat)

| Lapisan | Pilihan | Alasan |
|---|---|---|
| Runtime | Node.js ≥ 22.13 | Satu bahasa untuk backend & frontend; punya SQLite bawaan |
| Backend | Express 4 | Sederhana, stabil |
| Database | SQLite bawaan Node (`node:sqlite`, mode WAL) lewat `src/sqlite.js` | Tanpa server DB terpisah dan **tanpa kompilasi native** (tidak butuh Visual Studio di Windows). Cukup untuk ribuan penerima; bisa dimigrasi ke PostgreSQL jika > 1 server. |
| Generator Word | `docx` (npm) | Membuat .docx asli dari kode, tanpa Microsoft Word |
| Olah foto | `sharp` | Rotasi EXIF + kompres |
| Excel/CSV | `exceljs` | Impor & ekspor |
| Auth | `cookie-session` + `bcryptjs` | Sesi cookie bertanda tangan, password di-hash |
| Keamanan | `helmet`, `express-rate-limit` | Header keamanan, batas percobaan login |
| Frontend | HTML + CSS + JavaScript murni (tanpa build step) | Mudah dirawat, ringan di jaringan daerah |
| Deploy | Docker (+ Caddy/Nginx HTTPS) | Sama persis antara lokal & server |

**Aturan dependensi:** jangan menambah paket npm yang perlu dikompilasi saat `npm install`
(node-gyp / Visual Studio). Operator memasang aplikasi di laptop Windows biasa. Paket dengan
binary siap pakai per platform (mis. `sharp`) boleh.

---

## 3. Struktur folder

```
src/
  server.js          entry point
  config.js          semua konfigurasi dari environment variable (tidak ada nilai rahasia di kode)
  sqlite.js          pembungkus node:sqlite (transaction, pragma, deteksi constraint)
  db.js              skema + seed (idempoten)
  seed-data.js       referensi kecamatan/kelurahan
  validate.js        SEMUA aturan validasi data penerima
  auth.js            login & middleware hak akses
  routes/api.js      REST API
  routes/import.js   impor/ekspor Excel & CSV
  report/data.js     query laporan + paginasi
  report/docx.js     generator Word
  report/print.js    halaman cetak HTML
public/              index.html, style.css, app.js
scripts/backup.sh    backup database + foto
data/                (runtime, tidak di-commit) si-biru.sqlite + uploads/
```

Aturan:
- Logika validasi **hanya** di `validate.js` — dipakai bersama oleh form manual dan impor.
- Layout laporan **hanya** di `report/`. Word (`docx.js`) dan cetak HTML (`print.js`) harus selalu sama tampilannya.
- Jangan menaruh SQL di frontend atau logika tampilan di backend.

---

## 4. Model data

```
kecamatan (id, kode, nama UNIQUE, label)          ← label = teks setelah "KEC " di kop
   └─ kelurahan (id, kecamatan_id, nama)           UNIQUE(kecamatan_id, nama)
        └─ kelompok (id, kelurahan_id, nama UNIQUE)
             └─ penerima (id, kelompok_id, nomor_bnba, nama, nik UNIQUE len=16)
                  └─ laporan (id, penerima_id, tahap 1..10, program)   UNIQUE(penerima_id, tahap)
                       └─ foto_material (id, laporan_id, urutan, keterangan, file_name, width, height)
users (id, username UNIQUE, nama, password_hash, role ∈ {admin, operator})
```

- Kelurahan/kelompok yang masih dipakai **tidak boleh dihapus** (FK `RESTRICT`).
- Menghapus penerima/laporan **ikut menghapus** foto (DB `CASCADE` + file fisik).
- Penerima baru otomatis mendapat laporan **Tahap I**.

### 4.1 Data referensi wilayah Kota Pagar Alam (kode Kemendagri 16.72)

| Kecamatan | Kode | Label di kop | Kelurahan (seed) |
|---|---|---|---|
| Pagar Alam Utara | 16.72.01 | PAGARALAM UTARA | Alun Dua, Bangun Jaya, Bangun Rejo, Beringin Jaya, Curup Jare, Dempo Makmur, Kuripan Babas, Pagar Alam, Selibar, Sukorejo (10) |
| Pagar Alam Selatan | 16.72.02 | PAGARALAM SELATAN | Besemah Serasan, Nendagung, Sidorejo, Tebat Giri Indah, Tumbak Ulas, Ulu Rurah (6 dari 8) |
| Dempo Utara | 16.72.03 | DEMPO UTARA | Agung Lawangan, Bumi Agung, Burung Dinang, Jangkar Mas, Muara Siban, Pagar Wangi, Reba Tinggi (7) |
| Dempo Selatan | 16.72.04 | DEMPO SELATAN | Atung Bungsu, Kance Diwe, Lubuk Buntak, Penjalang, Prahu Dipo (5) |
| Dempo Tengah | 16.72.05 | DEMPO TENGAH | Candi Jaya, Karang Dalo, Pelang Kenidai (3 dari 5) |

> ⚠️ Total resmi 35 kelurahan. **4 kelurahan belum di-seed** (2 di Pagar Alam Selatan, 2 di Dempo Tengah)
> karena namanya belum terverifikasi dari sumber resmi. Admin menambahkannya lewat menu **Master Wilayah**
> setelah dicocokkan dengan Kepmendagri tentang Kode dan Data Wilayah Administrasi Pemerintahan terbaru.
> Ejaan nama kelurahan juga perlu dicek ulang terhadap dokumen resmi Pemkot.

---

## 5. Aturan validasi

| Field | Aturan |
|---|---|
| NIK | Wajib, **tepat 16 digit angka**, unik di seluruh sistem. Spasi/titik/tanda kutip dibuang otomatis. Disimpan sebagai **TEXT**, bukan angka. |
| Nomor BNBA | Wajib, maks. 40 karakter, disimpan sebagai TEXT (boleh ada huruf/nol di depan). |
| Nama Penerima | Wajib, maks. 120 karakter, spasi ganda dirapikan. |
| Nama Kelompok | Wajib, unik; satu kelompok hanya milik satu kelurahan. |
| Kelurahan | Harus ada di master wilayah. |
| Tahap | Bilangan bulat 1–10, ditampilkan dalam angka Romawi (I, II, III, …). |
| Keterangan foto | Maks. 120 karakter. |
| File foto | JPG/PNG/WEBP, maks. 15 MB per file (`MAX_UPLOAD_MB`), maks. 20 file per unggahan. |

---

## 6. Aturan impor Excel/CSV

1. Kolom (urutan bebas, header tidak peka huruf besar/kecil, header boleh di salah satu dari 10 baris pertama):
   `Nama Kelompok` · `Kelurahan` (opsional) · `Nomor BNBA` · `Nama Penerima Bantuan` · `NIK`.
2. Jika `Kelurahan` kosong, kelurahan **ditebak dari nama kelompok** dengan membuang angka di belakang
   (`Tumbak Ulas 1` → `Tumbak Ulas`).
3. Kelompok yang belum ada **dibuat otomatis** di kelurahan tersebut.
4. NIK yang sudah ada → data **diperbarui** (nama, BNBA, kelompok), tidak digandakan. NIK ganda di dalam satu file → baris ditolak.
5. Alur selalu **Periksa (pratinjau) → Simpan**. Impor bersifat **semua-atau-tidak-sama-sekali**:
   jika ada satu baris gagal, tidak ada yang disimpan dan semua baris gagal ditampilkan beserta nomornya.
6. CSV: pemisah `,` atau `;` dideteksi otomatis, encoding UTF-8.
7. **Peringatan NIK di Excel**: Excel hanya menyimpan 15 digit angka sehingga digit ke-16 bisa berubah jadi `0`.
   Kolom NIK di template sudah diformat **Teks** — operator wajib memakai template atau memformat kolom sebagai Teks.

---

## 7. Spesifikasi laporan Word (WAJIB identik dengan contoh)

**Halaman**: A4 (11906 × 16838 dxa), margin 1 inci (1440 dxa) di semua sisi, header/footer 708 dxa.

**Kop setiap halaman** (font Arial 11 pt, tebal, spasi sesudah 0):
```
                FOTO MATERIAL TAHAP I                       ← rata tengah, tahap Romawi
                PROGRAM BEDAH RUMAH                         ← rata tengah, nama program (huruf besar)
   KELURAHAN TUMBAK ULAS KEC PAGARALAM SELATAN              ← rata tengah, "KELURAHAN <NAMA> KEC <LABEL>"
(baris kosong)
Nama Kelompok          : Tumbak Ulas 1                      ← rata kiri, tab stop kiri di 2835 dxa
Nomor BNBA             : 1205
Nama Penerima Bantuan  : Cifrianus
NIK                    : 1672020305840004
(baris kosong)
```

**Tabel foto**:
- Gaya bergaris tunggal hitam, lebar total 9634 dxa, 2 kolom **5098 + 4536 dxa**.
- Per pasang foto: **baris foto** (tinggi min. 2835 dxa, foto rata tengah) lalu **baris keterangan**
  (tinggi min. 469 dxa, Calibri 11 pt, rata tengah).
- Ukuran foto maks. ±2,07 × 2,25 inci, **rasio asli dipertahankan** (tidak gepeng).
- **6 foto per halaman** (3 pasang baris). Foto ke-7 dst. pindah ke halaman berikutnya
  dengan **kop diulang lengkap**.
- Urutan foto mengikuti urutan yang diatur pengguna. Sel kosong tetap digambar bergaris bila jumlah foto ganjil.
- Baris tabel tidak boleh terpotong antar halaman (`cantSplit`).
- Halaman baru memakai `pageBreakBefore` pada judul — **jangan** paragraf page-break terpisah
  (menyebabkan halaman kosong).

**Nama file unduhan**: `Foto_Material_Tahap_<n>_<BNBA>_<Nama>.docx`;
per kelompok: `Foto_Material_Tahap_<n>_<Kelompok>.docx` (penerima diurutkan menurut Nomor BNBA, hanya yang punya foto).

**Halaman cetak HTML** (`/api/laporan/:id/cetak`) harus menampilkan layout yang sama dan
`@page { size: A4; margin: 25.4mm }`.

Setiap perubahan pada `report/` **wajib diuji**: generate .docx contoh Cifrianus (8 foto) →
konversi ke PDF (`soffice --headless --convert-to pdf`) → harus **2 halaman**, tanpa halaman kosong,
dan dibandingkan visual dengan file contoh.

---

## 7a. Lembar Foto Penilaian Komponen Rumah & Keswadayaan

Menu tersendiri; data penerima diambil langsung dari tabel `penerima` (sama dengan Ekspor Excel).
Tambahan per penerima: Alamat KK, RT/RW, Kabupaten, Provinsi (`penilaian_kk`) dan 15 foto (`foto_penilaian`, satu per kotak).

- **Ukuran foto cetak wajib tepat: lebar 4 cm × tinggi 5 cm** (1440000 × 1800000 EMU), semua foto sama.
  Mode `penuh` (default) memotong tengah ke rasio 4:5; mode `utuh` menambah tepi putih. Foto tidak boleh gepeng.
- A4 tegak, **2 halaman per penerima**, tabel 3 kolom. Halaman 1: kop, identitas, I. Rumah Eksisting (3 foto),
  II. Komponen Rumah baris 1–2. Halaman 2: baris 3–4. Daftar kotak foto ada di `report/penilaian-slot.js`.
- API: `GET /penilaian`, `GET/PUT /penilaian/:id`, `POST/GET/DELETE /penilaian/:id/foto/:slot`,
  `GET /penilaian/:id/docx?mode=`, `GET /penilaian/docx?mode=&kelurahan_id=&semua=1`.

---

## 8. API (semua di bawah `/api`, JSON, wajib login kecuali `/login`)

| Method | Endpoint | Fungsi | Hak |
|---|---|---|---|
| POST | `/login`, `/logout` | Masuk/keluar | publik |
| GET | `/me` · POST `/me/password` | Profil · ganti password | semua |
| GET | `/stats` | Ringkasan beranda | semua |
| GET | `/kecamatan` · PUT `/kecamatan/:id` | Daftar · ubah label kop | admin untuk ubah |
| GET/POST/PUT/DELETE | `/kelurahan[/:id]` | Master kelurahan | admin untuk ubah |
| GET/POST/PUT | `/kelompok[/:id]` · DELETE | Kelompok | DELETE admin |
| GET/POST | `/penerima` (q, kelurahan_id, kelompok_id, page, limit) | Daftar · tambah | semua |
| GET/PUT | `/penerima/:id` · DELETE | Detail · ubah · hapus | DELETE admin |
| POST | `/penerima/:id/laporan` | Tambah tahap | semua |
| GET/PUT | `/laporan/:id` · DELETE | Laporan + foto · ubah program | DELETE admin |
| POST | `/laporan/:id/foto` (multipart `foto[]`, `keterangan[]`) | Unggah foto | semua |
| PUT/DELETE | `/foto/:id` · GET `/foto/:id/file` | Ubah keterangan · hapus · lihat | semua |
| POST | `/laporan/:id/urutan` `{ids:[]}` | Atur urutan foto | semua |
| GET | `/laporan/:id/docx` · `/laporan/:id/cetak` | Unduh Word · halaman cetak | semua |
| GET | `/kelompok/:id/docx?tahap=` · `/kelompok/:id/cetak?tahap=` | Laporan satu kelompok | semua |
| POST | `/import?mode=preview\|commit` (multipart `file`) | Impor Excel/CSV | semua |
| GET | `/import/template` · `/export/penerima.xlsx` | Template · ekspor | semua |
| GET/POST/DELETE | `/users[/:id]` | Kelola pengguna | admin |

Format error selalu `{ "error": "pesan dalam Bahasa Indonesia" }` dengan status 400/401/403/404/409/500.

---

## 9. Keamanan & perlindungan data pribadi

NIK dan nama penerima adalah **data pribadi** (UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi). Maka:

1. **Semua** endpoint data & foto wajib login; tidak ada halaman publik selain login.
2. Wajib **HTTPS** saat online. Cookie sesi `httpOnly`, `sameSite=lax`, `secure` di production (`TRUST_PROXY=1`).
3. `SESSION_SECRET` ≥ 32 karakter acak dan `ADMIN_PASSWORD` wajib diisi di production — aplikasi menolak start bila kosong.
4. Password di-hash bcrypt; minimal 8 karakter. Login dibatasi 20 percobaan / 15 menit per IP.
5. Peran: **admin** (semua, termasuk hapus & master wilayah & pengguna), **operator** (input, unggah, unduh, cetak).
6. Semua query memakai **prepared statement** (tanpa string concatenation SQL). Semua output HTML di-escape.
7. Nama file foto di server memakai UUID acak, bukan nama asli; foto dikonversi ulang ke JPEG (metadata EXIF/GPS terbuang).
8. File `.env`, folder `data/`, dan backup **tidak boleh** masuk Git.
9. Backup harian database + foto (`scripts/backup.sh`), simpan 14 hari, uji pemulihan minimal sebulan sekali.

---

## 10. Konvensi kode & UI

- Bahasa antarmuka, pesan error, dan nama domain (penerima, kelompok, kelurahan, laporan) memakai **Bahasa Indonesia**.
- JavaScript: CommonJS di backend, indentasi 2 spasi, `const`/`let`, tanpa `var`.
- Handler async dibungkus `wrap()` agar error masuk ke error handler terpusat.
- Konfigurasi hanya lewat environment variable (`config.js`); tidak ada rahasia di kode.
- UI harus nyaman di laptop **dan** ponsel (operator lapangan mengunggah foto dari HP).
- Setiap aksi hapus wajib konfirmasi.

---

## 11. Deployment

| Variabel | Wajib | Keterangan |
|---|---|---|
| `NODE_ENV` | ya | `production` |
| `SESSION_SECRET` | ya | acak ≥ 32 karakter |
| `ADMIN_PASSWORD` | ya (saat DB kosong) | password admin pertama, ganti setelah login |
| `ADMIN_USER` | tidak | default `admin` |
| `DATA_DIR` | tidak | default `./data` (Docker: `/data`) |
| `TRUST_PROXY` | ya jika di balik HTTPS proxy | `1` |
| `PORT` | tidak | default `3000` |
| `MAX_UPLOAD_MB` | tidak | default `15` |

Opsi:
- **VPS + Docker Compose + Caddy** (disarankan; HTTPS otomatis). Lihat `README.md`.
- **PaaS (Railway/Render/dll.)** dengan `Dockerfile` — **wajib** pasang volume persisten di `/data`,
  kalau tidak database & foto hilang setiap deploy.
- Health check: `GET /healthz`.

---

## 12. Definisi selesai (checklist sebelum rilis)

- [ ] Impor contoh (Tumbak Ulas 1 · 1205 · Cifrianus · 1672020305840004) berhasil, NIK tetap 16 digit.
- [ ] Unggah 8 foto contoh → Word 2 halaman, layout sama dengan file contoh, tanpa halaman kosong.
- [ ] Halaman cetak 2 halaman A4.
- [ ] Unduh per kelompok berisi semua penerima berfoto, urut BNBA.
- [ ] Endpoint tanpa login → 401; operator tidak bisa hapus → 403.
- [ ] Production menolak start tanpa `SESSION_SECRET` / `ADMIN_PASSWORD`.
- [ ] HTTPS aktif, backup terjadwal, 4 kelurahan yang belum di-seed sudah ditambahkan & ejaan diverifikasi.
