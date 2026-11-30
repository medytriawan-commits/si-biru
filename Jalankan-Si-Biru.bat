@echo off
title Si-Biru
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Unduh versi 22 LTS di https://nodejs.org lalu jalankan file ini lagi.
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 (
  echo Versi Node.js terlalu lama. Pasang Node.js 22 LTS atau lebih baru dari https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo Pemasangan pertama: mengunduh komponen aplikasi, mohon tunggu...
  call npm install
  if errorlevel 1 (
    echo.
    echo Pemasangan gagal. Lihat bagian "Masalah umum" di panduan.
    pause
    exit /b 1
  )
)

echo.
echo Si-Biru sedang dijalankan. Browser akan terbuka otomatis.
echo JANGAN tutup jendela ini selama aplikasi dipakai. Tekan Ctrl+C untuk berhenti.
echo.
start "" cmd /c "timeout /t 4 >nul & start http://localhost:3000"
call npm start
pause
