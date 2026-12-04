# Si-Biru — Laporan Foto Material Program Bedah Rumah

Aplikasi web untuk membuat laporan **"FOTO MATERIAL TAHAP I/II/…"** Program Bedah Rumah Kota Pagar Alam
dalam bentuk **file Word (.docx) yang bisa diunduh dan dicetak**, dengan layout persis seperti contoh
(kop judul + identitas penerima, tabel foto 2 kolom, 6 foto per halaman A4).

Data penerima (Nama Kelompok, Nomor BNBA, Nama Penerima Bantuan, NIK) bisa diimpor dari Excel/CSV.
Aturan lengkap proyek ada di [`rules.md`](rules.md).

## Fitur
- Login (admin / operator), password terenkripsi bcrypt, sesi 12 jam.
- Impor Excel/CSV + pratinjau + validasi (NIK 16 digit, duplikat, kelurahan harus terdaftar). Template Excel tersedia.
- Master wilayah: 5 kecamatan & kelurahan Kota Pagar Alam (bisa ditambah/diubah admin).
- Unggah banyak foto sekaligus (drag & drop), isi keterangan material, atur urutan, hapus.
  Foto otomatis diputar sesuai EXIF dan dikompres (maks. 1600 px).
- **Unduh Word** per penerima/tahap, atau **satu file per kelompok**.
- **Lembar Foto Penilaian Komponen Rumah & Keswadayaan**: 15 kotak foto per penerima, unduh Word dengan
  ukuran foto cetak seragam 4 cm × 5 cm (per penerima atau gabungan).
- **Cetak** langsung dari browser (halaman A4 siap cetak / simpan PDF).
- Ekspor seluruh data penerima ke Excel.

## Menjalankan di komputer sendiri
Butuh Node.js 22.13+ (tidak perlu Visual Studio/Python).
```bash
npm install
npm run dev          # http://localhost:3000  (login awal: admin / admin123)
```
Data (database SQLite + foto) tersimpan di folder `./data`.

Di Windows cukup klik dua kali **`Jalankan-Si-Biru.bat`** (otomatis `npm install` saat pertama, lalu membuka browser).
Lupa password: `npm run reset-password -- admin PasswordBaru123`.

## Online-kan (pilih salah satu)

### A. VPS sendiri (disarankan) — Docker + Caddy (HTTPS otomatis)
Kebutuhan: VPS Ubuntu 22.04+ (1 vCPU / 1 GB RAM cukup), domain/subdomain yang diarahkan (A record) ke IP VPS.
```bash
# 1) Pasang Docker
curl -fsSL https://get.docker.com | sh

# 2) Salin proyek ke server, mis. /opt/si-biru, lalu:
cd /opt/si-biru
cp .env.example .env
nano .env     # isi SESSION_SECRET (acak 64 karakter) & ADMIN_PASSWORD
docker compose up -d --build

# 3) HTTPS dengan Caddy
sudo apt install -y caddy
echo 'sibiru.domainanda.go.id {
  reverse_proxy 127.0.0.1:3000
  request_body { max_size 200MB }
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```
Buka `https://sibiru.domainanda.go.id`, login sebagai admin, **segera ganti password** (menu Pengguna).

Backup harian (database + foto):
```bash
sudo apt install -y sqlite3
# data volume Docker ada di: docker volume inspect si-biru_sibiru-data → "Mountpoint"
sudo crontab -e
0 2 * * * /opt/si-biru/scripts/backup.sh /var/lib/docker/volumes/si-biru_sibiru-data/_data /opt/backup
```

### B. Railway / Render / layanan PaaS lain
1. Push proyek ini ke repository GitHub (file `.env` jangan ikut — sudah di `.gitignore`).
2. Buat service baru dari repo → layanan akan membaca `Dockerfile` otomatis.
3. Tambahkan **Volume / Persistent Disk** yang di-mount ke **`/data`**.
   Tanpa volume, database & foto **hilang** setiap redeploy. Pastikan paket yang dipilih mendukung volume.
4. Isi environment variables: `SESSION_SECRET`, `ADMIN_PASSWORD`, `TRUST_PROXY=1`.
5. Deploy, lalu pasang domain di pengaturan layanan.

## Struktur
```
src/
  server.js          Express, keamanan (helmet, sesi cookie)
  config.js          Konfigurasi dari environment
  sqlite.js          Pembungkus SQLite bawaan Node (node:sqlite)
  db.js              Skema SQLite + seed wilayah & admin
  seed-data.js       Daftar kecamatan/kelurahan Kota Pagar Alam
  validate.js        Aturan validasi (NIK, BNBA, nama)
  auth.js            Login & hak akses
  routes/api.js      REST API
  routes/import.js   Impor/ekspor Excel & CSV
  report/data.js     Data laporan + paginasi 6 foto/halaman
  report/docx.js     Generator Word (.docx)
  report/print.js    Halaman cetak HTML (A4)
public/              Frontend (HTML/CSS/JS tanpa build)
```
