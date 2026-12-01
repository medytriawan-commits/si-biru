// Generator file Word (.docx) — meniru layout contoh "FOTO MATERIAL TAHAP I".
// A4, margin 1 inci, kop: 3 baris judul rata tengah + 4 baris identitas rata kiri
// (label, tab, ": nilai"), semua tebal Arial 11pt; keterangan foto Calibri 11pt. Tabel 2 kolom bergaris
// (lebar 9634 dxa: 5098 + 4536): baris foto (min. 2835 dxa) lalu baris keterangan
// (469 dxa), 3 pasang baris = 6 foto per halaman.
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  AlignmentType, WidthType, BorderStyle, VerticalAlign, HeightRule, TabStopType,
} = require('docx');
const sharp = require('sharp');
const config = require('../config');
const { paginate } = require('./data');

const FONT = 'Calibri'; // keterangan foto
const FONT_KOP = 'Arial'; // kop laporan
const SIZE = 22; // half-points → 11pt (sama dengan contoh)
const TAB_POS = 2835; // posisi titik dua identitas (±1,97 inci, sama dengan contoh)
const COLS = [5098, 4536]; // dxa, sama dengan dokumen contoh
// ===== UKURAN FOTO DI WORD (ubah di sini) =====
const FOTO_LEBAR_CM = 4;
const FOTO_TINGGI_CM = 5;
// ===============================================
const CM_TO_PX = 96 / 2.54; // pustaka docx memakai piksel 96 dpi
const FOTO_PX = { width: FOTO_LEBAR_CM * CM_TO_PX, height: FOTO_TINGGI_CM * CM_TO_PX };
// Resolusi hasil potong: 300 dpi agar tetap tajam saat dicetak
const FOTO_300DPI = { width: Math.round((FOTO_LEBAR_CM / 2.54) * 300), height: Math.round((FOTO_TINGGI_CM / 2.54) * 300) };

const border = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const borders = { top: border, bottom: border, left: border, right: border };

/** Memotong foto ke rasio lebar:tinggi yang ditentukan (bagian tengah dipertahankan), agar tidak gepeng. */
async function potongFoto(file) {
  return sharp(file)
    .resize({ ...FOTO_300DPI, fit: 'cover', position: 'centre' })
    .jpeg({ quality: 85 })
    .toBuffer();
}

function kop(lap, pageBreakBefore) {
  const run = (text) => new TextRun({ text, bold: true, font: FONT_KOP, size: SIZE });
  const judul = lap.baris.map((text, i) => new Paragraph({
    alignment: AlignmentType.CENTER,
    pageBreakBefore: pageBreakBefore && i === 0,
    spacing: { after: 0 },
    children: [run(text)],
  }));
  const kosong = () => new Paragraph({ spacing: { after: 0 }, children: [run('')] });
  const identitas = lap.identitas.map(([k, v]) => new Paragraph({
    spacing: { after: 0 },
    tabStops: [{ type: TabStopType.LEFT, position: TAB_POS }],
    children: [run(k), new TextRun({ text: '\t', bold: true, font: FONT_KOP, size: SIZE }), run(`: ${v}`)],
  }));
  return [...judul, kosong(), ...identitas, kosong()];
}

const cell = (width, children) => new TableCell({
  borders,
  width: { size: width, type: WidthType.DXA },
  verticalAlign: VerticalAlign.CENTER,
  margins: { top: 40, bottom: 40, left: 80, right: 80 },
  children,
});

function fotoCell(foto, width) {
  const children = [];
  if (foto) {
    if (foto.buf) {
      children.push(new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new ImageRun({ type: 'jpg', data: foto.buf, transformation: FOTO_PX })],
      }));
    }
  }
  return cell(width, children.length ? children : [new Paragraph({ children: [] })]);
}

function ketCell(foto, width) {
  return cell(width, [new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: foto?.keterangan || '', font: FONT, size: SIZE })],
  })]);
}

function tabelFoto(fotoHalaman) {
  const rows = [];
  const n = Math.max(2, fotoHalaman.length);
  for (let i = 0; i < n; i += 2) {
    const a = fotoHalaman[i];
    const b = fotoHalaman[i + 1];
    rows.push(new TableRow({
      cantSplit: true,
      height: { value: 2835, rule: HeightRule.ATLEAST },
      children: [fotoCell(a, COLS[0]), fotoCell(b, COLS[1])],
    }));
    rows.push(new TableRow({
      cantSplit: true,
      height: { value: 469, rule: HeightRule.ATLEAST },
      children: [ketCell(a, COLS[0]), ketCell(b, COLS[1])],
    }));
  }
  return new Table({
    width: { size: COLS[0] + COLS[1], type: WidthType.DXA },
    columnWidths: COLS,
    rows,
  });
}

/** Bagian dokumen untuk satu laporan (bisa >1 halaman). Halaman baru dimulai lewat
 *  pageBreakBefore pada judul — bukan paragraf page-break terpisah — agar tidak muncul
 *  halaman kosong saat tabel memenuhi halaman. */
function bagianLaporan(lap, isFirstInDoc) {
  return paginate(lap.foto).flatMap((fotoHalaman, idx) => [
    ...kop(lap, !(isFirstInDoc && idx === 0)),
    tabelFoto(fotoHalaman),
  ]);
}

/** Membuat Buffer .docx dari satu atau beberapa laporan (mis. satu kelompok). */
async function buatDocx(daftarLaporan) {
  // Siapkan semua foto: dipotong ke ukuran yang sama sebelum dimasukkan ke Word
  for (const lap of daftarLaporan) {
    for (const foto of lap.foto) {
      const file = path.join(config.uploadDir, foto.file_name);
      foto.buf = fs.existsSync(file) ? await potongFoto(file) : null;
    }
  }
  const children = [];
  daftarLaporan.forEach((lap, i) => children.push(...bagianLaporan(lap, i === 0)));
  // Word mewajibkan paragraf setelah tabel terakhir; dibuat 1pt agar tidak memicu halaman kosong.
  children.push(new Paragraph({ spacing: { before: 0, after: 0, line: 20, lineRule: 'exact' }, children: [new TextRun({ text: '', size: 2 })] }));
  const doc = new Document({
    creator: 'Si-Biru',
    title: 'Foto Material Program Bedah Rumah',
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 }, // A4
          margin: { top: 1440, right: 1440, bottom: 1440, left: 1440, header: 708, footer: 708 },
        },
      },
      children,
    }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { buatDocx };
