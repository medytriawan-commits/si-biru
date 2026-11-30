// Halaman HTML siap-cetak (A4) dengan layout sama seperti file Word.
const { paginate } = require('./data');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function halaman(lap, fotoHalaman) {
  const n = Math.max(2, fotoHalaman.length + (fotoHalaman.length % 2));
  const rows = [];
  for (let i = 0; i < n; i += 2) {
    const pair = [fotoHalaman[i], fotoHalaman[i + 1]];
    rows.push(`<tr class="img">${pair.map((f) => `<td>${f ? `<img src="/api/foto/${f.id}/file" alt="">` : ''}</td>`).join('')}</tr>`);
    rows.push(`<tr class="ket">${pair.map((f) => `<td>${f ? esc(f.keterangan) : ''}</td>`).join('')}</tr>`);
  }
  return `<section class="page">
    <div class="kop">
      ${lap.baris.map((b) => `<p class="c">${esc(b)}</p>`).join('')}
      <p>&nbsp;</p>
      ${lap.identitas.map(([k, v]) => `<p><span class="lbl">${esc(k)}</span>: ${esc(v)}</p>`).join('')}
      <p>&nbsp;</p>
    </div>
    <table><colgroup><col style="width:52.9%"><col style="width:47.1%"></colgroup>${rows.join('')}</table>
  </section>`;
}

function renderPrint(daftarLaporan, judul) {
  const pages = daftarLaporan.flatMap((lap) => paginate(lap.foto).map((fh) => halaman(lap, fh)));
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">
<title>${esc(judul)}</title>
<style>
  @page { size: A4; margin: 25.4mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Calibri, Carlito, Arial, sans-serif; font-size: 11pt; background: #e9edf2; }
  .toolbar { position: sticky; top: 0; background: #0b3d91; color: #fff; padding: 10px 16px; display: flex; gap: 12px; align-items: center; }
  .toolbar button { font: inherit; padding: 6px 14px; border: 0; border-radius: 6px; cursor: pointer; background: #fff; color: #0b3d91; font-weight: 700; }
  .page { width: 210mm; min-height: 297mm; padding: 25.4mm; margin: 16px auto; background: #fff; box-shadow: 0 2px 10px rgba(0,0,0,.15); page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  .kop p { margin: 0; font-weight: 700; line-height: 1.15; }
  .kop p.c { text-align: center; }
  .kop .lbl { display: inline-block; width: 50mm; }
  .kop { font-family: Arial, Helvetica, sans-serif; }
  table { width: 100%; border-collapse: collapse; }
  td { border: 1px solid #000; text-align: center; vertical-align: middle; padding: 3px 4px; }
  tr.img td { height: 50mm; }
  tr.ket td { height: 8.3mm; }
  td img { max-width: 52.5mm; max-height: 57mm; display: block; margin: 0 auto; }
  tr { page-break-inside: avoid; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none; }
    .page { margin: 0; padding: 0; width: auto; min-height: auto; box-shadow: none; }
  }
</style></head><body>
<div class="toolbar"><button onclick="window.print()">Cetak</button><span>${esc(judul)} — ${pages.length} halaman</span></div>
${pages.join('\n')}
</body></html>`;
}

module.exports = { renderPrint };
