/* Demo statis SPK Raskin K-Means (GitHub Pages).
 * Meniru alur aplikasi PHP: data KK → kuesioner → kalkulasi → laporan.
 * Semua data pengunjung disimpan di localStorage browsernya sendiri. */
(function () {
  'use strict';

  const STORE_KEY = 'spkraskin-demo-v1';
  const SKALA = [[0, '0 — Sangat mampu'], [0.25, '0,25 — Mampu'], [0.5, '0,5 — Sedang'], [0.75, '0,75 — Kurang mampu'], [1, '1 — Sangat tidak mampu']];
  const ROUTES = {
    dashboard: ['Dashboard', 'bi-speedometer2', 'utama'],
    kk: ['Data Kepala Keluarga', 'bi-people', 'utama'],
    kuesioner: ['Kuesioner Penilaian', 'bi-ui-checks', 'utama'],
    kalkulasi: ['Kalkulasi K-Means', 'bi-diagram-3', 'utama'],
    laporan: ['Laporan Hasil', 'bi-file-earmark-bar-graph', 'utama'],
    kecamatan: ['Kecamatan', 'bi-geo-alt', 'master'],
    kriteria: ['Kriteria', 'bi-list-check', 'master'],
    cluster: ['Cluster & Centroid Awal', 'bi-bullseye', 'master'],
  };

  /* ---------- state ---------- */
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function freshState() {
    const s = clone(window.SEED);
    s.hasil = [];
    s.seq = { kriteria: Math.max(...s.kriteria.map((k) => k.id)) + 1, kecamatan: s.kecamatan.length + 1, hasil: 1 };
    return s;
  }
  let S;
  try { S = JSON.parse(localStorage.getItem(STORE_KEY)) || freshState(); } catch (_) { S = freshState(); }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (_) { /* mode privat: tetap jalan di memori */ } }

  /* ---------- helpers ---------- */
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n, d = 4) => (n == null ? '-' : Number(n).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const color = (id) => ({ C1: 'danger', C2: 'warning', C3: 'success' }[id] || 'secondary');
  const badge = (id, text) => `<span class="badge text-bg-${color(id)}">${esc(text ?? id)}</span>`;
  const clusterById = (id) => S.clusters.find((c) => c.id === id);
  const kecName = (id) => (S.kecamatan.find((k) => k.id === id) || {}).nama || '-';
  const sortedKrit = () => S.kriteria.slice().sort((a, b) => a.id - b.id);
  const terisi = (nik) => sortedKrit().filter((k) => S.nilai[nik] && S.nilai[nik][k.id] != null).length;
  const lengkap = (nik) => terisi(nik) === S.kriteria.length;
  const latest = () => S.hasil[S.hasil.length - 1] || null;
  const fmtDate = (iso) => new Date(iso).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
  // Pindah halaman; bila hash sama, hashchange tidak terpicu sehingga render manual.
  const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
  function flash(type, msg) { sessionStorage.setItem('flash', JSON.stringify([type, msg])); }
  function showFlash() {
    const f = sessionStorage.getItem('flash'); sessionStorage.removeItem('flash');
    if (!f) { $('#flash').innerHTML = ''; return; }
    const [t, m] = JSON.parse(f);
    $('#flash').innerHTML = `<div class="alert alert-${t} alert-dismissible fade show" role="alert">${esc(m)}<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Tutup"></button></div>`;
  }
  const table = (head, rows, id = '') => `<div class="card"><div class="card-body table-scroll"><table ${id ? `id="${id}"` : ''} class="table table-hover align-middle mb-0"><thead><tr>${head}</tr></thead><tbody>${rows || '<tr><td colspan="9" class="text-body-secondary">Tidak ada data.</td></tr>'}</tbody></table></div></div>`;

  /** Masukan K-Means: hanya KK berkuesioner lengkap, centroid harus lengkap. */
  function kmeansInput() {
    const krit = sortedKrit();
    const points = {};
    for (const kk of S.kk) if (lengkap(kk.nik)) points['n' + kk.nik] = krit.map((k) => S.nilai[kk.nik][k.id]);
    const centroids = {}; const missing = [];
    for (const c of S.clusters) {
      const v = krit.map((k) => (S.centroid[c.id] || {})[k.id]);
      if (v.some((x) => x == null)) missing.push(c.id); else centroids[c.id] = v;
    }
    return { krit, points, centroids, missing, ready: Object.keys(points).length >= S.clusters.length && !missing.length };
  }
  function compute() {
    const inp = kmeansInput();
    const r = KMeans.run(inp.points, inp.centroids, 100);
    r.labels = KMeans.labelBySeverity(r.centroids, Object.fromEntries(S.clusters.map((c) => [c.id, c.urutan])));
    return { inp, r };
  }

  /* ---------- halaman ---------- */
  const pages = {};

  pages.dashboard = () => {
    const nLengkap = S.kk.filter((k) => lengkap(k.nik)).length;
    const last = latest();
    const dist = {}; const perKec = {};
    if (last) for (const row of last.rows) {
      dist[row.cluster] = (dist[row.cluster] || 0) + 1;
      const kk = S.kk.find((k) => k.nik === row.nik); const kn = kk ? kecName(kk.kec) : '-';
      (perKec[kn] = perKec[kn] || {})[row.cluster] = (perKec[kn][row.cluster] || 0) + 1;
    }
    const total = last ? last.rows.length : 0;
    const stat = (label, val, icon, href) => `<div class="col-6 col-xl-3"><div class="card stat-card h-100"><div class="card-body"><div class="text-body-secondary small"><i class="bi ${icon}"></i> ${label}</div><div class="display-6">${val}</div><a href="${href}" class="stretched-link" aria-label="Buka ${label}"></a></div></div></div>`;
    return `<div class="row g-3 mb-4">
      ${stat('Kepala keluarga', S.kk.length, 'bi-people', '#kk')}
      ${stat('Kuesioner lengkap', nLengkap, 'bi-ui-checks', '#kuesioner')}
      ${stat('Belum lengkap', S.kk.length - nLengkap, 'bi-hourglass-split', '#kuesioner/belum')}
      ${stat('Kriteria', S.kriteria.length, 'bi-list-check', '#kriteria')}
    </div>
    <div class="row g-3"><div class="col-lg-5"><div class="card h-100"><div class="card-header">Hasil pengelompokan terakhir</div><div class="card-body">
      ${!last ? `<p class="text-body-secondary">Belum ada hasil tersimpan. Mulai dari sini:</p><a class="btn btn-primary" href="#kalkulasi"><i class="bi bi-play-fill"></i> Jalankan K-Means</a>` :
      `<p class="small text-body-secondary mb-3">${fmtDate(last.at)} · ${last.rows.length} data · ${last.iter} iterasi</p>
       ${S.clusters.slice().sort((a, b) => a.urutan - b.urutan).map((c) => { const n = dist[c.id] || 0; const pct = total ? Math.round(n / total * 1000) / 10 : 0;
        return `<div class="mb-3"><div class="d-flex justify-content-between small"><span>${badge(c.id, c.nama)}</span><span>${n} KK (${num(pct, 1)}%)</span></div>
        <div class="progress" role="progressbar" aria-label="${esc(c.nama)}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar bg-${color(c.id)}" style="width:${pct}%"></div></div></div>`; }).join('')}
       <a href="#laporan">Lihat laporan lengkap &rarr;</a>`}
    </div></div></div>
    <div class="col-lg-7"><div class="card h-100"><div class="card-header">Sebaran per kecamatan</div><div class="card-body table-scroll">
      ${!last ? '<p class="text-body-secondary mb-0">Akan tampil setelah ada hasil perhitungan.</p>' :
      `<table class="table table-sm mb-0"><thead><tr><th>Kecamatan</th>${S.clusters.map((c) => `<th class="text-end">${esc(c.nama)}</th>`).join('')}<th class="text-end">Total</th></tr></thead><tbody>
       ${Object.keys(perKec).sort().map((k) => `<tr><td>${esc(k)}</td>${S.clusters.map((c) => `<td class="text-end">${perKec[k][c.id] || 0}</td>`).join('')}<td class="text-end fw-semibold">${Object.values(perKec[k]).reduce((a, b) => a + b, 0)}</td></tr>`).join('')}
       </tbody></table>`}
    </div></div></div></div>`;
  };

  pages.kk = (arg) => {
    if (arg === 'baru' || (arg && arg.startsWith('ubah-'))) return kkForm(arg === 'baru' ? null : arg.slice(5));
    const last = latest();
    const rows = S.kk.slice().sort((a, b) => a.nama.localeCompare(b.nama)).map((k) => {
      const h = last && last.rows.find((r) => r.nik === k.nik);
      return `<tr><td class="font-monospace small">${esc(k.nik)}</td><td>${esc(k.nama)}</td><td>${esc(kecName(k.kec))}</td>
        <td><span class="badge text-bg-${lengkap(k.nik) ? 'success' : 'secondary'}">${terisi(k.nik)}/${S.kriteria.length}</span></td>
        <td>${h ? badge(h.cluster, clusterById(h.cluster).nama) : '<span class="text-body-secondary">-</span>'}</td>
        <td class="text-end text-nowrap"><a class="btn btn-sm btn-outline-primary" href="#kuesioner/isi-${esc(k.nik)}">Kuesioner</a>
          <a class="btn btn-sm btn-outline-secondary" href="#kk/ubah-${esc(k.nik)}">Ubah</a>
          <button class="btn btn-sm btn-outline-danger" data-act="hapus-kk" data-id="${esc(k.nik)}">Hapus</button></td></tr>`;
    }).join('');
    return `<div class="d-flex flex-wrap gap-2 mb-3"><a class="btn btn-primary" href="#kk/baru"><i class="bi bi-plus-lg"></i> Tambah data</a>
      <input type="search" class="form-control ms-auto" style="max-width:260px" placeholder="Cari nama / NIK" data-filter="#tabel-kk" aria-label="Cari"></div>
      ${table('<th>NIK</th><th>Nama</th><th>Kecamatan</th><th>Kuesioner</th><th>Cluster terakhir</th><th class="text-end">Aksi</th>', rows, 'tabel-kk')}`;
  };

  function kkForm(nik) {
    const k = nik ? S.kk.find((x) => x.nik === nik) : { nik: '', nama: '', kec: '' };
    if (!k) { go('#kk'); return ''; }
    return `<div class="card" style="max-width:620px"><div class="card-body"><form data-form="kk" data-old="${esc(nik || '')}" novalidate>
      <div class="mb-3"><label class="form-label" for="nik">NIK</label><input id="nik" name="nik" class="form-control" value="${esc(k.nik)}" inputmode="numeric" maxlength="16" required><div class="invalid-feedback"></div></div>
      <div class="mb-3"><label class="form-label" for="nama">Nama kepala keluarga</label><input id="nama" name="nama" class="form-control" value="${esc(k.nama)}" maxlength="100" required><div class="invalid-feedback"></div></div>
      <div class="mb-3"><label class="form-label" for="kec">Kecamatan</label><select id="kec" name="kec" class="form-select" required><option value="">— pilih —</option>
        ${S.kecamatan.map((c) => `<option value="${c.id}" ${c.id === k.kec ? 'selected' : ''}>${esc(c.nama)}</option>`).join('')}</select><div class="invalid-feedback"></div></div>
      <button class="btn btn-primary">Simpan</button> <a class="btn btn-link" href="#kk">Batal</a></form></div></div>`;
  }

  pages.kuesioner = (arg) => {
    if (arg && arg.startsWith('isi-')) return kuesionerForm(arg.slice(4));
    const status = arg || 'semua';
    let list = S.kk.slice().sort((a, b) => terisi(a.nik) - terisi(b.nik) || a.nama.localeCompare(b.nama));
    if (status === 'belum') list = list.filter((k) => !lengkap(k.nik));
    if (status === 'lengkap') list = list.filter((k) => lengkap(k.nik));
    const rows = list.map((k) => `<tr><td>${esc(k.nama)}</td><td class="font-monospace small">${esc(k.nik)}</td><td>${esc(kecName(k.kec))}</td>
      <td><span class="badge text-bg-${lengkap(k.nik) ? 'success' : 'secondary'}">${terisi(k.nik)}/${S.kriteria.length}</span></td>
      <td class="text-end"><a class="btn btn-sm ${lengkap(k.nik) ? 'btn-outline-secondary' : 'btn-primary'}" href="#kuesioner/isi-${esc(k.nik)}">${lengkap(k.nik) ? 'Ubah' : 'Isi'}</a></td></tr>`).join('');
    return `<div class="d-flex flex-wrap gap-2 mb-3"><div class="btn-group" role="group" aria-label="Filter status">
      ${[['semua', 'Semua'], ['belum', 'Belum lengkap'], ['lengkap', 'Lengkap']].map(([s, l]) => `<a class="btn btn-outline-secondary ${status === s ? 'active' : ''}" href="#kuesioner/${s}">${l}</a>`).join('')}</div>
      <input type="search" class="form-control ms-auto" style="max-width:260px" placeholder="Cari nama / NIK" data-filter="#tabel-kues" aria-label="Cari"></div>
      ${table('<th>Nama</th><th>NIK</th><th>Kecamatan</th><th>Terisi</th><th class="text-end">Aksi</th>', rows, 'tabel-kues')}`;
  };

  function kuesionerForm(nik) {
    const k = S.kk.find((x) => x.nik === nik);
    if (!k) { go('#kuesioner'); return ''; }
    const cur = S.nilai[nik] || {};
    return `<div class="card mb-3"><div class="card-body py-2"><strong>${esc(k.nama)}</strong> <span class="text-body-secondary">· NIK ${esc(k.nik)} · ${esc(kecName(k.kec))}</span></div></div>
      <form data-form="kuesioner" data-nik="${esc(nik)}"><div class="card mb-3"><div class="card-body">
      ${sortedKrit().map((kr, i) => `<fieldset class="mb-3 pb-3 border-bottom" data-krit="${kr.id}"><legend class="fs-6 fw-semibold mb-1">${i + 1}. ${esc(kr.nama)}</legend>
        <div class="d-flex flex-wrap gap-2">${SKALA.map(([v, l]) => { const id = `n${kr.id}_${String(v).replace('.', '_')}`;
          return `<input type="radio" class="btn-check" name="k${kr.id}" id="${id}" value="${v}" ${cur[kr.id] === v ? 'checked' : ''}><label class="btn btn-sm btn-outline-primary" for="${id}">${l}</label>`; }).join('')}</div></fieldset>`).join('')}
      </div></div><button class="btn btn-primary">Simpan kuesioner</button> <a class="btn btn-link" href="#kuesioner">Batal</a></form>`;
  }

  pages.kalkulasi = (arg) => {
    const inp = kmeansInput();
    const excluded = S.kk.length - Object.keys(inp.points).length;
    let html = `<div class="card mb-3"><div class="card-body"><h2 class="h6">Kesiapan data</h2><ul class="mb-3">
      <li>${Object.keys(inp.points).length} kepala keluarga dengan kuesioner lengkap akan dihitung${excluded ? ` (<a href="#kuesioner/belum">${excluded} belum lengkap</a> tidak diikutkan)` : ''}</li>
      <li>${S.kriteria.length} kriteria, ${S.clusters.length} cluster (K = ${S.clusters.length})</li>
      ${inp.missing.length ? `<li class="text-danger">Centroid awal belum lengkap untuk: ${inp.missing.join(', ')} — <a href="#cluster">lengkapi</a></li>` : ''}</ul>
      <div class="d-flex flex-wrap gap-2"><a class="btn btn-outline-primary ${inp.ready ? '' : 'disabled'}" href="#kalkulasi/hitung"><i class="bi bi-calculator"></i> Hitung &amp; tampilkan proses</a>
      <button class="btn btn-primary" data-act="simpan-hasil" ${inp.ready ? '' : 'disabled'}><i class="bi bi-save"></i> Hitung &amp; simpan hasil</button></div></div></div>`;
    if (arg !== 'hitung' || !inp.ready) return html;

    const { r } = compute();
    const L = r.labels; const cn = (id) => clusterById(L[id]).nama;
    const nama = Object.fromEntries(S.kk.map((k) => ['n' + k.nik, k.nama]));
    const finalIds = Object.keys(r.centroids).sort((a, b) => clusterById(L[a]).urutan - clusterById(L[b]).urutan);
    const relabeled = Object.entries(L).filter(([f, t]) => f !== t);
    const last = r.iterations[r.iterations.length - 1];
    const kh = inp.krit.map((k) => `<th class="text-end" title="${esc(k.nama)}">${esc(k.kode)}</th>`).join('');
    const card = (label, val) => `<div class="col-sm-4"><div class="card"><div class="card-body"><div class="small text-body-secondary">${label}</div><div class="fs-4">${val}</div></div></div></div>`;
    html += `<div class="row g-3 mb-3">${card('Iterasi', r.iterations.length)}${card('Status', r.converged ? 'Konvergen' : 'Batas iterasi')}${card('SSE (jumlah kuadrat jarak)', num(r.sse))}</div>`;
    if (relabeled.length) html += `<div class="alert alert-info">Setelah konvergen, posisi centroid bergeser sehingga nomor cluster awal tidak lagi sesuai tingkat kerentanannya. Label disesuaikan berdasarkan rata-rata skor centroid: ${relabeled.map(([f, t]) => `<span class="text-nowrap">${f} → ${badge(t, clusterById(t).nama)}</span>`).join(' ')}</div>`;
    html += `<div class="card mb-3"><div class="card-header">Centroid akhir</div><div class="card-body table-scroll"><table class="table table-sm table-nowrap mb-0"><thead><tr><th>Cluster</th>${kh}<th class="text-end">Rata-rata</th></tr></thead><tbody>
      ${finalIds.map((c) => `<tr><td>${badge(L[c], cn(c))}</td>${r.centroids[c].map((v) => `<td class="text-end">${num(v)}</td>`).join('')}<td class="text-end fw-semibold">${num(r.centroids[c].reduce((a, b) => a + b, 0) / r.centroids[c].length)}</td></tr>`).join('')}</tbody></table></div></div>`;
    html += `<div class="card mb-3"><div class="card-header">Hasil pengelompokan (iterasi terakhir)</div><div class="card-body table-scroll"><table class="table table-sm table-nowrap mb-0"><thead><tr><th>Nama</th>${finalIds.map((c) => `<th class="text-end">Jarak ke ${esc(cn(c))}</th>`).join('')}<th>Cluster</th></tr></thead><tbody>
      ${Object.entries(last.assignment).map(([p, c]) => `<tr><td>${esc(nama[p])}</td>${finalIds.map((f) => `<td class="text-end ${f === c ? 'cell-min' : ''}">${num(last.distances[p][f])}</td>`).join('')}<td>${badge(L[c], cn(c))}</td></tr>`).join('')}</tbody></table></div></div>`;
    html += `<h2 class="h5">Rincian setiap iterasi</h2><p class="small text-body-secondary">Kode cluster di bawah adalah nomor mentah selama iterasi (sebelum pelabelan berdasarkan keparahan).</p>`;
    html += r.iterations.map((it, i) => `<details class="card mb-2" ${i === 0 ? 'open' : ''}><summary class="card-header">Iterasi ${i + 1}</summary><div class="card-body table-scroll">
      <p class="small text-body-secondary mb-1">Centroid yang dipakai pada iterasi ini:</p>
      <table class="table table-sm table-nowrap"><thead><tr><th>Cluster</th>${kh}</tr></thead><tbody>${Object.entries(it.centroids).map(([c, v]) => `<tr><td>${c}</td>${v.map((x) => `<td class="text-end">${num(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <p class="small text-body-secondary mb-1">Jarak Euclidean setiap data ke centroid (sel hijau = terdekat):</p>
      <table class="table table-sm table-nowrap mb-0"><thead><tr><th>Nama</th>${Object.keys(it.centroids).map((c) => `<th class="text-end">${c}</th>`).join('')}<th>Masuk</th></tr></thead><tbody>
      ${Object.entries(it.assignment).map(([p, c]) => `<tr><td>${esc(nama[p])}</td>${Object.entries(it.distances[p]).map(([cc, d]) => `<td class="text-end ${cc === c ? 'cell-min' : ''}">${num(d)}</td>`).join('')}<td>${c}</td></tr>`).join('')}</tbody></table>
      </div></details>`).join('');
    return html;
  };

  pages.laporan = (arg) => {
    if (!S.hasil.length) return `<div class="alert alert-info">Belum ada hasil tersimpan. Jalankan <a href="#kalkulasi">Kalkulasi K-Means</a> lalu simpan hasilnya.</div>`;
    const [idStr, fKec, fCl] = (arg || '').split('-');
    const run = S.hasil.find((h) => String(h.id) === idStr) || latest();
    let rows = run.rows.map((r) => ({ ...r, kk: S.kk.find((k) => k.nik === r.nik) })).filter((r) => r.kk);
    if (+fKec) rows = rows.filter((r) => r.kk.kec === +fKec);
    if (fCl && clusterById(fCl)) rows = rows.filter((r) => r.cluster === fCl);
    rows.sort((a, b) => clusterById(a.cluster).urutan - clusterById(b.cluster).urutan || kecName(a.kk.kec).localeCompare(kecName(b.kk.kec)) || a.kk.nama.localeCompare(b.kk.nama));
    const count = {}; rows.forEach((r) => { count[r.cluster] = (count[r.cluster] || 0) + 1; });
    window.__laporanRows = rows; window.__laporanRun = run;
    const opt = (v, t, sel) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(t)}</option>`;
    return `<form data-form="laporan" class="row g-2 mb-3 d-print-none">
      <div class="col-md-4"><label class="form-label small mb-0" for="f-id">Perhitungan</label><select id="f-id" name="id" class="form-select">${S.hasil.slice().reverse().map((h) => opt(h.id, `#${h.id} — ${fmtDate(h.at)} (${h.rows.length} data)`, run.id)).join('')}</select></div>
      <div class="col-md-3"><label class="form-label small mb-0" for="f-kec">Kecamatan</label><select id="f-kec" name="kec" class="form-select">${opt(0, 'Semua', fKec || 0)}${S.kecamatan.map((k) => opt(k.id, k.nama, fKec)).join('')}</select></div>
      <div class="col-md-3"><label class="form-label small mb-0" for="f-cl">Cluster</label><select id="f-cl" name="cl" class="form-select">${opt('', 'Semua', fCl || '')}${S.clusters.map((c) => opt(c.id, c.nama, fCl)).join('')}</select></div>
      <div class="col-md-2 d-flex align-items-end"><button class="btn btn-outline-secondary w-100">Terapkan</button></div></form>
      <div class="d-flex flex-wrap gap-2 mb-3 d-print-none"><button class="btn btn-success" data-act="csv"><i class="bi bi-filetype-csv"></i> Unduh CSV (Excel)</button>
      <button class="btn btn-outline-secondary" data-act="print"><i class="bi bi-printer"></i> Cetak / simpan PDF</button></div>
      <div class="card"><div class="card-body"><div class="mb-3"><h2 class="h5 mb-1">Hasil Pengelompokan Kelayakan Penerima Beras Miskin</h2>
      <div class="small text-body-secondary">Perhitungan #${run.id} · ${fmtDate(run.at)} · ${run.iter} iterasi (${run.conv ? 'konvergen' : 'batas iterasi'}) · SSE ${num(run.sse)}</div>
      <div class="mt-2">${S.clusters.map((c) => badge(c.id, `${c.nama}: ${count[c.id] || 0}`)).join(' ')}</div></div>
      <div class="table-scroll"><table class="table table-sm table-striped align-middle mb-0"><thead><tr><th>No</th><th>NIK</th><th>Nama</th><th>Kecamatan</th><th>Cluster</th><th class="text-end">Jarak</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td>${i + 1}</td><td class="font-monospace small">${esc(r.nik)}</td><td>${esc(r.kk.nama)}</td><td>${esc(kecName(r.kk.kec))}</td><td>${badge(r.cluster, clusterById(r.cluster).nama)}</td><td class="text-end">${num(r.jarak)}</td></tr>`).join('') || '<tr><td colspan="6" class="text-body-secondary">Tidak ada data untuk filter ini.</td></tr>'}
      </tbody></table></div></div></div>`;
  };

  pages.kecamatan = (arg) => {
    if (arg === 'baru' || (arg && arg.startsWith('ubah-'))) {
      const k = arg === 'baru' ? { id: '', nama: '' } : S.kecamatan.find((x) => String(x.id) === arg.slice(5));
      if (!k) { go('#kecamatan'); return ''; }
      return `<div class="card" style="max-width:520px"><div class="card-body"><form data-form="kecamatan" data-id="${k.id}" novalidate>
        <label class="form-label" for="nama">Nama kecamatan</label><input id="nama" name="nama" class="form-control" value="${esc(k.nama)}" maxlength="50" required><div class="invalid-feedback"></div>
        <div class="mt-3"><button class="btn btn-primary">Simpan</button> <a class="btn btn-link" href="#kecamatan">Batal</a></div></form></div></div>`;
    }
    const rows = S.kecamatan.slice().sort((a, b) => a.nama.localeCompare(b.nama)).map((k) => {
      const n = S.kk.filter((x) => x.kec === k.id).length;
      return `<tr><td>${esc(k.nama)}</td><td class="text-end">${n}</td><td class="text-end text-nowrap"><a class="btn btn-sm btn-outline-secondary" href="#kecamatan/ubah-${k.id}">Ubah</a>
        <button class="btn btn-sm btn-outline-danger" data-act="hapus-kec" data-id="${k.id}" ${n ? 'disabled title="Masih dipakai"' : ''}>Hapus</button></td></tr>`;
    }).join('');
    return `<a class="btn btn-primary mb-3" href="#kecamatan/baru"><i class="bi bi-plus-lg"></i> Tambah kecamatan</a>${table('<th>Kecamatan</th><th class="text-end">Jumlah KK</th><th class="text-end">Aksi</th>', rows)}`;
  };

  pages.kriteria = (arg) => {
    if (arg === 'baru' || (arg && arg.startsWith('ubah-'))) {
      const k = arg === 'baru' ? { id: '', kode: 'K' + S.seq.kriteria, nama: '' } : S.kriteria.find((x) => String(x.id) === arg.slice(5));
      if (!k) { go('#kriteria'); return ''; }
      return `<div class="card" style="max-width:620px"><div class="card-body"><form data-form="kriteria" data-id="${k.id}" novalidate>
        <div class="mb-3"><label class="form-label" for="kode">Kode</label><input id="kode" name="kode" class="form-control" value="${esc(k.kode)}" maxlength="5" required><div class="invalid-feedback"></div></div>
        <div class="mb-3"><label class="form-label" for="nama">Nama kriteria</label><input id="nama" name="nama" class="form-control" value="${esc(k.nama)}" maxlength="100" required><div class="invalid-feedback"></div></div>
        <button class="btn btn-primary">Simpan</button> <a class="btn btn-link" href="#kriteria">Batal</a></form></div></div>`;
    }
    const rows = sortedKrit().map((k) => `<tr><td>${esc(k.kode)}</td><td>${esc(k.nama)}</td><td class="text-end text-nowrap"><a class="btn btn-sm btn-outline-secondary" href="#kriteria/ubah-${k.id}">Ubah</a>
      <button class="btn btn-sm btn-outline-danger" data-act="hapus-krit" data-id="${k.id}">Hapus</button></td></tr>`).join('');
    return `<p class="text-body-secondary">Setiap kriteria dinilai dengan skala 0–1 (0 = sangat mampu, 1 = sangat tidak mampu).</p>
      <a class="btn btn-primary mb-3" href="#kriteria/baru"><i class="bi bi-plus-lg"></i> Tambah kriteria</a>${table('<th>Kode</th><th>Kriteria</th><th class="text-end">Aksi</th>', rows)}`;
  };

  pages.cluster = () => {
    const cl = S.clusters.slice().sort((a, b) => a.urutan - b.urutan);
    return `<p class="text-body-secondary">Urutan keparahan menentukan label akhir: setelah K-Means konvergen, cluster dengan rata-rata skor centroid tertinggi diberi label urutan 1 (paling rentan), dan seterusnya.</p>
      <form data-form="cluster" novalidate><div class="card mb-3"><div class="card-body table-scroll"><table class="table table-sm align-middle table-nowrap"><thead><tr><th>Kriteria</th>
      ${cl.map((c) => `<th style="min-width:160px">${c.id} · urutan ${c.urutan}<input name="nama_${c.id}" class="form-control form-control-sm mt-1" value="${esc(c.nama)}" aria-label="Nama cluster ${c.id}" required></th>`).join('')}</tr></thead><tbody>
      ${sortedKrit().map((k) => `<tr><td>${esc(k.kode)} — ${esc(k.nama)}</td>${cl.map((c) => { const v = (S.centroid[c.id] || {})[k.id];
        return `<td><input name="v_${c.id}_${k.id}" type="number" min="0" max="1" step="0.0001" class="form-control form-control-sm ${v == null ? 'is-invalid' : ''}" value="${v ?? ''}" aria-label="${c.id} ${esc(k.kode)}" required></td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div></div><button class="btn btn-primary">Simpan centroid awal</button></form>`;
  };

  /* ---------- aksi ---------- */
  function fieldError(form, name, msg) {
    const el = form.elements[name]; el.classList.add('is-invalid');
    const fb = el.parentElement.querySelector('.invalid-feedback'); if (fb) fb.textContent = msg;
    return true;
  }

  const forms = {
    kk(f) {
      const old = f.dataset.old; const nik = f.nik.value.replace(/\D/g, ''); const nama = f.nama.value.trim(); const kec = +f.kec.value;
      let bad = false;
      if (!/^\d{16}$/.test(nik)) bad = fieldError(f, 'nik', 'NIK harus 16 digit angka.');
      else if (nik !== old && S.kk.some((k) => k.nik === nik)) bad = fieldError(f, 'nik', 'NIK sudah terdaftar.');
      if (!nama) bad = fieldError(f, 'nama', 'Nama wajib diisi.');
      if (!S.kecamatan.some((k) => k.id === kec)) bad = fieldError(f, 'kec', 'Pilih kecamatan.');
      if (bad) return;
      if (old) {
        Object.assign(S.kk.find((k) => k.nik === old), { nik, nama, kec });
        if (nik !== old) { S.nilai[nik] = S.nilai[old]; delete S.nilai[old]; S.hasil.forEach((h) => h.rows.forEach((r) => { if (r.nik === old) r.nik = nik; })); }
        save(); flash('success', 'Data diperbarui.'); go('#kk');
      } else {
        S.kk.push({ nik, nama, kec }); save(); flash('success', 'Data ditambahkan. Silakan isi kuesionernya.'); go('#kuesioner/isi-' + nik);
      }
    },
    kuesioner(f) {
      const nik = f.dataset.nik; const vals = {}; let missing = 0;
      for (const k of sortedKrit()) {
        const c = f.querySelector(`input[name="k${k.id}"]:checked`);
        if (!c) { missing++; f.querySelector(`[data-krit="${k.id}"]`).classList.add('text-danger'); } else vals[k.id] = +c.value;
      }
      if (missing) { $('#flash').innerHTML = `<div class="alert alert-danger">Semua kriteria wajib dipilih nilainya (${missing} belum diisi).</div>`; window.scrollTo(0, 0); return; }
      S.nilai[nik] = vals; save();
      flash('success', 'Kuesioner disimpan. Jalankan ulang K-Means agar hasil ikut diperbarui.'); go('#kuesioner');
    },
    kecamatan(f) {
      const nama = f.nama.value.trim(); const id = +f.dataset.id;
      if (!nama) return fieldError(f, 'nama', 'Nama kecamatan wajib diisi.');
      if (S.kecamatan.some((k) => k.nama.toLowerCase() === nama.toLowerCase() && k.id !== id)) return fieldError(f, 'nama', 'Nama kecamatan sudah ada.');
      if (id) S.kecamatan.find((k) => k.id === id).nama = nama; else S.kecamatan.push({ id: S.seq.kecamatan++, nama });
      save(); flash('success', 'Kecamatan disimpan.'); go('#kecamatan');
    },
    kriteria(f) {
      const kode = f.kode.value.trim().toUpperCase(); const nama = f.nama.value.trim(); const id = +f.dataset.id; let bad = false;
      if (!/^[A-Z0-9]{1,5}$/.test(kode)) bad = fieldError(f, 'kode', 'Kode 1–5 huruf/angka, mis. K15.');
      else if (S.kriteria.some((k) => k.kode === kode && k.id !== id)) bad = fieldError(f, 'kode', 'Kode sudah dipakai.');
      if (!nama) bad = fieldError(f, 'nama', 'Nama wajib diisi.');
      if (bad) return;
      if (id) { Object.assign(S.kriteria.find((k) => k.id === id), { kode, nama }); flash('success', 'Kriteria diperbarui.'); }
      else { S.kriteria.push({ id: S.seq.kriteria++, kode, nama }); flash('warning', 'Kriteria ditambahkan. Lengkapi centroid awalnya di menu Cluster dan nilai kuesioner setiap KK sebelum menghitung ulang.'); }
      save(); go('#kriteria');
    },
    cluster(f) {
      const next = {}; let bad = false;
      for (const c of S.clusters) {
        if (!f['nama_' + c.id].value.trim()) { f['nama_' + c.id].classList.add('is-invalid'); bad = true; }
        next[c.id] = {};
        for (const k of S.kriteria) {
          const el = f[`v_${c.id}_${k.id}`]; const v = el.value === '' ? NaN : +el.value;
          if (!(v >= 0 && v <= 1)) { el.classList.add('is-invalid'); bad = true; } else next[c.id][k.id] = v;
        }
      }
      if (bad) { $('#flash').innerHTML = '<div class="alert alert-danger">Nama cluster wajib diisi dan setiap nilai centroid harus angka 0–1.</div>'; return; }
      S.clusters.forEach((c) => { c.nama = f['nama_' + c.id].value.trim(); });
      S.centroid = next; save(); flash('success', 'Cluster dan centroid awal disimpan.'); go('#cluster');
    },
    laporan(f) { go(`#laporan/${f.id.value}-${f.kec.value}-${f.cl.value}`); },
  };

  const actions = {
    'hapus-kk'(id) {
      const k = S.kk.find((x) => x.nik === id);
      if (!k || !confirm(`Hapus ${k.nama} beserta nilai kuesionernya?`)) return;
      S.kk = S.kk.filter((x) => x.nik !== id); delete S.nilai[id]; save(); flash('success', 'Data dihapus.'); render();
    },
    'hapus-kec'(id) {
      if (!confirm('Hapus kecamatan ini?')) return;
      S.kecamatan = S.kecamatan.filter((k) => k.id !== +id); save(); flash('success', 'Kecamatan dihapus.'); render();
    },
    'hapus-krit'(id) {
      const k = S.kriteria.find((x) => x.id === +id);
      if (!k || !confirm(`Hapus kriteria ${k.nama}? Semua nilai kuesioner dan centroid untuk kriteria ini ikut terhapus.`)) return;
      S.kriteria = S.kriteria.filter((x) => x.id !== +id);
      Object.values(S.nilai).forEach((v) => delete v[id]); Object.values(S.centroid).forEach((v) => delete v[id]);
      save(); flash('success', 'Kriteria dihapus.'); render();
    },
    'simpan-hasil'() {
      const { inp, r } = compute();
      const id = S.seq.hasil++;
      S.hasil.push({ id, at: new Date().toISOString(), iter: r.iterations.length, conv: r.converged, sse: r.sse,
        rows: Object.keys(inp.points).map((p) => ({ nik: p.slice(1), cluster: r.labels[r.assignment[p]], jarak: r.distances[p] })) });
      S.hasil = S.hasil.slice(-20); save(); flash('success', `Hasil perhitungan #${id} disimpan.`); go('#laporan');
    },
    csv() {
      const q = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      const lines = [['No', 'NIK', 'Nama', 'Kecamatan', 'Cluster', 'Jarak ke centroid']]
        .concat(window.__laporanRows.map((r, i) => [i + 1, '​' + r.nik, r.kk.nama, kecName(r.kk.kec), clusterById(r.cluster).nama, num(r.jarak, 6)]));
      const blob = new Blob(['﻿' + lines.map((l) => l.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `hasil-kmeans-${window.__laporanRun.id}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    print() { window.print(); },
  };

  /* ---------- router ---------- */
  function render() {
    const [page, arg] = (location.hash.slice(1) || 'dashboard').split('/');
    const key = ROUTES[page] ? page : 'dashboard';
    for (const grp of ['utama', 'master']) {
      $('#menu-' + grp).innerHTML = Object.entries(ROUTES).filter(([, r]) => r[2] === grp).map(([p, [t, icon]]) =>
        `<li class="nav-item"><a class="nav-link ${p === key ? 'active' : 'link-body-emphasis'}" href="#${p}" ${p === key ? 'aria-current="page"' : ''}><i class="bi ${icon}"></i> ${t}</a></li>`).join('');
    }
    $('#page-title').textContent = ROUTES[key][0];
    document.title = `${ROUTES[key][0]} — SPK Raskin K-Means (Demo)`;
    showFlash();
    try { $('#app').innerHTML = pages[key](arg ? decodeURIComponent(arg) : arg); }
    catch (err) { console.error(err); $('#app').innerHTML = `<div class="alert alert-danger">Terjadi kesalahan: ${esc(err.message)}. Coba "Kembalikan data contoh".</div>`; }
    const sb = window.bootstrap && bootstrap.Offcanvas.getInstance($('#sidebar')); if (sb) sb.hide();
  }

  document.addEventListener('submit', (ev) => {
    const f = ev.target.closest('form[data-form]'); if (!f) return;
    ev.preventDefault();
    f.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    forms[f.dataset.form](f);
  });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]'); if (!b) return;
    actions[b.dataset.act](b.dataset.id);
  });
  document.addEventListener('input', (ev) => {
    const el = ev.target; if (!el.matches('input[data-filter]')) return;
    const q = el.value.trim().toLowerCase();
    document.querySelectorAll(el.dataset.filter + ' tbody tr').forEach((r) => { r.hidden = q !== '' && !r.textContent.toLowerCase().includes(q); });
  });
  $('#btn-reset').addEventListener('click', () => {
    if (!confirm('Kembalikan semua data ke data contoh? Perubahan dan hasil perhitungan di browser ini akan hilang.')) return;
    S = freshState(); save(); flash('success', 'Data contoh dipulihkan.'); go('#dashboard');
  });
  window.addEventListener('hashchange', render);
  render();
})();
