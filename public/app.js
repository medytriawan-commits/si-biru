/* Si-Biru — frontend (vanilla JS, tanpa build step) */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
let ME = null;
let SARAN = [];

async function api(url, opt = {}) {
  const o = { credentials: 'same-origin', ...opt };
  if (o.body && !(o.body instanceof FormData)) { o.headers = { 'Content-Type': 'application/json' }; o.body = JSON.stringify(o.body); }
  const res = await fetch(`/api${url}`, o);
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (res.status === 401 && url !== '/login') { ME = null; location.hash = '#/login'; throw new Error(data?.error || 'Sesi habis'); }
  if (!res.ok) throw Object.assign(new Error(data?.error || `Gagal (${res.status})`), { data });
  return data;
}

function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = `show${err ? ' err' : ''}`;
  clearTimeout(t._h); t._h = setTimeout(() => (t.className = ''), 3200);
}
const fail = (e) => toast(e.message, true);

/** Modal form sederhana. fields: [{name,label,type,value,options,required}] → Promise<values|null> */
function modal(title, fields, okLabel = 'Simpan') {
  const dlg = $('#modal'); const form = $('#modal-form');
  form.innerHTML = `<h2>${esc(title)}</h2>${fields.map((f) => {
    if (f.type === 'select') {
      return `<label class="f">${esc(f.label)}<select name="${f.name}" ${f.required ? 'required' : ''}>
        ${f.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(f.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`;
    }
    if (f.type === 'info') return `<p class="muted">${esc(f.label)}</p>`;
    return `<label class="f">${esc(f.label)}<input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}"
      ${f.required ? 'required' : ''} ${f.pattern ? `pattern="${f.pattern}"` : ''} ${f.maxlength ? `maxlength="${f.maxlength}"` : ''}
      ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} ${f.title ? `title="${esc(f.title)}"` : ''} autocomplete="off"></label>`;
  }).join('')}<div class="foot"><button class="btn" value="cancel" formnovalidate>Batal</button><button class="btn primary" value="ok">${esc(okLabel)}</button></div>`;
  dlg.showModal();
  $('input,select', form)?.focus();
  return new Promise((resolve) => {
    dlg.onclose = () => resolve(dlg.returnValue === 'ok' ? Object.fromEntries(new FormData(form)) : null);
  });
}
const confirmBox = async (msg) => (await modal('Konfirmasi', [{ type: 'info', label: msg }], 'Ya, lanjutkan')) !== null;

// ---------------- Layout ----------------
const NAV = [
  ['#/', 'Beranda'], ['#/penerima', 'Penerima Bantuan'], ['#/kelompok', 'Kelompok & Unduh'], ['#/penilaian', 'Lembar Foto Penilaian'], ['#/lampiran', 'Lampiran Foto RTLH'],
  ['#/import', 'Impor Data'], ['#/master', 'Master Wilayah'], ['#/pengguna', 'Pengguna'],
];
function shell(content) {
  const h = location.hash.split('?')[0] || '#/';
  app.innerHTML = `<div class="shell">
    <aside class="side">
      <div class="brand">Si-Biru<small>Laporan Foto Material<br class="hide-sm"> Bedah Rumah · Kota Pagar Alam</small></div>
      <nav>${NAV.map(([href, label]) => `<a href="${href}" class="${(href === '#/' ? h === '#/' : h.startsWith(href)) ? 'active' : ''}">${label}</a>`).join('')}</nav>
      <div class="user">${esc(ME.nama)}<br><span style="opacity:.7">${esc(ME.role)}</span><button class="btn sm" id="logout">Keluar</button></div>
    </aside>
    <main id="main">${content}</main></div>`;
  $('#logout').onclick = async () => { await api('/logout', { method: 'POST' }); ME = null; location.hash = '#/login'; };
  return $('#main');
}

// ---------------- Halaman ----------------
const pages = {};

pages.login = () => {
  app.innerHTML = `<div class="login"><form class="card" id="f">
    <h1>Si-Biru</h1><p class="muted" style="margin-top:0">Sistem laporan foto material Program Bedah Rumah — Kota Pagar Alam</p>
    <label class="f">Username<input name="username" required autocomplete="username"></label>
    <label class="f">Password<input name="password" type="password" required autocomplete="current-password"></label>
    <button class="btn primary" style="width:100%;justify-content:center">Masuk</button></form></div>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    try { ME = await api('/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); location.hash = '#/'; } catch (err) { fail(err); }
  };
};

pages.home = async () => {
  const s = await api('/stats');
  shell(`<div class="head"><div><h1>Beranda</h1><div class="muted">Ringkasan data Program Bedah Rumah</div></div></div>
    <div class="stats">
      <div class="stat"><b>${s.penerima}</b><span>Penerima bantuan</span></div>
      <div class="stat"><b>${s.kelompok}</b><span>Kelompok</span></div>
      <div class="stat"><b>${s.kelurahan}</b><span>Kelurahan terlibat</span></div>
      <div class="stat"><b>${s.laporan}</b><span>Laporan berfoto</span></div>
      <div class="stat"><b>${s.foto}</b><span>Foto material</span></div>
    </div>
    <div class="card"><h2>Alur kerja</h2>
      <ol style="margin:0;padding-left:20px;line-height:1.9">
        <li><a href="#/import">Impor data</a> penerima dari Excel (Nama Kelompok, Nomor BNBA, Nama Penerima Bantuan, NIK) — atau tambah manual di <a href="#/penerima">Penerima Bantuan</a>.</li>
        <li>Buka penerima, unggah foto material per tahap, isi keterangan (mis. <i>Semen 39 zak</i>).</li>
        <li>Klik <b>Unduh Word</b> untuk file .docx, atau <b>Cetak</b> untuk langsung mencetak.</li>
        <li>Unduh laporan satu kelompok sekaligus di <a href="#/kelompok">Kelompok & Unduh</a>.</li>
      </ol></div>`);
};

// ---- Penerima (daftar) ----
async function opsiKelurahan() { return api('/kelurahan'); }
async function opsiKelompok(kelurahanId) { return api(`/kelompok${kelurahanId ? `?kelurahan_id=${kelurahanId}` : ''}`); }

pages.penerima = async (params) => {
  const st = { q: params.get('q') || '', kelurahan_id: params.get('kelurahan_id') || '', kelompok_id: params.get('kelompok_id') || '', page: Number(params.get('page')) || 1 };
  const [kelurahan, kelompok] = await Promise.all([opsiKelurahan(), opsiKelompok(st.kelurahan_id)]);
  const qs = new URLSearchParams(Object.entries(st).filter(([, v]) => v)).toString();
  const data = await api(`/penerima?${qs}`);
  const main = shell(`<div class="head"><div><h1>Penerima Bantuan</h1><div class="muted">${data.total} data</div></div>
      <div class="row"><a class="btn" href="/api/export/penerima.xlsx">Ekspor Excel</a><a class="btn" href="#/import">Impor Excel</a><button class="btn primary" id="tambah">+ Tambah Penerima</button></div></div>
    <div class="card">
      <form class="row" id="filter" style="margin-bottom:12px">
        <input name="q" placeholder="Cari nama / NIK / BNBA / kelompok" value="${esc(st.q)}" style="flex:1;min-width:220px">
        <select name="kelurahan_id"><option value="">Semua kelurahan</option>${kelurahan.map((k) => `<option value="${k.id}" ${String(k.id) === st.kelurahan_id ? 'selected' : ''}>${esc(k.nama)} (${esc(k.kecamatan)})</option>`).join('')}</select>
        <select name="kelompok_id"><option value="">Semua kelompok</option>${kelompok.map((k) => `<option value="${k.id}" ${String(k.id) === st.kelompok_id ? 'selected' : ''}>${esc(k.nama)}</option>`).join('')}</select>
        <button class="btn">Terapkan</button></form>
      ${data.rows.length ? `<div style="overflow-x:auto"><table class="t"><thead><tr><th>Nama Penerima</th><th>NIK</th><th>No. BNBA</th><th>Kelompok</th><th class="hide-sm">Kelurahan</th><th>Foto</th><th></th></tr></thead><tbody>
        ${data.rows.map((p) => `<tr><td><a href="#/penerima/${p.id}"><b>${esc(p.nama)}</b></a></td><td class="mono">${esc(p.nik)}</td><td>${esc(p.nomor_bnba)}</td>
          <td>${esc(p.kelompok)}</td><td class="hide-sm">${esc(p.kelurahan)}</td>
          <td><span class="badge ${p.jumlah_foto ? 'ok' : ''}">${p.jumlah_foto}</span></td>
          <td style="text-align:right"><a class="btn sm" href="#/penerima/${p.id}">Buka</a></td></tr>`).join('')}
      </tbody></table></div>
      <div class="pager"><span class="muted">Hal. ${data.page} dari ${Math.max(1, Math.ceil(data.total / data.limit))}</span>
        <button class="btn sm" id="prev" ${data.page <= 1 ? 'disabled' : ''}>‹ Sebelumnya</button>
        <button class="btn sm" id="next" ${data.page * data.limit >= data.total ? 'disabled' : ''}>Berikutnya ›</button></div>`
        : '<div class="empty">Belum ada data. Impor dari Excel atau tambah manual.</div>'}
    </div>`);
  const go = (patch) => { const n = { ...st, ...patch }; location.hash = `#/penerima?${new URLSearchParams(Object.entries(n).filter(([, v]) => v))}`; };
  $('#filter', main).onsubmit = (e) => { e.preventDefault(); go({ ...Object.fromEntries(new FormData(e.target)), page: 1 }); };
  $('[name=kelurahan_id]', main).onchange = (e) => go({ kelurahan_id: e.target.value, kelompok_id: '', page: 1 });
  $('#prev', main)?.addEventListener('click', () => go({ page: st.page - 1 }));
  $('#next', main)?.addEventListener('click', () => go({ page: st.page + 1 }));
  $('#tambah', main).onclick = () => formPenerima();
};

async function formPenerima(p = {}) {
  const kelompok = await opsiKelompok();
  if (!kelompok.length) {
    toast('Buat kelompok dulu di menu "Kelompok & Unduh" (atau impor dari Excel).', true);
    location.hash = '#/kelompok'; return;
  }
  const v = await modal(p.id ? 'Ubah Data Penerima' : 'Tambah Penerima Bantuan', [
    { name: 'kelompok_id', label: 'Nama Kelompok', type: 'select', value: p.kelompok_id, required: true, options: kelompok.map((k) => ({ value: k.id, label: `${k.nama} — Kel. ${k.kelurahan}` })) },
    { name: 'nomor_bnba', label: 'Nomor BNBA', value: p.nomor_bnba, required: true, maxlength: 40 },
    { name: 'nama', label: 'Nama Penerima Bantuan', value: p.nama, required: true, maxlength: 120 },
    { name: 'nik', label: 'NIK (16 digit)', value: p.nik, required: true, pattern: '\\d{16}', maxlength: 16, inputmode: 'numeric', title: 'NIK harus 16 digit angka' },
  ]);
  if (!v) return;
  try {
    const r = await api(p.id ? `/penerima/${p.id}` : '/penerima', { method: p.id ? 'PUT' : 'POST', body: v });
    toast('Data tersimpan.');
    if (p.id) route(); else location.hash = `#/penerima/${r.id}`;
  } catch (e) { fail(e); }
}

// ---- Penerima (detail + foto) ----
pages.detail = async (params, pid) => {
  const p = await api(`/penerima/${pid}`);
  let lapId = Number(params.get('lap')) || p.laporan[0]?.id;
  const main = shell(`<div class="head"><div><div class="muted"><a href="#/penerima">Penerima Bantuan</a> › ${esc(p.kelompok)}</div><h1>${esc(p.nama)}</h1></div>
      <div class="row"><button class="btn" id="edit">Ubah data</button>${ME.role === 'admin' ? '<button class="btn danger" id="hapus">Hapus</button>' : ''}</div></div>
    <div class="card"><table class="t" style="max-width:640px"><tbody>
      <tr><td class="muted" style="width:200px">Nama Kelompok</td><td><b>${esc(p.kelompok)}</b></td></tr>
      <tr><td class="muted">Kelurahan / Kecamatan</td><td>${esc(p.kelurahan)} / ${esc(p.kecamatan)}</td></tr>
      <tr><td class="muted">Nomor BNBA</td><td>${esc(p.nomor_bnba)}</td></tr>
      <tr><td class="muted">NIK</td><td class="mono">${esc(p.nik)}</td></tr></tbody></table></div>
    <div class="card"><div class="tabs" id="tabs">${p.laporan.map((l) => `<button data-id="${l.id}" class="${l.id === lapId ? 'active' : ''}">Tahap ${roman(l.tahap)} <span class="badge">${l.jumlah_foto}</span></button>`).join('')}
      <button id="addTahap" title="Tambah tahap">+ Tahap</button></div>
      <div id="lap"></div></div>`);
  $('#edit', main).onclick = () => formPenerima(p);
  $('#hapus', main)?.addEventListener('click', async () => {
    if (!(await confirmBox(`Hapus ${p.nama} beserta semua fotonya? Tindakan ini tidak bisa dibatalkan.`))) return;
    try { await api(`/penerima/${p.id}`, { method: 'DELETE' }); toast('Dihapus.'); location.hash = '#/penerima'; } catch (e) { fail(e); }
  });
  $('#addTahap', main).onclick = async () => {
    const next = Math.max(0, ...p.laporan.map((l) => l.tahap)) + 1;
    const v = await modal('Tambah Tahap', [{ name: 'tahap', label: 'Tahap ke-', type: 'number', value: next, required: true }]);
    if (!v) return;
    try { const r = await api(`/penerima/${p.id}/laporan`, { method: 'POST', body: v }); location.hash = `#/penerima/${p.id}?lap=${r.id}`; } catch (e) { fail(e); }
  };
  $$('#tabs [data-id]', main).forEach((b) => (b.onclick = () => { location.hash = `#/penerima/${p.id}?lap=${b.dataset.id}`; }));
  if (lapId) await renderLaporan(lapId, $('#lap', main));
};

const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || n;

async function renderLaporan(lapId, box) {
  const lap = await api(`/laporan/${lapId}`);
  box.innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:14px">
      <div><b>${esc(lap.judulTahap)}</b> · <span class="muted">${esc(lap.program)}</span> <button class="btn sm" id="prog">Ubah program</button></div>
      <div class="row">
        <a class="btn" href="/api/laporan/${lap.laporan_id}/cetak" target="_blank" rel="noopener" ${lap.foto.length ? '' : 'aria-disabled="true"'}>Cetak</a>
        <a class="btn primary" href="/api/laporan/${lap.laporan_id}/docx" ${lap.foto.length ? '' : 'aria-disabled="true"'}>Unduh Word</a>
      </div></div>
    <div class="drop" id="drop">Seret foto ke sini, atau <u>klik untuk memilih</u> (JPG/PNG, bisa banyak sekaligus)
      <input type="file" id="file" accept="image/jpeg,image/png,image/webp" multiple hidden></div>
    <div id="antre"></div>
    <h2 style="margin-top:22px">Foto tersimpan (${lap.foto.length}) <span class="muted" style="font-weight:400">— 6 foto per halaman Word</span></h2>
    ${lap.foto.length ? `<div class="grid" id="grid">${lap.foto.map((f, i) => `${i && i % 6 === 0 ? `<div class="pagebreak">Halaman ${i / 6 + 1}</div>` : ''}
      <div class="foto" data-id="${f.id}"><div class="wrap"><span class="no">${i + 1}</span><img src="/api/foto/${f.id}/file" loading="lazy" alt=""></div>
        <div class="body"><input value="${esc(f.keterangan)}" list="saran" placeholder="Keterangan material" data-ket maxlength="120">
          <div class="act"><span><button class="btn sm" data-up ${i === 0 ? 'disabled' : ''} title="Geser ke kiri">←</button>
            <button class="btn sm" data-down ${i === lap.foto.length - 1 ? 'disabled' : ''} title="Geser ke kanan">→</button></span>
            <button class="btn sm danger" data-del>Hapus</button></div></div></div>`).join('')}</div>`
      : '<div class="empty">Belum ada foto untuk tahap ini.</div>'}
    <datalist id="saran">${SARAN.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>`;

  $$('a[aria-disabled]', box).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); toast('Unggah foto terlebih dahulu.', true); }));
  $('#prog', box).onclick = async () => {
    const v = await modal('Nama Program', [{ name: 'program', label: 'Baris ke-2 kop laporan', value: lap.program, required: true }]);
    if (!v) return;
    try { await api(`/laporan/${lap.laporan_id}`, { method: 'PUT', body: v }); renderLaporan(lapId, box); } catch (e) { fail(e); }
  };

  // Antrean unggah: pilih file → isi keterangan → unggah
  const drop = $('#drop', box); const input = $('#file', box); const antre = $('#antre', box);
  let files = [];
  const showAntre = () => {
    if (!files.length) { antre.innerHTML = ''; return; }
    antre.innerHTML = `<div class="antre">${files.map((f, i) => `<div class="foto"><img src="${f.url}" alt=""><div class="body">
      <input data-i="${i}" list="saran" placeholder="Keterangan, mis. Semen 39 zak" value="${esc(f.ket)}" maxlength="120">
      <button class="btn sm danger" data-rm="${i}">Batal</button></div></div>`).join('')}</div>
      <div class="row" style="margin-top:12px"><button class="btn primary" id="kirim">Unggah ${files.length} foto</button><button class="btn" id="batal">Batalkan semua</button></div>`;
    $$('[data-i]', antre).forEach((el) => (el.oninput = () => { files[el.dataset.i].ket = el.value; }));
    $$('[data-rm]', antre).forEach((el) => (el.onclick = () => { URL.revokeObjectURL(files[el.dataset.rm].url); files.splice(el.dataset.rm, 1); showAntre(); }));
    $('#batal', antre).onclick = () => { files.forEach((f) => URL.revokeObjectURL(f.url)); files = []; showAntre(); };
    $('#kirim', antre).onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = 'Mengunggah…';
      const fd = new FormData();
      files.forEach((f) => { fd.append('foto', f.file); fd.append('keterangan', f.ket || ''); });
      try { await api(`/laporan/${lap.laporan_id}/foto`, { method: 'POST', body: fd }); toast(`${files.length} foto diunggah.`); route(); } catch (err) { fail(err); e.target.disabled = false; e.target.textContent = 'Coba lagi'; }
    };
    $('[data-i]', antre)?.focus();
  };
  const add = (list) => {
    [...list].filter((f) => /^image\//.test(f.type)).forEach((file) => files.push({ file, url: URL.createObjectURL(file), ket: '' }));
    showAntre();
  };
  drop.onclick = () => input.click();
  input.onchange = () => { add(input.files); input.value = ''; };
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); add(e.dataTransfer.files); };

  // Aksi pada foto tersimpan
  const ids = lap.foto.map((f) => f.id);
  $$('.foto[data-id]', box).forEach((card) => {
    const fid = Number(card.dataset.id);
    const ket = $('[data-ket]', card);
    ket.onchange = async () => { try { await api(`/foto/${fid}`, { method: 'PUT', body: { keterangan: ket.value } }); toast('Keterangan disimpan.'); } catch (e) { fail(e); } };
    const move = async (d) => {
      const i = ids.indexOf(fid); const j = i + d; [ids[i], ids[j]] = [ids[j], ids[i]];
      try { await api(`/laporan/${lap.laporan_id}/urutan`, { method: 'POST', body: { ids } }); renderLaporan(lapId, box); } catch (e) { fail(e); }
    };
    $('[data-up]', card).onclick = () => move(-1);
    $('[data-down]', card).onclick = () => move(1);
    $('[data-del]', card).onclick = async () => {
      if (!(await confirmBox('Hapus foto ini?'))) return;
      try { await api(`/foto/${fid}`, { method: 'DELETE' }); route(); } catch (e) { fail(e); }
    };
  });
}

// ---- Kelompok & unduh massal ----
pages.kelompok = async (params) => {
  const kelId = params.get('kelurahan_id') || '';
  const [kelurahan, kelompok] = await Promise.all([opsiKelurahan(), opsiKelompok(kelId)]);
  const main = shell(`<div class="head"><div><h1>Kelompok & Unduh</h1><div class="muted">Unduh/cetak laporan seluruh penerima dalam satu kelompok sekaligus</div></div>
      <button class="btn primary" id="tambah">+ Tambah Kelompok</button></div>
    <div class="card"><div class="row" style="margin-bottom:12px">
      <select id="kel"><option value="">Semua kelurahan</option>${kelurahan.map((k) => `<option value="${k.id}" ${String(k.id) === kelId ? 'selected' : ''}>${esc(k.nama)} (${esc(k.kecamatan)})</option>`).join('')}</select>
      <label class="row muted">Tahap <select id="tahap">${[1, 2, 3, 4, 5].map((t) => `<option value="${t}">${roman(t)}</option>`).join('')}</select></label></div>
    ${kelompok.length ? `<table class="t"><thead><tr><th>Kelompok</th><th>Kelurahan</th><th class="hide-sm">Kecamatan</th><th>Penerima</th><th></th></tr></thead><tbody>
      ${kelompok.map((k) => `<tr><td><b>${esc(k.nama)}</b></td><td>${esc(k.kelurahan)}</td><td class="hide-sm">${esc(k.kecamatan)}</td>
        <td><a href="#/penerima?kelompok_id=${k.id}">${k.jumlah_penerima}</a></td>
        <td style="text-align:right" class="row"><button class="btn sm" data-cetak="${k.id}">Cetak</button><button class="btn sm primary" data-docx="${k.id}">Unduh Word</button>
          <button class="btn sm" data-edit="${k.id}">Ubah</button></td></tr>`).join('')}</tbody></table>`
      : '<div class="empty">Belum ada kelompok.</div>'}</div>`);
  const tahap = () => $('#tahap', main).value;
  $('#kel', main).onchange = (e) => { location.hash = `#/kelompok${e.target.value ? `?kelurahan_id=${e.target.value}` : ''}`; };
  const cek = async (kid, kind) => {
    // Cek dulu agar error (mis. belum ada foto) tampil sebagai notifikasi, bukan halaman JSON.
    const url = `/api/kelompok/${kid}/${kind}?tahap=${tahap()}`;
    const res = await fetch(url, { method: 'GET', credentials: 'same-origin' });
    if (!res.ok) { const d = await res.json().catch(() => ({})); return toast(d.error || 'Gagal', true); }
    if (kind === 'cetak') { const w = window.open('', '_blank'); w.document.write(await res.text()); w.document.close(); return; }
    const blob = await res.blob();
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'laporan.docx';
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $$('[data-docx]', main).forEach((b) => (b.onclick = () => cek(b.dataset.docx, 'docx')));
  $$('[data-cetak]', main).forEach((b) => (b.onclick = () => cek(b.dataset.cetak, 'cetak')));
  const form = async (k = {}) => {
    const v = await modal(k.id ? 'Ubah Kelompok' : 'Tambah Kelompok', [
      { name: 'nama', label: 'Nama Kelompok (mis. Tumbak Ulas 1)', value: k.nama, required: true },
      { name: 'kelurahan_id', label: 'Kelurahan', type: 'select', value: k.kelurahan_id || kelId, required: true, options: kelurahan.map((x) => ({ value: x.id, label: `${x.nama} — Kec. ${x.kecamatan}` })) },
    ]);
    if (!v) return;
    try { await api(k.id ? `/kelompok/${k.id}` : '/kelompok', { method: k.id ? 'PUT' : 'POST', body: v }); toast('Tersimpan.'); route(); } catch (e) { fail(e); }
  };
  $('#tambah', main).onclick = () => form();
  $$('[data-edit]', main).forEach((b) => (b.onclick = () => form(kelompok.find((k) => String(k.id) === b.dataset.edit))));
};

// ---- Impor ----
pages.import = () => {
  const main = shell(`<div class="head"><div><h1>Impor Data Penerima</h1><div class="muted">Dari file Excel (.xlsx) atau CSV</div></div>
      <a class="btn" href="/api/import/template">Unduh template Excel</a></div>
    <div class="card"><h2>Format kolom</h2>
      <table class="t" style="max-width:720px"><thead><tr><th>Kolom</th><th>Wajib</th><th>Keterangan</th></tr></thead><tbody>
        <tr><td>Nama Kelompok</td><td>Ya</td><td>mis. <i>Tumbak Ulas 1</i>. Kelompok baru dibuat otomatis.</td></tr>
        <tr><td>Kelurahan</td><td>Tidak</td><td>Jika kosong, ditebak dari nama kelompok (<i>Tumbak Ulas 1 → Tumbak Ulas</i>).</td></tr>
        <tr><td>Nomor BNBA</td><td>Ya</td><td>mis. <i>1205</i></td></tr>
        <tr><td>Nama Penerima Bantuan</td><td>Ya</td><td></td></tr>
        <tr><td>NIK</td><td>Ya</td><td>16 digit. Format sel sebagai <b>Teks</b> di Excel agar digit terakhir tidak berubah jadi 0.</td></tr>
      </tbody></table>
      <p class="muted">NIK yang sudah ada akan <b>diperbarui</b> (nama, BNBA, kelompok), bukan digandakan. Impor hanya disimpan jika semua baris valid.</p></div>
    <div class="card"><form class="row" id="f"><input type="file" name="file" accept=".xlsx,.csv" required><button class="btn">Periksa file</button></form>
      <div id="hasil" style="margin-top:16px"></div></div>`);
  let file = null;
  const kirim = async (mode) => {
    const fd = new FormData(); fd.append('file', file);
    return api(`/import?mode=${mode}`, { method: 'POST', body: fd });
  };
  $('#f', main).onsubmit = async (e) => {
    e.preventDefault(); file = e.target.file.files[0];
    const box = $('#hasil', main);
    try {
      const r = await kirim('preview');
      box.innerHTML = `<div class="row" style="margin-bottom:10px"><span class="badge">Total ${r.total}</span><span class="badge ok">Baru ${r.baru}</span>
        <span class="badge">Diperbarui ${r.diperbarui}</span><span class="badge ${r.gagal.length ? 'err' : 'ok'}">Gagal ${r.gagal.length}</span>
        ${r.kelompokBaru.length ? `<span class="muted">Kelompok baru: ${esc([...new Set(r.kelompokBaru)].join(', '))}</span>` : ''}</div>
        ${r.gagal.length ? `<table class="t"><thead><tr><th>Baris</th><th>Masalah</th></tr></thead><tbody>${r.gagal.map((g) => `<tr><td>${g.baris}</td><td>${esc(g.pesan)}</td></tr>`).join('')}</tbody></table>
          <p class="muted">Perbaiki baris di atas pada file Excel, lalu periksa ulang.</p>` : ''}
        ${r.contoh.length ? `<h2 style="margin-top:14px">Pratinjau (maks. 10 baris)</h2><table class="t"><thead><tr><th>Baris</th><th>Kelompok</th><th>Kelurahan</th><th>BNBA</th><th>Nama</th><th>NIK</th><th>Status</th></tr></thead><tbody>
          ${r.contoh.map((c) => `<tr><td>${c.baris}</td><td>${esc(c.kelompok)}</td><td>${esc(c.kelurahan)}</td><td>${esc(c.nomor_bnba)}</td><td>${esc(c.nama)}</td><td class="mono">${esc(c.nik)}</td><td><span class="badge">${c.status}</span></td></tr>`).join('')}</tbody></table>` : ''}
        ${!r.gagal.length && r.total ? '<div style="margin-top:14px"><button class="btn primary" id="simpan">Simpan semua ke database</button></div>' : ''}`;
      $('#simpan', box)?.addEventListener('click', async (ev) => {
        ev.target.disabled = true;
        try { const c = await kirim('commit'); toast(`Impor selesai: ${c.baru} baru, ${c.diperbarui} diperbarui.`); location.hash = '#/penerima'; } catch (err) { fail(err); ev.target.disabled = false; }
      });
    } catch (err) { box.innerHTML = ''; fail(err); }
  };
};

// ---- Master wilayah ----
pages.master = async () => {
  const [kec, kel] = await Promise.all([api('/kecamatan'), api('/kelurahan')]);
  const admin = ME.role === 'admin';
  const main = shell(`<div class="head"><div><h1>Master Wilayah</h1><div class="muted">Kota Pagar Alam, Sumatera Selatan — ${kec.length} kecamatan, ${kel.length} kelurahan</div></div>
      ${admin ? '<button class="btn primary" id="tambah">+ Tambah Kelurahan</button>' : ''}</div>
    ${kec.map((k) => `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Kecamatan ${esc(k.nama)} <span class="muted mono">${esc(k.kode || '')}</span></h2>
        <span class="muted">Di kop laporan: <b>KEC ${esc(k.label)}</b> ${admin ? `<button class="btn sm" data-label="${k.id}">Ubah</button>` : ''}</span></div>
      <table class="t" style="margin-top:8px"><tbody>${kel.filter((x) => x.kecamatan_id === k.id).map((x) => `<tr><td>${esc(x.nama)}</td><td class="muted">${x.jumlah_kelompok} kelompok</td>
        <td style="text-align:right">${admin ? `<button class="btn sm" data-edit="${x.id}">Ubah</button> <button class="btn sm danger" data-del="${x.id}">Hapus</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`).join('')}`);
  const form = async (x = {}) => {
    const v = await modal(x.id ? 'Ubah Kelurahan' : 'Tambah Kelurahan', [
      { name: 'nama', label: 'Nama Kelurahan', value: x.nama, required: true },
      { name: 'kecamatan_id', label: 'Kecamatan', type: 'select', value: x.kecamatan_id, options: kec.map((k) => ({ value: k.id, label: k.nama })) },
    ]);
    if (!v) return;
    try { await api(x.id ? `/kelurahan/${x.id}` : '/kelurahan', { method: x.id ? 'PUT' : 'POST', body: v }); toast('Tersimpan.'); route(); } catch (e) { fail(e); }
  };
  $('#tambah', main)?.addEventListener('click', () => form());
  $$('[data-edit]', main).forEach((b) => (b.onclick = () => form(kel.find((x) => String(x.id) === b.dataset.edit))));
  $$('[data-del]', main).forEach((b) => (b.onclick = async () => {
    if (!(await confirmBox('Hapus kelurahan ini?'))) return;
    try { await api(`/kelurahan/${b.dataset.del}`, { method: 'DELETE' }); route(); } catch (e) { fail(e); }
  }));
  $$('[data-label]', main).forEach((b) => (b.onclick = async () => {
    const k = kec.find((x) => String(x.id) === b.dataset.label);
    const v = await modal('Label Kecamatan di Kop', [{ name: 'label', label: 'Ditulis setelah "KEC "', value: k.label, required: true }]);
    if (!v) return;
    try { await api(`/kecamatan/${k.id}`, { method: 'PUT', body: v }); route(); } catch (e) { fail(e); }
  }));
};

// ---- Pengguna ----
pages.pengguna = async () => {
  const users = ME.role === 'admin' ? await api('/users') : [];
  const main = shell(`<div class="head"><div><h1>Pengguna</h1></div><div class="row"><button class="btn" id="pw">Ganti password saya</button>
      ${ME.role === 'admin' ? '<button class="btn primary" id="tambah">+ Tambah Pengguna</button>' : ''}</div></div>
    ${ME.role === 'admin' ? `<div class="card"><table class="t"><thead><tr><th>Username</th><th>Nama</th><th>Peran</th><th></th></tr></thead><tbody>
      ${users.map((u) => `<tr><td class="mono">${esc(u.username)}</td><td>${esc(u.nama)}</td><td><span class="badge">${u.role}</span></td>
        <td style="text-align:right">${u.id !== ME.id ? `<button class="btn sm danger" data-del="${u.id}">Hapus</button>` : ''}</td></tr>`).join('')}</tbody></table>
      <p class="muted"><b>Admin</b>: semua akses termasuk hapus data & master wilayah. <b>Operator</b>: input data, unggah foto, unduh/cetak.</p></div>` : ''}`);
  $('#pw', main).onclick = async () => {
    const v = await modal('Ganti Password', [{ name: 'lama', label: 'Password lama', type: 'password', required: true }, { name: 'baru', label: 'Password baru (min. 8 karakter)', type: 'password', required: true }]);
    if (!v) return;
    try { await api('/me/password', { method: 'POST', body: v }); toast('Password diganti.'); } catch (e) { fail(e); }
  };
  $('#tambah', main)?.addEventListener('click', async () => {
    const v = await modal('Tambah Pengguna', [
      { name: 'username', label: 'Username', required: true }, { name: 'nama', label: 'Nama lengkap', required: true },
      { name: 'password', label: 'Password (min. 8 karakter)', type: 'password', required: true },
      { name: 'role', label: 'Peran', type: 'select', value: 'operator', options: [{ value: 'operator', label: 'Operator' }, { value: 'admin', label: 'Admin' }] },
    ]);
    if (!v) return;
    try { await api('/users', { method: 'POST', body: v }); toast('Pengguna ditambahkan.'); route(); } catch (e) { fail(e); }
  });
  $$('[data-del]', main).forEach((b) => (b.onclick = async () => {
    if (!(await confirmBox('Hapus pengguna ini?'))) return;
    try { await api(`/users/${b.dataset.del}`, { method: 'DELETE' }); route(); } catch (e) { fail(e); }
  }));
};

// ---- Lembar Foto Penilaian Komponen Rumah & Keswadayaan ----
const MODE_FOTO = [['penuh', 'Penuhi kotak 4 × 5 cm (tepi foto terpotong)'], ['utuh', 'Foto utuh (ada tepi putih)']];
function ambilMode() { try { return localStorage.getItem('modeFoto') === 'utuh' ? 'utuh' : 'penuh'; } catch { return 'penuh'; } }
function simpanMode(m) { try { localStorage.setItem('modeFoto', m); } catch { /* abaikan */ } }
const pilihMode = () => `<label class="row muted">Cetak foto <select id="mode">${MODE_FOTO.map(([v, l]) => `<option value="${v}" ${v === ambilMode() ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;

/** Unduh lewat fetch agar pesan error tampil sebagai notifikasi. */
async function unduh(url, tombol) {
  const label = tombol.textContent;
  tombol.disabled = true; tombol.textContent = 'Menyiapkan…';
  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || `Gagal (${res.status})`); }
    const blob = await res.blob();
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'lembar_penilaian.docx';
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch (e) { fail(e); } finally { tombol.disabled = false; tombol.textContent = label; }
}

pages.penilaian = async (params) => {
  const kelId = params.get('kelurahan_id') || '';
  const [kelurahan, d] = await Promise.all([opsiKelurahan(), api(`/penilaian${kelId ? `?kelurahan_id=${kelId}` : ''}`)]);
  const berfoto = d.rows.filter((p) => p.jumlah_foto).length;
  const main = shell(`<div class="head"><div><h1>Lembar Foto Penilaian</h1><div class="muted">Komponen Rumah &amp; Keswadayaan · ${d.rows.length} penerima · ${berfoto} sudah berfoto</div></div></div>
    <div class="card">
      <div class="row" style="margin-bottom:12px">
        <input id="cari" placeholder="Cari nama / NIK / BNBA / kelompok" style="flex:1;min-width:220px">
        <select id="kel"><option value="">Semua kelurahan</option>${kelurahan.filter((k) => k.jumlah_kelompok).map((k) => `<option value="${k.id}" ${String(k.id) === kelId ? 'selected' : ''}>${esc(k.nama)}</option>`).join('')}</select>
      </div>
      <div class="row" style="margin-bottom:12px">${pilihMode()}
        <button class="btn primary" id="gabung">Unduh Word gabungan (yang sudah berfoto)</button>
        <button class="btn" id="semua">Unduh semua ${d.rows.length} penerima</button></div>
      ${d.rows.length ? `<div style="overflow-x:auto"><table class="t"><thead><tr><th>Nama KK</th><th>NIK</th><th>No. BNBA</th><th>Kelompok</th><th>Foto</th><th></th></tr></thead><tbody>
        ${d.rows.map((p) => `<tr data-cari="${esc(`${p.nama} ${p.nik} ${p.nomor_bnba} ${p.kelompok}`.toLowerCase())}"><td><a href="#/penilaian/${p.id}"><b>${esc(p.nama)}</b></a></td><td class="mono">${esc(p.nik)}</td><td>${esc(p.nomor_bnba)}</td><td>${esc(p.kelompok)}</td>
          <td><span class="badge ${p.jumlah_foto === d.totalSlot ? 'ok' : ''}">${p.jumlah_foto}/${d.totalSlot}</span></td>
          <td style="text-align:right;white-space:nowrap"><a class="btn sm" href="#/penilaian/${p.id}">Isi Foto</a> <button class="btn sm primary" data-docx="${p.id}">Unduh Word</button></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">Belum ada data penerima.</div>'}
    </div>`);
  $('#cari', main).oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    $$('[data-cari]', main).forEach((tr) => { tr.hidden = !tr.dataset.cari.includes(q); });
  };
  $('#kel', main).onchange = (e) => { location.hash = `#/penilaian${e.target.value ? `?kelurahan_id=${e.target.value}` : ''}`; };
  $('#mode', main).onchange = (e) => simpanMode(e.target.value);
  const qs = (extra = '') => `mode=${$('#mode', main).value}${kelId ? `&kelurahan_id=${kelId}` : ''}${extra}`;
  $('#gabung', main).onclick = (e) => unduh(`/api/penilaian/docx?${qs()}`, e.target);
  $('#semua', main).onclick = (e) => unduh(`/api/penilaian/docx?${qs('&semua=1')}`, e.target);
  $$('[data-docx]', main).forEach((b) => (b.onclick = () => unduh(`/api/penilaian/${b.dataset.docx}/docx?mode=${$('#mode', main).value}`, b)));
};

pages.penilaianIsi = async (params, pid) => {
  const { bagian, data: p } = await api(`/penilaian/${pid}`);
  const total = bagian.reduce((n, b) => n + b.slot.length, 0);
  const versi = (f) => encodeURIComponent(f.file_name);
  const f = (label, name, max, ph = '') => `<label class="f">${label}<input name="${name}" value="${esc(p[name])}" maxlength="${max}" placeholder="${ph}" autocomplete="off"></label>`;
  const main = shell(`<div class="head"><div><div class="muted"><a href="#/penilaian">Lembar Foto Penilaian</a> › ${esc(p.kelompok)}</div><h1>${esc(p.nama)}</h1></div>
      <div class="row">${pilihMode()}<button class="btn primary" id="unduh">Unduh Word</button></div></div>
    <div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Data penerima</h2><button class="btn sm" id="edit">Ubah nama / NIK / BNBA</button></div>
      <p>No. Urut BNBA <b>${esc(p.nomor_bnba)}</b> · NIK <b class="mono">${esc(p.nik)}</b><br><span class="muted">Desa/Kel. ${esc(p.kelurahan)} · Kec. ${esc(p.kecamatan)}</span></p>
      ${p.nik.endsWith('0') ? '<p class="warn">Periksa NIK ini dengan KTP/KK: digit terakhirnya 0, kemungkinan terpotong oleh Excel.</p>' : ''}
      <form id="kk"><div class="fields">${f('Alamat KK', 'alamat', 160)}${f('RT/RW', 'rt_rw', 20, '004/003')}${f('Kabupaten', 'kabupaten', 60)}${f('Provinsi', 'provinsi', 60)}</div>
        <button class="btn">Simpan data</button></form></div>
    <div class="card"><h2>Foto (${Object.keys(p.foto).length}/${total}) <span class="muted" style="font-weight:400">— tercetak lebar 4 cm × tinggi 5 cm</span></h2>
      <p class="muted">Klik kotak untuk memilih foto, atau seret foto ke kotaknya. Foto langsung tersimpan. Sebaiknya memotret dengan posisi HP tegak.</p>
      ${bagian.map((b) => `<h3>${esc(b.judul)}</h3>${b.catatan ? `<p class="muted">${esc(b.catatan)}</p>` : ''}
        <div class="slots">${b.slot.map(([kode, label]) => `<div class="slot" data-slot="${kode}"><b>${esc(label)}</b>
          <button type="button" class="kotak" data-pilih>${p.foto[kode] ? `<img src="/api/penilaian/${p.id}/foto/${kode}?v=${versi(p.foto[kode])}" alt="${esc(label)}">` : '<span>+ Pilih foto</span>'}</button>
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden>
          ${p.foto[kode] ? '<button class="btn sm danger" data-del>Hapus</button>' : ''}</div>`).join('')}</div>`).join('')}
    </div>`);
  const pakaiMode = () => $$('.kotak img', main).forEach((img) => { img.style.objectFit = $('#mode', main).value === 'utuh' ? 'contain' : 'cover'; });
  pakaiMode();
  $('#mode', main).onchange = (e) => { simpanMode(e.target.value); pakaiMode(); };
  const simpanKk = () => api(`/penilaian/${p.id}`, { method: 'PUT', body: Object.fromEntries(new FormData($('#kk', main))) });
  $('#kk', main).onsubmit = async (e) => { e.preventDefault(); try { await simpanKk(); toast('Data tersimpan.'); } catch (err) { fail(err); } };
  $('#edit', main).onclick = async () => { try { await simpanKk(); await formPenerima(p); } catch (e) { fail(e); } };
  $('#unduh', main).onclick = async (e) => {
    const tombol = e.target;
    try { await simpanKk(); } catch (err) { return fail(err); }
    return unduh(`/api/penilaian/${p.id}/docx?mode=${$('#mode', main).value}`, tombol);
  };
  // Muat ulang halaman tanpa kehilangan isian alamat & posisi gulir.
  const segarkan = async () => { const y = window.scrollY; await simpanKk(); await route(); window.scrollTo(0, y); };
  $$('.slot', main).forEach((box) => {
    const input = $('input', box); const kotak = $('[data-pilih]', box);
    const kirim = async (file) => {
      if (!file) return;
      const fd = new FormData(); fd.append('foto', file);
      kotak.disabled = true; kotak.textContent = 'Mengunggah…';
      try { await api(`/penilaian/${p.id}/foto/${box.dataset.slot}`, { method: 'POST', body: fd }); toast('Foto tersimpan.'); } catch (e) { fail(e); }
      try { await segarkan(); } catch (e) { fail(e); }
    };
    kotak.onclick = () => input.click();
    input.onchange = () => kirim(input.files[0]);
    kotak.ondragover = (e) => { e.preventDefault(); kotak.classList.add('over'); };
    kotak.ondragleave = () => kotak.classList.remove('over');
    kotak.ondrop = (e) => { e.preventDefault(); kotak.classList.remove('over'); kirim(e.dataTransfer.files[0]); };
    $('[data-del]', box)?.addEventListener('click', async () => {
      if (!(await confirmBox('Hapus foto ini?'))) return;
      try { await api(`/penilaian/${p.id}/foto/${box.dataset.slot}`, { method: 'DELETE' }); await segarkan(); } catch (e) { fail(e); }
    });
  });
};

// ---- Lampiran Foto Surat Pernyataan Menempati Rumah Tidak Layak Huni dan Tanah ----
const MODE_LAMPIRAN = [['penuh', 'Penuhi kotak (tepi foto terpotong)'], ['utuh', 'Foto utuh (ada tepi putih)']];
function ambilModeLampiran() { try { return localStorage.getItem('modeLampiran') === 'utuh' ? 'utuh' : 'penuh'; } catch { return 'penuh'; } }
function simpanModeLampiran(m) { try { localStorage.setItem('modeLampiran', m); } catch { /* abaikan */ } }
const pilihModeLampiran = () => `<label class="row muted">Cetak foto <select id="mode">${MODE_LAMPIRAN.map(([v, l]) => `<option value="${v}" ${v === ambilModeLampiran() ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;

pages.lampiran = async (params) => {
  const kelId = params.get('kelurahan_id') || '';
  const [kelurahan, d] = await Promise.all([opsiKelurahan(), api(`/lampiran${kelId ? `?kelurahan_id=${kelId}` : ''}`)]);
  const berfoto = d.rows.filter((p) => p.jumlah_foto).length;
  const main = shell(`<div class="head"><div><h1>Lampiran Foto RTLH</h1><div class="muted">Surat Pernyataan Menempati Rumah Tidak Layak Huni dan Tanah · ${d.rows.length} penerima · ${berfoto} sudah berfoto</div></div></div>
    <div class="card">
      <div class="row" style="margin-bottom:12px">
        <input id="cari" placeholder="Cari nama / NIK / BNBA / kelompok" style="flex:1;min-width:220px">
        <select id="kel"><option value="">Semua kelurahan</option>${kelurahan.filter((k) => k.jumlah_kelompok).map((k) => `<option value="${k.id}" ${String(k.id) === kelId ? 'selected' : ''}>${esc(k.nama)}</option>`).join('')}</select>
      </div>
      <div class="row" style="margin-bottom:12px">${pilihModeLampiran()}
        <button class="btn primary" id="gabung">Unduh Word gabungan (yang sudah berfoto)</button>
        <button class="btn" id="semua">Unduh semua ${d.rows.length} penerima</button></div>
      ${d.rows.length ? `<div style="overflow-x:auto"><table class="t"><thead><tr><th>Nama</th><th>NIK</th><th>No. BNBA</th><th>Kelompok</th><th>Foto</th><th></th></tr></thead><tbody>
        ${d.rows.map((p) => `<tr data-cari="${esc(`${p.nama} ${p.nik} ${p.nomor_bnba} ${p.kelompok}`.toLowerCase())}"><td><a href="#/lampiran/${p.id}"><b>${esc(p.nama)}</b></a></td><td class="mono">${esc(p.nik)}</td><td>${esc(p.nomor_bnba)}</td><td>${esc(p.kelompok)}</td>
          <td><span class="badge ${p.jumlah_foto === d.totalSlot ? 'ok' : ''}">${p.jumlah_foto}/${d.totalSlot}</span></td>
          <td style="text-align:right;white-space:nowrap"><a class="btn sm" href="#/lampiran/${p.id}">Isi Data &amp; Foto</a> <button class="btn sm primary" data-docx="${p.id}">Unduh Word</button></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">Belum ada data penerima. Tambahkan lewat menu Impor Data.</div>'}
    </div>`);
  $('#cari', main).oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    $$('[data-cari]', main).forEach((tr) => { tr.hidden = !tr.dataset.cari.includes(q); });
  };
  $('#kel', main).onchange = (e) => { location.hash = `#/lampiran${e.target.value ? `?kelurahan_id=${e.target.value}` : ''}`; };
  $('#mode', main).onchange = (e) => simpanModeLampiran(e.target.value);
  const qs = (extra = '') => `mode=${$('#mode', main).value}${kelId ? `&kelurahan_id=${kelId}` : ''}${extra}`;
  $('#gabung', main).onclick = (e) => unduh(`/api/lampiran/docx?${qs()}`, e.target);
  $('#semua', main).onclick = (e) => unduh(`/api/lampiran/docx?${qs('&semua=1')}`, e.target);
  $$('[data-docx]', main).forEach((b) => (b.onclick = () => unduh(`/api/lampiran/${b.dataset.docx}/docx?mode=${$('#mode', main).value}`, b)));
};

pages.lampiranIsi = async (params, pid) => {
  const { bagian, data: p } = await api(`/lampiran/${pid}`);
  const total = bagian.reduce((n, b) => n + b.slot.length, 0);
  const f = (label, name, max, ph = '', type = 'text') => `<label class="f">${label}<input name="${name}" type="${type}" value="${esc(p[name])}" ${max ? `maxlength="${max}"` : ''} placeholder="${ph}" autocomplete="off"></label>`;
  const main = shell(`<div class="head"><div><div class="muted"><a href="#/lampiran">Lampiran Foto RTLH</a> › ${esc(p.kelompok)}</div><h1>${esc(p.nama)}</h1></div>
      <div class="row">${pilihModeLampiran()}<button class="btn primary" id="unduh">Unduh Word</button></div></div>
    <div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Data penerima</h2><button class="btn sm" id="edit">Ubah nama / NIK / BNBA</button></div>
      <p>Nama <b>${esc(p.nama)}</b> · NIK <b class="mono">${esc(p.nik)}</b><br><span class="muted">No. BNBA ${esc(p.nomor_bnba)} · Kel. ${esc(p.kelurahan)} · Kec. ${esc(p.kecamatan)}</span></p>
      ${p.nik.endsWith('0') ? '<p class="warn">Periksa NIK ini dengan KTP/KK: digit terakhirnya 0, kemungkinan terpotong oleh Excel.</p>' : ''}
      <form id="isian"><div class="fields duo">${f('Tempat lahir', 'tempat_lahir', 60, 'mis. Jawa Tengah')}${f(`Tanggal lahir${p.tanggal_lahir_dari_nik && p.tanggal_lahir ? ' (otomatis dari NIK, cocokkan dengan KTP)' : ''}`, 'tanggal_lahir', 0, '', 'date')}
        ${f('Pekerjaan', 'pekerjaan', 60, 'mis. Petani')}${f('Nomor telepon', 'telepon', 20, 'kosongkan bila tidak ada')}
        ${f('Alamat', 'alamat', 160, 'mis. Gang Serasan RT 003 RW 002')}${f('Tanggal surat (boleh kosong, ditulis tangan)', 'tanggal_surat', 0, '', 'date')}</div>
        <button class="btn">Simpan data</button></form></div>
    <div class="card"><h2>Foto (${Object.keys(p.foto).length}/${total})</h2>
      <p class="muted">Klik kotak untuk memilih foto, atau seret foto ke kotaknya. Foto langsung tersimpan. Sebaiknya memotret dengan posisi HP mendatar.</p>
      ${bagian.map((b) => `<h3>${esc(b.judul)}</h3>
        <div class="slots lebar" style="grid-template-columns:repeat(${b.kolom},minmax(0,230px))">${b.slot.map(([kode, label]) => `<div class="slot" data-slot="${kode}"><b>${esc(label)}</b>
          <button type="button" class="kotak" style="aspect-ratio:${b.foto.lebar} / ${b.foto.tinggi}" data-pilih>${p.foto[kode] ? `<img src="/api/lampiran/${p.id}/foto/${kode}?v=${encodeURIComponent(p.foto[kode].file_name)}" alt="${esc(label)}">` : '<span>+ Pilih foto</span>'}</button>
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden>
          ${p.foto[kode] ? '<button class="btn sm danger" data-del>Hapus</button>' : ''}</div>`).join('')}</div>`).join('')}
    </div>`);
  const pakaiMode = () => $$('.kotak img', main).forEach((img) => { img.style.objectFit = $('#mode', main).value === 'utuh' ? 'contain' : 'cover'; });
  pakaiMode();
  $('#mode', main).onchange = (e) => { simpanModeLampiran(e.target.value); pakaiMode(); };
  // Tanggal lahir yang tidak diubah tetap dianggap "otomatis dari NIK" (ikut berubah bila NIK diperbaiki).
  const tglAwal = $('[name=tanggal_lahir]', main).value;
  const simpanIsian = () => {
    const body = Object.fromEntries(new FormData($('#isian', main)));
    if (p.tanggal_lahir_dari_nik && body.tanggal_lahir === tglAwal) body.tanggal_lahir = '';
    return api(`/lampiran/${p.id}`, { method: 'PUT', body });
  };
  $('#isian', main).onsubmit = async (e) => { e.preventDefault(); try { await simpanIsian(); toast('Data tersimpan.'); await route(); } catch (err) { fail(err); } };
  $('#edit', main).onclick = async () => { try { await simpanIsian(); await formPenerima(p); } catch (e) { fail(e); } };
  $('#unduh', main).onclick = async (e) => {
    const tombol = e.target;
    try { await simpanIsian(); } catch (err) { return fail(err); }
    return unduh(`/api/lampiran/${p.id}/docx?mode=${$('#mode', main).value}`, tombol);
  };
  // Muat ulang halaman tanpa kehilangan isian & posisi gulir.
  const segarkan = async () => { const y = window.scrollY; await simpanIsian(); await route(); window.scrollTo(0, y); };
  $$('.slot', main).forEach((box) => {
    const input = $('input', box); const kotak = $('[data-pilih]', box);
    const kirim = async (file) => {
      if (!file) return;
      const fd = new FormData(); fd.append('foto', file);
      kotak.disabled = true; kotak.textContent = 'Mengunggah…';
      try { await api(`/lampiran/${p.id}/foto/${box.dataset.slot}`, { method: 'POST', body: fd }); toast('Foto tersimpan.'); } catch (e) { fail(e); }
      try { await segarkan(); } catch (e) { fail(e); }
    };
    kotak.onclick = () => input.click();
    input.onchange = () => kirim(input.files[0]);
    kotak.ondragover = (e) => { e.preventDefault(); kotak.classList.add('over'); };
    kotak.ondragleave = () => kotak.classList.remove('over');
    kotak.ondrop = (e) => { e.preventDefault(); kotak.classList.remove('over'); kirim(e.dataTransfer.files[0]); };
    $('[data-del]', box)?.addEventListener('click', async () => {
      if (!(await confirmBox('Hapus foto ini?'))) return;
      try { await api(`/lampiran/${p.id}/foto/${box.dataset.slot}`, { method: 'DELETE' }); await segarkan(); } catch (e) { fail(e); }
    });
  });
};

// ---------------- Router ----------------
async function route() {
  const [path, query] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(query);
  if (!ME && path !== '/login') {
    try { ME = await api('/me'); SARAN = await api('/material-saran'); } catch { return pages.login(); }
  }
  if (path === '/login') return pages.login();
  try {
    const m = path.match(/^\/penerima\/(\d+)$/);
    if (m) return await pages.detail(params, m[1]);
    const key = { '/': 'home', '/penerima': 'penerima', '/kelompok': 'kelompok', '/import': 'import', '/master': 'master', '/pengguna': 'pengguna' }[path];
    const n = path.match(/^\/penilaian\/(\d+)$/);
    if (n) return await pages.penilaianIsi(params, n[1]);
    if (path === '/penilaian') return await pages.penilaian(params);
    const l = path.match(/^\/lampiran\/(\d+)$/);
    if (l) return await pages.lampiranIsi(params, l[1]);
    if (path === '/lampiran') return await pages.lampiran(params);
    await (pages[key] || pages.home)(params);
  } catch (e) { fail(e); }
}
window.addEventListener('hashchange', route);
route();
