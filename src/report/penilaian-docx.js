// Generator Word "Lembar Foto Penilaian Komponen Rumah & Keswadayaan".
// A4 tegak, 2 halaman per penerima, tabel 3 kolom. SEMUA foto dicetak tepat 4 cm (lebar) x 5 cm (tinggi).
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  AlignmentType, WidthType, BorderStyle, VerticalAlign, HeightRule, TabStopType, TableLayoutType,
} = require('docx');
const config = require('../config');
const { JUDUL, BAGIAN } = require('./penilaian-slot');

const FOTO_CM = { lebar: 4, tinggi: 5 };
const EMU_PER_CM = 360000;
const EMU_PER_PX = 9525; // satuan yang dipakai pustaka docx
const px = (cm) => (cm * EMU_PER_CM) / EMU_PER_PX;
const piksel300dpi = (cm) => Math.round((cm / 2.54) * 300);

const FONT = 'Tahoma';
const LEBAR = 9864; // lebar area cetak (dxa)
const KOLOM = LEBAR / 3;
const TINGGI_BARIS_FOTO = 3005; // 5,3 cm

const garis = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const nihil = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const bergaris = { top: garis, bottom: garis, left: garis, right: garis };
const tanpaGaris = { top: nihil, bottom: nihil, left: nihil, right: nihil };

const teks = (text, opt = {}) => new TextRun({ text, font: FONT, size: 18, ...opt });
const para = (children, opt = {}) => new Paragraph({ spacing: { before: 0, after: 0 }, ...opt, children });
const jarak = (after = 120) => para([teks('', { size: 8 })], { spacing: { before: 0, after } });

const sel = (width, children, opt = {}) => new TableCell({
  width: { size: width, type: WidthType.DXA },
  borders: bergaris,
  verticalAlign: VerticalAlign.CENTER,
  margins: { top: 40, bottom: 40, left: 80, right: 80 },
  ...opt,
  children,
});

const tabel = (columnWidths, rows, opt = {}) => new Table({
  width: { size: columnWidths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
  columnWidths,
  layout: TableLayoutType.FIXED,
  rows,
  ...opt,
});

function kepala(d) {
  const w = [2300, LEBAR - 2300];
  return tabel(w, [new TableRow({
    height: { value: 567, rule: HeightRule.ATLEAST },
    children: [
      sel(w[0], [para([teks(`No. Urut BNBA : ${d.nomor_bnba}`, { size: 16 })])]),
      sel(w[1], [para([teks(JUDUL, { bold: true, size: 21 })], { alignment: AlignmentType.CENTER })], { borders: { ...tanpaGaris, left: garis } }),
    ],
  })], { borders: { ...tanpaGaris, insideHorizontal: nihil, insideVertical: nihil } });
}

function identitas(d) {
  return [
    ['Nama KK', d.nama], ['NIK', d.nik], ['Alamat KK', d.alamat], ['RT/RW', d.rt_rw],
    ['Desa/Kelurahan', d.kelurahan], ['Kecamatan', d.kecamatan.toUpperCase()],
    ['Kabupaten', d.kabupaten], ['Provinsi', d.provinsi],
  ].map(([label, nilai]) => para([teks(label), teks('\t:\t'), teks(nilai || '')], {
    tabStops: [{ type: TabStopType.LEFT, position: 1814 }, { type: TabStopType.LEFT, position: 2041 }],
    indent: { left: 2041, hanging: 2041 },
  }));
}

/** Foto disesuaikan ke rasio 4:5. mode 'penuh' = potong tengah; 'utuh' = seluruh foto + tepi putih. */
async function siapkanFoto(foto, mode) {
  const file = path.join(config.uploadDir, foto.file_name);
  if (!fs.existsSync(file)) return null;
  return sharp(file)
    .resize(piksel300dpi(FOTO_CM.lebar), piksel300dpi(FOTO_CM.tinggi), {
      fit: mode === 'utuh' ? 'contain' : 'cover', position: 'centre', background: '#ffffff',
    })
    .jpeg({ quality: 85 })
    .toBuffer();
}

async function selFoto(foto, mode) {
  const data = foto ? await siapkanFoto(foto, mode) : null;
  const isi = data
    ? [new ImageRun({ type: 'jpg', data, transformation: { width: px(FOTO_CM.lebar), height: px(FOTO_CM.tinggi) } })]
    : [];
  return sel(KOLOM, [para(isi, { alignment: AlignmentType.CENTER })]);
}

/** Tabel berisi pasangan baris: judul komponen, lalu foto (3 kolom). */
async function tabelSlot(slot, foto, mode) {
  const rows = [];
  for (let i = 0; i < slot.length; i += 3) {
    const tiga = slot.slice(i, i + 3);
    rows.push(new TableRow({
      cantSplit: true,
      height: { value: 300, rule: HeightRule.ATLEAST },
      children: tiga.map(([, label]) => sel(KOLOM, [para([teks(label, { bold: true, size: 16 })], { alignment: AlignmentType.CENTER, keepNext: true })])),
    }));
    const cells = [];
    for (const [kode] of tiga) cells.push(await selFoto(foto[kode], mode));
    rows.push(new TableRow({ cantSplit: true, height: { value: TINGGI_BARIS_FOTO, rule: HeightRule.ATLEAST }, children: cells }));
  }
  return tabel([KOLOM, KOLOM, KOLOM], rows);
}

async function halamanPenerima(d, mode) {
  const [eksisting, komponen] = BAGIAN;
  const judulBagian = (t, opt) => para([teks(t, { bold: true })], { keepNext: true, ...opt });
  return [
    kepala(d),
    jarak(160),
    ...identitas(d),
    jarak(100),
    judulBagian(eksisting.judul),
    para([teks(eksisting.catatan, { size: 16 })], { indent: { left: 227 }, spacing: { after: 60 }, keepNext: true }),
    await tabelSlot(eksisting.slot, d.foto, mode),
    jarak(100),
    judulBagian(komponen.judul, { spacing: { after: 60 } }),
    await tabelSlot(komponen.slot.slice(0, 6), d.foto, mode),
    // Halaman 2
    para([teks(`No. Urut BNBA : ${d.nomor_bnba}   |   Nama KK : ${d.nama}`, { size: 16 })], {
      pageBreakBefore: true, alignment: AlignmentType.RIGHT, spacing: { after: 100 },
    }),
    await tabelSlot(komponen.slot.slice(6), d.foto, mode),
  ];
}

/** Buffer .docx untuk satu atau banyak penerima (tiap penerima = 1 section, mulai di halaman baru). */
async function buatDocxPenilaian(daftar, mode = 'penuh') {
  const sections = [];
  for (const d of daftar) {
    sections.push({
      properties: {
        page: {
          size: { width: 11906, height: 16838 }, // A4
          margin: { top: 794, bottom: 680, left: 1021, right: 1021, header: 340, footer: 340 },
        },
      },
      children: await halamanPenerima(d, mode),
    });
  }
  const doc = new Document({
    creator: 'Si-Biru',
    title: JUDUL,
    styles: { default: { document: { run: { font: FONT, size: 18 } } } },
    sections,
  });
  return Packer.toBuffer(doc);
}

module.exports = { buatDocxPenilaian, FOTO_CM };

const doc = new Document({
    creator: 'Si-Biru',
    title: JUDUL,
    styles: { default: { document: { run: { font: FONT, size: 18 } } } },
    sections,
  });
  return Packer.toBuffer(doc);
}

module.exports = { buatDocxPenilaian, FOTO_CM };
