// Generator Word "Lampiran Foto Surat Pernyataan Menempati Rumah Tidak Layak Huni dan Tanah".
// A4 tegak, 1 halaman per penerima: identitas, tabel 3 foto, tabel 2 x 2 foto, tanda tangan.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  AlignmentType, WidthType, BorderStyle, VerticalAlign, HeightRule, TabStopType, TableLayoutType,
  UnderlineType,
} = require('docx');
const config = require('../config');
const { JUDUL, SUBJUDUL, BAGIAN } = require('./lampiran-slot');
const { tanggalIndonesia } = require('./lampiran-data');

const EMU_PER_CM = 360000;
const EMU_PER_PX = 9525; // satuan yang dipakai pustaka docx
const px = (cm) => (cm * EMU_PER_CM) / EMU_PER_PX;
const piksel = (cm) => Math.round((cm / 2.54) * 220); // 220 dpi: tajam saat dicetak, file tetap kecil
const dxa = (cm) => Math.round((cm / 2.54) * 1440);

const FONT = 'Georgia';
const LEBAR_KOLOM = { 3: dxa(5.0), 2: dxa(5.85) };

const garis = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const bergaris = { top: garis, bottom: garis, left: garis, right: garis };

const teks = (text, opt = {}) => new TextRun({ text, font: FONT, size: 23, ...opt });
const para = (children, opt = {}) => new Paragraph({ spacing: { before: 0, after: 0 }, ...opt, children });
const tengah = (children, opt = {}) => para(children, { alignment: AlignmentType.CENTER, ...opt });
const jarak = (pt) => para([teks('', { size: 2 })], { spacing: { before: 0, after: 0, line: pt * 20, lineRule: 'exact' } });

function identitas(d) {
  const ttl = [d.tempat_lahir, tanggalIndonesia(d.tanggal_lahir)].filter(Boolean).join(' ');
  const posisi = dxa(6.7); // posisi tanda ":"
  const nilaiMulai = posisi + 180;
  return [
    ['Nama', d.nama.toUpperCase()],
    ['Nomor Induk Kependudukan (NIK)', d.nik],
    ['tempat, tanggal lahir', ttl],
    ['pekerjaan', d.pekerjaan],
    ['nomor telepon', d.telepon],
    ['alamat', d.alamat],
  ].map(([label, nilai]) => para([teks(label), teks(`\t:\t${nilai || '-'}`)], {
    tabStops: [{ type: TabStopType.LEFT, position: posisi }, { type: TabStopType.LEFT, position: nilaiMulai }],
    indent: { left: nilaiMulai, hanging: nilaiMulai },
  }));
}

/** mode 'penuh' = potong tengah mengisi kotak; 'utuh' = seluruh foto terlihat + tepi putih. */
async function siapkanFoto(foto, ukuran, mode) {
  const file = path.join(config.uploadDir, foto.file_name);
  if (!fs.existsSync(file)) return null;
  return sharp(file)
    .resize(piksel(ukuran.lebar), piksel(ukuran.tinggi), {
      fit: mode === 'utuh' ? 'contain' : 'cover', position: 'centre', background: '#ffffff',
    })
    .jpeg({ quality: 82 })
    .toBuffer();
}

async function tabelFoto(bagian, foto, mode) {
  const lebar = LEBAR_KOLOM[bagian.kolom];
  const rows = [];
  for (let i = 0; i < bagian.slot.length; i += bagian.kolom) {
    const cells = [];
    for (const [kode, label] of bagian.slot.slice(i, i + bagian.kolom)) {
      const data = foto[kode] ? await siapkanFoto(foto[kode], bagian.foto, mode) : null;
      const gambar = data
        ? [new ImageRun({ type: 'jpg', data, transformation: { width: px(bagian.foto.lebar), height: px(bagian.foto.tinggi) } })]
        : [];
      cells.push(new TableCell({
        width: { size: lebar, type: WidthType.DXA },
        borders: bergaris,
        verticalAlign: VerticalAlign.TOP,
        margins: { top: 40, bottom: 80, left: 60, right: 60 },
        children: [
          tengah([teks(label, { size: 21, underline: { type: UnderlineType.SINGLE } })], { spacing: { after: 100 } }),
          tengah(gambar),
        ],
      }));
    }
    rows.push(new TableRow({
      cantSplit: true,
      height: { value: dxa(bagian.foto.tinggi + 0.85), rule: HeightRule.ATLEAST },
      children: cells,
    }));
  }
  const kolom = Array(bagian.kolom).fill(lebar);
  return new Table({
    width: { size: lebar * bagian.kolom, type: WidthType.DXA },
    columnWidths: kolom,
    layout: TableLayoutType.FIXED,
    alignment: AlignmentType.CENTER,
    rows,
  });
}

function tandaTangan(d, tahunKini) {
  const blok = { alignment: AlignmentType.CENTER, indent: { left: dxa(9.4) }, keepNext: true, keepLines: true };
  const tanggal = tanggalIndonesia(d.tanggal_surat);
  // Tanggal dikosongkan (ditulis tangan) bila belum diisi, seperti pada contoh.
  const tempatTanggal = tanggal ? `Pagar Alam, ${tanggal}` : `Pagar Alam,${'\u00a0'.repeat(18)}${tahunKini}`;
  return [
    para([teks(tempatTanggal)], blok),
    para([teks('Yang mengusulkan,')], blok),
    para([teks('')], blok),
    para([teks('')], blok),
    para([teks('')], blok),
    para([teks('')], blok),
    para([teks(d.nama.toUpperCase())], { ...blok, keepNext: false }),
  ];
}

async function halamanPenerima(d, mode, tahunKini) {
  const [komponen, tampak] = BAGIAN;
  return [
    ...JUDUL.map((t) => tengah([teks(t, { size: 24 })])),
    jarak(16),
    ...identitas(d),
    jarak(12),
    ...SUBJUDUL.map((t) => tengah([teks(t, { size: 23 })])),
    jarak(12),
    await tabelFoto(komponen, d.foto, mode),
    jarak(16),
    await tabelFoto(tampak, d.foto, mode),
    jarak(16),
    ...tandaTangan(d, tahunKini),
  ];
}

/** Buffer .docx untuk satu atau banyak penerima (tiap penerima = 1 section, mulai di halaman baru). */
async function buatDocxLampiran(daftar, mode = 'penuh') {
  const tahunKini = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date());
  const sections = [];
  for (const d of daftar) {
    sections.push({
      properties: {
        page: {
          size: { width: 11906, height: 16838 }, // A4
          margin: { top: dxa(1.5), bottom: dxa(1.0), left: dxa(2.3), right: dxa(2.3), header: 340, footer: 340 },
        },
      },
      children: await halamanPenerima(d, mode, tahunKini),
    });
  }
  const doc = new Document({
    creator: 'Si-Biru',
    title: JUDUL.join(' '),
    styles: { default: { document: { run: { font: FONT, size: 23 } } } },
    sections,
  });
  return Packer.toBuffer(doc);
}

module.exports = { buatDocxLampiran };
