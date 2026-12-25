/* ============================================================
   Modul Monitoring Santri — frontend (wali: mutabaah; admin: kelola)
   Dimuat setelah app.js. Memakai state, apiFetch, esc, icon, toast,
   openDialog, renderEmpty, render dari app.js.
   ============================================================ */

state.mon = { my: null, tanggal: '', loadingMy: false, programs: null, masters: null, progId: '', tasks: [], enroll: [], busy: false, dash: null, dashTanggal: '', dashLoading: false, rekap: null, rekapDari: '', rekapSampai: '', rekapLoading: false, cert: null, view: 'mutabaah', grafik: null, grafikTab: 'harian', grafikDari: '', grafikSampai: '', grafikProgId: '', grafikChildId: '', grafikLoading: false, grafikError: '', adminView: 'program', detailTab: 'tugas' };

const MON_KAT_LABEL = {
  ibadah_wajib: 'Ibadah Wajib', ibadah_sunnah: 'Ibadah Sunnah', ramadhan: 'Ramadhan', tahfidz: "Tahfidz Al-Qur'an",
  akhlak: 'Akhlak', kemandirian: 'Kemandirian', literasi: 'Literasi', kegiatan_khusus: 'Kegiatan Khusus',
};
const MON_JENIS_LABEL = { checkbox: 'Ya/Tidak', number: 'Angka', text: 'Catatan', select: 'Pilihan', photo: 'Foto', video: 'Video', target: 'Target' };
const MON_STATUS_LABEL = { dikirim: 'Sudah dikirim', menunggu_verifikasi: 'Menunggu verifikasi', terverifikasi: 'Terverifikasi', perlu_perbaikan: 'Perlu perbaikan' };
const MON_PROG_STATUS = { draft: 'Draft', aktif: 'Aktif', selesai: 'Selesai', arsip: 'Arsip' };
const MON_FREK_LABEL = { harian: 'Tugas Harian', mingguan: 'Tugas Mingguan', bulanan: 'Tugas Bulanan', sekali: 'Sekali Selama Program' };
const MON_FREK_BADGE = { harian: 'badge-info', mingguan: 'badge-warn', bulanan: 'badge-neutral', sekali: 'badge-ok' };

function monToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function monShift(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  const p = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}
function monOpts(map, sel) {
  return Object.entries(map).map(([k, v]) => `<option value="${esc(k)}" ${k === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
}

/* ================= GRAFIK PERKEMBANGAN =================
   Metrik (dari mon_grafik): persen tugas wajib harian yang selesai.
   Harian digambar sebagai grafik garis SVG (persen hari itu + kumulatif);
   per kelas / per santri / per tugas sebagai bar horizontal HTML.
   Setiap grafik selalu disertai tabel datanya di bawahnya. */
const MON_GRAFIK_TABS = [
  ['harian', 'Harian'],
  ['per_kelas', 'Per Kelas'],
  ['per_santri', 'Per Santri'],
  ['per_tugas', 'Per Tugas'],
];

function monChartLineHtml(harian) {
  if (!harian.length) return renderEmpty('trending', 'Belum ada data harian', 'Tidak ada tugas wajib harian yang berlaku pada rentang ini.');
  const W = 640, H = 260, padL = 38, padR = 14, padT = 14, padB = 34;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const x = (i) => padL + (harian.length === 1 ? plotW / 2 : (i * plotW) / (harian.length - 1));
  const y = (v) => padT + plotH - (Math.max(0, Math.min(100, Number(v) || 0)) / 100) * plotH;
  const grid = [0, 25, 50, 75, 100].map((v) => `<line x1="${padL}" y1="${y(v)}" x2="${W - padR}" y2="${y(v)}" stroke="var(--border)" stroke-width="1"/><text x="${padL - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${v}%</text>`).join('');
  const labelIdx = new Set();
  const step = Math.max(1, Math.ceil(harian.length / 6));
  harian.forEach((d, i) => { if (i % step === 0 || i === harian.length - 1) labelIdx.add(i); });
  const xLabels = harian.map((d, i) => labelIdx.has(i) ? `<text x="${x(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--muted)">${esc(String(d.tanggal).slice(5))}</text>` : '').join('');
  const line = (key, stroke, dash) => {
    const pts = harian.map((d, i) => `${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join(' ');
    const dots = harian.map((d, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(d[key]).toFixed(1)}" r="3.2" fill="${stroke}"><title>${esc(d.tanggal)}: ${esc(d.persen)}% hari itu, ${esc(d.kumulatif_persen)}% kumulatif (${esc(d.selesai)}/${esc(d.diharapkan)})</title></circle>`).join('');
    return (harian.length > 1 ? `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="2.4" ${dash ? 'stroke-dasharray="6 4"' : ''} stroke-linejoin="round"/>` : '') + dots;
  };
  return `<div class="mon-chart">
    <div class="mon-chart-legend"><span><span class="mon-swatch mon-swatch-line"></span> Persen hari itu</span><span><span class="mon-swatch mon-swatch-dash"></span> Kumulatif</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik garis persen penyelesaian tugas wajib harian" class="mon-chart-svg">${grid}${line('persen', 'var(--primary)', false)}${line('kumulatif_persen', 'var(--accent)', true)}${xLabels}</svg>
  </div>`;
}

function monChartBarHtml(items, limit) {
  const all = items || [];
  if (!all.length) return renderEmpty('trending', 'Belum ada data', 'Tidak ada tugas wajib harian yang berlaku pada rentang ini.');
  const shown = limit && all.length > limit ? all.slice(0, limit) : all;
  const note = shown.length < all.length ? `<p class="muted" style="font-size:12px;margin:0 0 8px">Menampilkan ${shown.length} teratas dari ${all.length}. Semua data ada di tabel bawah.</p>` : '';
  const rows = shown.map((r) => {
    const pct = Math.max(0, Math.min(100, Number(r.persen) || 0));
    return `<div class="mon-bar-row" title="${esc(r.label)}: ${pct}% (${esc(r.selesai)}/${esc(r.diharapkan)})">
      <span class="mon-bar-label">${esc(r.label)}</span>
      <span class="mon-bar-track"><span class="mon-bar-fill" style="width:${pct}%"></span></span>
      <span class="mon-bar-value">${pct}%</span>
    </div>`;
  }).join('');
  return note + `<div class="mon-chart-bars">${rows}</div>`;
}

function monGrafikTabsHtml(tabs) {
  const m = state.mon;
  return `<div class="subtabs" role="tablist" aria-label="Jenis grafik perkembangan">${tabs.map(([k, lbl]) => `<button type="button" role="tab" aria-selected="${m.grafikTab === k}" class="subtab ${m.grafikTab === k ? 'active' : ''}" onclick="monSetGrafikTab('${esc(k)}')">${esc(lbl)}</button>`).join('')}</div>`;
}

function monGrafikIsiHtml(g, tabs) {
  const m = state.mon;
  const r = g.ringkasan || {};
  const stat = (label, val) => `<div class="stat-box stat-emerald"><div class="stat-label">${esc(label)}</div><div class="stat-value">${esc(val)}</div></div>`;
  const headStats = `<div class="grid-2" style="margin-bottom:12px">${stat('Capaian periode', `${r.persen ?? 0}%`)}${stat('Tugas selesai', `${r.selesai ?? 0}/${r.diharapkan ?? 0}`)}${stat('Peserta dihitung', r.peserta_total ?? 0)}${stat('Hari berlaku', r.hari_berlaku ?? 0)}</div>
    <p class="muted" style="font-size:12px;margin:0 0 10px">${esc(g.catatan || '')} Periode ${esc(g.dari)} s/d ${esc(g.sampai)}.</p>`;
  let body = '';
  if (m.grafikTab === 'harian') {
    body = monChartLineHtml(g.harian || []) + ((g.harian || []).length ? `<div class="table-wrap table-responsive" style="margin-top:10px"><table><thead><tr><th>Tanggal</th><th>Selesai</th><th>Diharapkan</th><th>Hari itu</th><th>Kumulatif</th></tr></thead><tbody>${g.harian.map((d) => `<tr><td data-label="Tanggal">${esc(d.tanggal)}</td><td data-label="Selesai">${esc(d.selesai)}</td><td data-label="Diharapkan">${esc(d.diharapkan)}</td><td data-label="Hari itu">${esc(d.persen)}%</td><td data-label="Kumulatif">${esc(d.kumulatif_persen)}%</td></tr>`).join('')}</tbody></table></div>` : '');
  } else if (m.grafikTab === 'per_kelas') {
    body = monChartBarHtml((g.per_kelas || []).map((k) => ({ label: k.kelas, persen: k.persen, selesai: k.selesai, diharapkan: k.diharapkan }))) + ((g.per_kelas || []).length ? `<div class="table-wrap table-responsive" style="margin-top:10px"><table><thead><tr><th>Kelas</th><th>Santri</th><th>Selesai</th><th>Diharapkan</th><th>Persentase</th></tr></thead><tbody>${g.per_kelas.map((k) => `<tr><td data-label="Kelas">${esc(k.kelas)}</td><td data-label="Santri">${esc(k.santri)}</td><td data-label="Selesai">${esc(k.selesai)}</td><td data-label="Diharapkan">${esc(k.diharapkan)}</td><td data-label="Persentase">${esc(k.persen)}%</td></tr>`).join('')}</tbody></table></div>` : '');
  } else if (m.grafikTab === 'per_santri') {
    body = monChartBarHtml((g.per_santri || []).map((s) => ({ label: `${s.nama_santri} (${s.kelas || '-'})`, persen: s.persen, selesai: s.selesai, diharapkan: s.diharapkan })), 15) + ((g.per_santri || []).length ? `<div class="table-wrap table-responsive" style="margin-top:10px"><table><thead><tr><th>Santri</th><th>Kelas</th><th>Hari terisi</th><th>Selesai</th><th>Diharapkan</th><th>Persentase</th></tr></thead><tbody>${g.per_santri.map((s) => `<tr><td data-label="Santri">${esc(s.nama_santri)}</td><td data-label="Kelas">${esc(s.kelas || '-')}</td><td data-label="Hari terisi">${esc(s.hari_terisi)}</td><td data-label="Selesai">${esc(s.selesai)}</td><td data-label="Diharapkan">${esc(s.diharapkan)}</td><td data-label="Persentase">${esc(s.persen)}%</td></tr>`).join('')}</tbody></table></div>` : '');
  } else if (m.grafikTab === 'per_tugas') {
    body = monChartBarHtml((g.per_tugas || []).map((t) => ({ label: t.nama, persen: t.persen, selesai: t.selesai, diharapkan: t.diharapkan }))) + ((g.per_tugas || []).length ? `<div class="table-wrap table-responsive" style="margin-top:10px"><table><thead><tr><th>Tugas</th><th>Kategori</th><th>Hari berlaku</th><th>Selesai</th><th>Diharapkan</th><th>Persentase</th></tr></thead><tbody>${g.per_tugas.map((t) => `<tr><td data-label="Tugas">${esc(t.nama)}</td><td data-label="Kategori">${esc(MON_KAT_LABEL[t.kategori] || t.kategori)}</td><td data-label="Hari berlaku">${esc(t.hari_berlaku)}</td><td data-label="Selesai">${esc(t.selesai)}</td><td data-label="Diharapkan">${esc(t.diharapkan)}</td><td data-label="Persentase">${esc(t.persen)}%</td></tr>`).join('')}</tbody></table></div>` : '');
  }
  return headStats + monGrafikTabsHtml(tabs) + body;
}

function monGrafikRangeHtml(prefix) {
  const m = state.mon;
  return `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
    <input class="input" id="${prefix}_dari" type="date" value="${esc(m.grafikDari || '')}" aria-label="Tanggal dari" />
    <input class="input" id="${prefix}_sampai" type="date" value="${esc(m.grafikSampai || '')}" aria-label="Tanggal sampai" />
    <button type="button" class="btn btn-sm" onclick="monGrafikGoto('${prefix}')">Tampilkan</button>
  </div><p class="muted" style="font-size:12px;margin:0 0 10px">Rentang maksimal 92 hari. Kosongkan tanggal untuk memakai rentang bawaan.</p>`;
}

async function loadMonGrafik() {
  const m = state.mon;
  const isAdmin = state.user?.role === 'admin';
  if (!isAdmin) {
    const child = activeChild();
    if (!child) return;
    if (m.grafikChildId !== child.id) { m.grafikChildId = child.id; m.grafikProgId = ''; m.grafikDari = ''; m.grafikSampai = ''; m.grafik = null; }
  } else if (!m.progId) return;
  m.grafikLoading = true;
  m.grafikError = '';
  render();
  try {
    const params = {};
    if (isAdmin) params.program_id = m.progId;
    else {
      params.child_id = activeChild().id;
      if (m.grafikProgId) params.program_id = m.grafikProgId;
    }
    if (m.grafikDari) params.dari = m.grafikDari;
    if (m.grafikSampai) params.sampai = m.grafikSampai;
    m.grafik = await apiFetch('mon_grafik', { params });
    m.grafikDari = m.grafik.dari || '';
    m.grafikSampai = m.grafik.sampai || '';
    if (!isAdmin && m.grafik.program) m.grafikProgId = m.grafik.program.id;
  } catch (e) {
    m.grafik = null;
    m.grafikError = e.message;
    toast(e.message, 'bad');
  }
  m.grafikLoading = false;
  render();
}

window.monSetGrafikTab = (k) => { state.mon.grafikTab = k; render(); };
window.monGrafikGoto = (prefix) => {
  const d = document.getElementById(prefix + '_dari');
  const s = document.getElementById(prefix + '_sampai');
  state.mon.grafikDari = d ? d.value : '';
  state.mon.grafikSampai = s ? s.value : '';
  loadMonGrafik();
};
window.monSetView = (v) => {
  state.mon.view = v;
  render();
  if (v === 'grafik' && typeof loadMonGrafik === 'function') loadMonGrafik();
};
window.monGrafikProg = (pid) => { state.mon.grafikProgId = pid; state.mon.grafikDari = ''; state.mon.grafikSampai = ''; loadMonGrafik(); };

function monViewToggleHtml() {
  const m = state.mon;
  return `<div class="subtabs" role="tablist" aria-label="Tampilan monitoring">
    <button type="button" role="tab" aria-selected="${m.view === 'mutabaah'}" class="subtab ${m.view === 'mutabaah' ? 'active' : ''}" onclick="monSetView('mutabaah')">${icon('target', 15)}<span>Mutabaah Harian</span></button>
    <button type="button" role="tab" aria-selected="${m.view === 'grafik'}" class="subtab ${m.view === 'grafik' ? 'active' : ''}" onclick="monSetView('grafik')">${icon('trending', 15)}<span>Grafik Perkembangan</span></button>
  </div>`;
}

function renderWaliGrafik() {
  const m = state.mon;
  const child = activeChild();
  const tabs = MON_GRAFIK_TABS.filter(([k]) => k === 'harian' || k === 'per_tugas');
  if (!featureOn('monitoring_grafik')) return `<div class="card">${renderEmpty('trending', 'Grafik tidak aktif', 'Menu Grafik Perkembangan sedang dinonaktifkan admin pondok.')}</div>`;
  let progPick = '';
  if (m.grafik && (m.grafik.programs || []).length > 1) {
    progPick = `<div class="field"><label for="mg_prog">Program</label><select class="input" id="mg_prog" onchange="monGrafikProg(this.value)">${m.grafik.programs.map((p) => `<option value="${esc(p.id)}" ${m.grafik.program && p.id === m.grafik.program.id ? 'selected' : ''}>${esc(p.nama)} (${esc(p.tanggal_mulai)} s/d ${esc(p.tanggal_selesai)})</option>`).join('')}</select></div>`;
  }
  let body = '';
  if (m.grafikLoading) body = renderEmpty('clock', 'Memuat grafik', 'Mohon tunggu sebentar.');
  else if (m.grafikError) body = `<div class="alert alert-warn">${icon('alert', 16)}<span>${esc(m.grafikError)}</span></div>`;
  else if (!m.grafik) body = renderEmpty('trending', 'Grafik Perkembangan', 'Data grafik anak ini belum dimuat.');
  else if (!m.grafik.program) body = renderEmpty('calendarCheck', 'Belum ada program', 'Anak ini belum terdaftar pada program monitoring, jadi belum ada grafik perkembangan.');
  else body = `<p class="muted" style="font-size:12.5px;margin:0 0 10px">Perkembangan <strong>${esc(m.grafik.child?.nama_santri || child?.nama_santri || '')}</strong> pada program <strong>${esc(m.grafik.program.nama)}</strong>. Grafik per kelas dan per santri hanya ada untuk admin pondok.</p>${monGrafikIsiHtml(m.grafik, tabs)}`;
  return `<div class="card">
    <div class="row-between" style="margin-bottom:10px"><h3 style="margin:0;font-size:16px">Grafik Perkembangan</h3></div>
    ${progPick}
    ${monGrafikRangeHtml('mg')}
    ${body}
  </div>`;
}

function monGrafikAdminHtml() {
  const m = state.mon;
  if (!featureOn('monitoring') && state.user?.role !== 'admin') return '';
  const head = `<div class="row-between" style="margin:0 0 8px"><strong>Grafik Perkembangan</strong></div>${monGrafikRangeHtml('mag')}`;
  if (m.grafikLoading) return head + renderEmpty('clock', 'Memuat grafik', 'Mohon tunggu sebentar.');
  if (m.grafikError) return head + `<div class="alert alert-warn">${icon('alert', 16)}<span>${esc(m.grafikError)}</span></div>`;
  if (!m.grafik) return head + `<p class="muted" style="font-size:12px">Grafik belum dimuat.</p>`;
  return head + monGrafikIsiHtml(m.grafik, MON_GRAFIK_TABS);
}

/* ================= WALI ================= */
async function loadMonMy() {
  const child = activeChild();
  if (!child) return;
  state.mon.loadingMy = true;
  render();
  try {
    const res = await apiFetch('mon_my', { params: { child_id: child.id, tanggal: state.mon.tanggal || monToday() } });
    state.mon.my = res;
    state.mon.tanggal = res.tanggal;
  } catch (e) {
    state.mon.my = { error: e.message };
  }
  state.mon.loadingMy = false;
  render();
  if (state.mon.view === 'grafik' && featureOn('monitoring_grafik') && !state.mon.my.error) loadMonGrafik();
}

function renderWaliMonitoring() {
  const m = state.mon;
  if (m.loadingMy && !m.my) return `<div class="card">${renderEmpty('clock', 'Memuat mutabaah', 'Mohon tunggu sebentar.')}</div>`;
  if (!m.my) return `<div class="card">${renderEmpty('target', 'Monitoring Santri', 'Belum ada data.')}</div>`;
  if (m.my.error) return `<div class="alert alert-warn">${icon('alert', 16)}<span>${esc(m.my.error)}</span></div>`;
  const grafikOn = featureOn('monitoring_grafik');
  if (grafikOn && m.view === 'grafik') {
    if (!MON_GRAFIK_TABS.some(([k]) => (k === 'harian' || k === 'per_tugas') && k === m.grafikTab)) m.grafikTab = 'harian';
    return monViewToggleHtml() + renderWaliGrafik();
  }
  const viewToggle = grafikOn ? monViewToggleHtml() : '';
  const my = m.my;
  const today = my.hari_ini;
  const minDate = monShift(today, -my.batas_mundur_hari);
  const canEdit = my.tanggal <= today && my.tanggal >= minDate;
  const nav = `
    <div class="card">
      <div class="row-between">
        <button class="btn btn-sm btn-outline" ${my.tanggal <= minDate ? 'disabled' : ''} onclick="monGoto('${monShift(my.tanggal, -1)}')">${icon('arrowLeft', 14)}</button>
        <div style="text-align:center"><strong>${esc(my.tanggal === today ? 'Hari ini' : my.tanggal)}</strong><div class="muted" style="font-size:12px">${esc(my.child.nama_santri)} · ${esc(my.tanggal)}</div></div>
        <button class="btn btn-sm btn-outline" ${my.tanggal >= today ? 'disabled' : ''} onclick="monGoto('${monShift(my.tanggal, 1)}')">${icon('arrowRight', 14)}</button>
      </div>
      ${canEdit ? '' : `<p class="muted" style="font-size:12px;margin:8px 0 0">Tanggal ini hanya bisa dilihat. Pengisian dibatasi ${my.batas_mundur_hari} hari ke belakang.</p>`}
    </div>`;
  if (!my.programs.length) {
    return viewToggle + nav + `<div class="card">${renderEmpty('calendarCheck', 'Belum ada program aktif', 'Belum ada program monitoring yang diikuti anak ini pada tanggal tersebut.')}</div>`;
  }
  return viewToggle + nav + my.programs.map((p) => `
    <div class="card">
      <div class="row-between"><h3 style="margin:0;font-size:16px">${esc(p.nama)}</h3><span class="muted" style="font-size:12px">${esc(p.tanggal_mulai)} s/d ${esc(p.tanggal_selesai)}</span></div>
      <div class="stat-box stat-emerald" style="margin:10px 0"><div class="stat-label">Tugas wajib hari ini</div><div class="stat-value">${p.progres.wajib_selesai}/${p.progres.wajib_total} (${p.progres.persen}%)</div></div>
      ${monCertWaliBox(p)}
      ${p.tugas.length ? p.tugas.map((t) => monTaskHtml(t, canEdit)).join('') : renderEmpty('clock', 'Belum ada tugas', 'Tidak ada tugas berlaku pada tanggal ini.')}
      ${p.tugas.length ? monDaySummaryHtml(p, my, canEdit) : ''}
    </div>`).join('');
}

function monDaySummaryHtml(p, my, canEdit) {
  const isToday = my.tanggal === my.hari_ini;
  const wajibTotal = p.progres.wajib_total || 0;
  const wajibSelesai = p.progres.wajib_selesai || 0;
  const wajibDone = wajibTotal > 0 ? wajibSelesai >= wajibTotal : p.tugas.every((t) => t.logs.length > 0);
  const allDone = p.tugas.every((t) => t.logs.length > 0);
  if (wajibDone) {
    return `<div class="alert alert-ok" style="margin-top:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
      <div style="font-size:13px">${icon('check', 16)} <strong>${isToday ? 'Tugas hari ini sudah selesai &amp; tersimpan!' : `Tugas ${esc(my.tanggal)} sudah selesai &amp; tersimpan!`}</strong> ${isToday ? 'Silakan tunggu tugas besok lagi.' : ''}${!allDone ? ' <span class="muted">(Masih ada tugas opsional bila ingin diisi.)</span>' : ''}</div>
      ${canEdit ? `<button type="button" class="btn btn-sm btn-outline" onclick="monSaveAllDay('${esc(p.id)}', this)">${icon('check', 14)}<span>Simpan Perubahan</span></button>` : ''}
    </div>`;
  }
  if (!canEdit) return '';
  const sisa = Math.max(0, wajibTotal - wajibSelesai);
  return `<div style="border-top:1px solid var(--border,#e5e7eb);padding-top:12px;margin-top:8px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
    <span class="muted" style="font-size:12.5px">Masih ada <strong>${sisa}</strong> tugas wajib yang belum selesai.</span>
    <button type="button" class="btn btn-sm" onclick="monSaveAllDay('${esc(p.id)}', this)">${icon('check', 14)}<span>Simpan Tugas Hari Ini</span></button>
  </div>`;
}

function monCertWaliBox(p) {
  const boleh = state.user?.role === 'admin' || String(state.settings?.mon_cert_wali_unduh ?? '1') !== '0';
  if (!boleh) return '';
  const c = p.sertifikat;
  if (!c) {
    return `<div style="margin-bottom:10px"><button class="btn btn-sm btn-outline" onclick="monCertWali('${esc(p.id)}')">${icon('fileText', 14)}<span>Unduh Sertifikat</span></button></div>`;
  }
  const periode = `${esc(c.dari)} s/d ${esc(c.sampai)}`;
  if (c.eligible) {
    return `<div class="alert alert-ok" style="margin-bottom:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
      <div style="font-size:12.5px"><strong>Sertifikat siap diunduh</strong> — Capaian dari total seluruh tugas program (${periode}): <strong>${c.persen}%</strong> (${c.wajib_selesai}/${c.wajib_diharapkan} tugas wajib, min. ${c.threshold}%).</div>
      <button class="btn btn-sm" onclick="monCertWali('${esc(p.id)}')">${icon('download', 14)}<span>Unduh Sertifikat</span></button>
    </div>`;
  }
  const ket = c.wajib_diharapkan > 0
    ? `Capaian dari total seluruh tugas program (${periode}) baru <strong>${c.persen}%</strong> (${c.wajib_selesai}/${c.wajib_diharapkan} tugas wajib harian). Syarat minimal <strong>${c.threshold}%</strong> dihitung dari total semua tugas selama program penuh, bukan hanya tugas sampai hari ini.`
    : `Belum ada tugas wajib harian yang dihitung pada periode program (${periode}).`;
  return `<div class="alert alert-bad" style="margin-bottom:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
    <div style="font-size:12.5px"><strong>Sertifikat belum bisa diunduh</strong> — ${ket}</div>
    <button class="btn btn-sm btn-danger" onclick="monCertWali('${esc(p.id)}')">${icon('alert', 14)}<span>Belum Memenuhi (${c.persen}%)</span></button>
  </div>`;
}

function monTaskHtml(t, canEdit) {
  const id = 'mt_' + t.program_task_id;
  const done = t.logs.length > 0;
  const logs = t.logs.map((l) => {
    let v = '';
    if (t.jenis_input === 'checkbox') v = (l.nilai_bool ? 'Ya' : 'Tidak') + (!l.nilai_bool && l.alasan ? ` — ${l.alasan}` : '');
    else if (l.nilai_angka !== null) v = `${l.nilai_angka} ${t.satuan || ''}`;
    else if (l.nilai_pilihan) v = l.nilai_pilihan;
    else v = l.nilai_teks || '';
    return `<div class="muted" style="font-size:12px">${icon('check', 12)} ${esc(v)} · ${esc(MON_STATUS_LABEL[l.status] || l.status)}</div>`;
  }).join('');
  const saveBtn = (jsn) => `<button type="button" class="btn btn-sm${done ? ' btn-outline' : ''}"${done ? ' disabled' : ''} onclick="monSubmit('${esc(t.program_task_id)}','${jsn}','${id}')">${done ? icon('check', 14) + '<span>Tersimpan</span>' : '<span>Simpan</span>'}</button>`;
  let input = '';
  if (canEdit) {
    if (t.jenis_input === 'checkbox') {
      const hasVal = t.logs.length > 0;
      const isYa = hasVal && Number(t.logs[0].nilai_bool) === 1;
      const isTidak = hasVal && Number(t.logs[0].nilai_bool) === 0;
      const alasanSaved = isTidak ? (t.logs[0].alasan || '') : '';
      input = `<div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm ${isYa ? '' : 'btn-outline'}" onclick="monSubmitBool('${esc(t.program_task_id)}',true,this)">${isYa ? icon('check', 14) : ''}<span>Ya</span></button>
          <button type="button" class="btn btn-sm ${isTidak ? 'btn-danger' : 'btn-outline'}" onclick="monPilihTidak('${id}',this)">${isTidak ? icon('x', 14) : ''}<span>Tidak</span></button>
        </div>
        <div id="${id}_wrap" style="${isTidak ? '' : 'display:none'}">
          <div style="display:flex;gap:6px;margin-top:8px;align-items:flex-start">
            <textarea class="input" id="${id}_alasan" rows="2" maxlength="1000" placeholder="Alasan tidak mengerjakan (boleh kosong)">${esc(alasanSaved)}</textarea>
            <button type="button" class="btn btn-sm btn-danger" onclick="monSubmitBool('${esc(t.program_task_id)}',false,this)"><span>Simpan</span></button>
          </div>
        </div>
      </div>`;
    } else if (t.jenis_input === 'number' || t.jenis_input === 'target') {
      input = `<div style="display:flex;gap:6px"><input class="input" id="${id}" type="number" min="0" step="any" placeholder="${t.target !== null ? 'Target ' + t.target : 'Jumlah'}${t.satuan ? ' ' + esc(t.satuan) : ''}" value="${t.logs[0] && t.logs[0].nilai_angka !== null ? esc(t.logs[0].nilai_angka) : ''}" oninput="monDirty(this)" />${saveBtn('number')}</div>`;
    } else if (t.jenis_input === 'text') {
      input = `<div style="display:flex;gap:6px"><textarea class="input" id="${id}" rows="2" maxlength="2000" placeholder="Tulis catatan" oninput="monDirty(this)">${t.logs[0] ? esc(t.logs[0].nilai_teks || '') : ''}</textarea>${saveBtn('text')}</div>`;
    } else if (t.jenis_input === 'select') {
      input = `<div style="display:flex;gap:6px"><select class="input" id="${id}" onchange="monDirty(this)">${t.opsi.map((o) => `<option value="${esc(o)}" ${t.logs[0] && t.logs[0].nilai_pilihan === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>${saveBtn('select')}</div>`;
    } else if (t.jenis_input === 'photo' || t.jenis_input === 'video') {
      // Tugas foto/video: tidak butuh nilai; bukti diupload lewat mon_evidence
      // ke log hari ini (log dibuat dulu dengan mon_submit tanpa nilai).
      const log0 = t.logs[0];
      const accept = t.jenis_input === 'photo' ? 'image/png,image/jpeg,image/webp' : 'video/mp4,video/webm';
      if (log0) {
        input = `<div style="display:flex;gap:6px;align-items:center"><input type="file" id="${id}" accept="${accept}" onchange="monUploadEvidence('${esc(t.program_task_id)}','${esc(log0.id)}','${id}')" /><span class="muted" style="font-size:12px">Unggah bukti</span></div>`;
      } else {
        input = `<div style="display:flex;gap:6px;align-items:center"><button type="button" class="btn btn-sm" onclick="monSubmitFoto('${esc(t.program_task_id)}')">Kirim</button><span class="muted" style="font-size:12px">Kirim tugas untuk membuat log, lalu unggah bukti.</span></div>`;
      }
    } else {
      input = `<div class="muted" style="font-size:12px">Unggah ${esc(MON_JENIS_LABEL[t.jenis_input])} belum tersedia.</div>`;
    }
  }
  const frekLabel = MON_FREK_LABEL[t.frekuensi] || (t.frekuensi || 'Tugas Harian');
  const frekCls = MON_FREK_BADGE[t.frekuensi] || 'badge-neutral';
  return `
    <div style="border-top:1px solid var(--border,#e5e7eb);padding:10px 0">
      <div class="row-between"><strong>${esc(t.nama)}</strong><span class="muted" style="font-size:12px">${esc(MON_KAT_LABEL[t.kategori] || t.kategori)}${done ? ' · ✓' : ''}</span></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:4px">
        <span class="badge ${frekCls}">${esc(frekLabel)}</span>
        <span class="badge badge-neutral">${t.wajib ? 'Wajib' : 'Opsional'}</span>
        ${t.batas_waktu ? `<span class="muted" style="font-size:12px">Batas waktu ${esc(t.batas_waktu)}</span>` : ''}
      </div>
      ${t.deskripsi ? `<div class="muted" style="font-size:12px;margin-top:4px">${esc(t.deskripsi)}</div>` : ''}
      <div style="margin-top:6px">${input}</div>
      ${logs}
    </div>`;
}

window.monGoto = (iso) => { state.mon.tanggal = iso; loadMonMy(); };

/* Tugas foto/video tanpa nilai: kirim (buat log), lalu bukti diupload lewat mon_evidence. */
window.monSubmitFoto = async (ptId) => {
  const child = activeChild();
  if (!child) return;
  try {
    await apiFetch('mon_submit', { params: { child_id: child.id }, body: { program_task_id: ptId, tanggal: state.mon.tanggal } });
    toast('Tugas tersimpan.', 'ok');
    const my = await apiFetch('mon_my', { params: { child_id: child.id, tanggal: state.mon.tanggal } });
    state.mon.my = my;
    render();
  } catch (e) { toast(e.message, 'bad'); }
};

/* Upload bukti foto/video ke log yang sudah ada (input file). */
window.monUploadEvidence = async (ptId, logId, elId) => {
  const el = document.getElementById(elId);
  if (!el || !el.files || el.files.length === 0) return;
  const fd = new FormData();
  fd.append('log_id', logId);
  fd.append('bukti', el.files[0]);
  try {
    await apiFetch('mon_evidence', { method: 'POST', body: fd });
    toast('Bukti tersimpan.', 'ok');
    const child = activeChild();
    if (child) {
      const my = await apiFetch('mon_my', { params: { child_id: child.id, tanggal: state.mon.tanggal } });
      state.mon.my = my;
    }
    render();
  } catch (e) { toast(e.message, 'bad'); }
};

/* Input yang sudah tersimpan diedit lagi: tombol "Tersimpan" (disabled) aktif kembali jadi "Simpan". */
window.monDirty = (el) => {
  const wrap = el.closest('div');
  const b = wrap ? wrap.querySelector('button') : null;
  if (b && b.disabled) {
    b.disabled = false;
    b.classList.remove('btn-outline');
    b.innerHTML = '<span>Simpan</span>';
  }
};

/* Pilih "Tidak": tampilkan field alasan di bawahnya (belum tersimpan;
   klik "Simpan" di samping field itu — atau "Simpan Tugas Hari Ini" — untuk mengirim). */
window.monPilihTidak = (elId, btn) => {
  const wrap = document.getElementById(elId + '_wrap');
  const ta = document.getElementById(elId + '_alasan');
  if (wrap) wrap.style.display = '';
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('button').forEach((b) => {
      if (b === btn) { b.classList.remove('btn-outline'); b.classList.add('btn-danger'); }
      else { b.classList.remove('btn-danger'); b.classList.add('btn-outline'); }
    });
  }
  if (ta) ta.focus();
};

window.monSubmitBool = async (ptId, val, btn) => {
  const child = activeChild();
  if (!child) return;
  if (btn) btn.disabled = true;
  const alasanEl = document.getElementById('mt_' + ptId + '_alasan');
  const alasan = !val && alasanEl ? alasanEl.value : '';
  try {
    await apiFetch('mon_submit', { params: { child_id: child.id }, body: { program_task_id: ptId, tanggal: state.mon.tanggal, nilai: Boolean(val), alasan } });
    toast(val ? 'Tersimpan: Ya.' : 'Tersimpan: Tidak.', 'ok');
    const my = await apiFetch('mon_my', { params: { child_id: child.id, tanggal: state.mon.tanggal } });
    state.mon.my = my;
    render();
  } catch (e) {
    toast(e.message, 'bad');
    if (btn) btn.disabled = false;
  }
};

window.monSubmit = async (ptId, jenis, elId) => {
  const el = document.getElementById(elId);
  if (!el) return;
  const child = activeChild();
  let nilai;
  if (jenis === 'checkbox') nilai = el.checked;
  else nilai = el.value;
  try {
    await apiFetch('mon_submit', { params: { child_id: child.id }, body: { program_task_id: ptId, tanggal: state.mon.tanggal, nilai } });
    toast('Tersimpan.', 'ok');
    const my = await apiFetch('mon_my', { params: { child_id: child.id, tanggal: state.mon.tanggal } });
    state.mon.my = my;
    render();
  } catch (e) {
    toast(e.message, 'bad');
    if (jenis === 'checkbox') el.checked = !el.checked;
  }
};

window.monSaveAllDay = async (progId, btn) => {
  const my = state.mon.my;
  const child = activeChild();
  const prog = my?.programs?.find((p) => p.id === progId);
  if (!child || !prog) return;
  const toSave = [];
  for (const t of prog.tugas) {
    if (t.jenis_input === 'checkbox') {
      // "Tidak" yang sedang ditampilkan field alasannya (baru dipilih / diubah alasannya).
      const aw = document.getElementById('mt_' + t.program_task_id + '_wrap');
      const at = document.getElementById('mt_' + t.program_task_id + '_alasan');
      if (!aw || !at || aw.style.display === 'none') continue;
      const savedTidak = t.logs.length > 0 && Number(t.logs[0].nilai_bool) === 0;
      const savedAlasan = savedTidak ? (t.logs[0].alasan || '') : null;
      if (!t.logs.length || (savedTidak && String(at.value) !== String(savedAlasan)) || (!savedTidak && t.logs.length > 0 && Number(t.logs[0].nilai_bool) === 1)) {
        toSave.push({ ptId: t.program_task_id, nilai: false, alasan: at.value });
      }
      continue;
    }
    if (!['number', 'target', 'text', 'select'].includes(t.jenis_input)) continue;
    const el = document.getElementById('mt_' + t.program_task_id);
    if (!el) continue;
    const val = el.value;
    const wrap = el.closest('div');
    const rowBtn = wrap ? wrap.querySelector('button') : null;
    const isDirty = rowBtn && !rowBtn.disabled;
    const hasLog = t.logs.length > 0;
    if ((!hasLog && String(val).trim() !== '') || (hasLog && isDirty)) {
      toSave.push({ ptId: t.program_task_id, nilai: val });
    }
  }
  if (btn) btn.disabled = true;
  let saved = 0;
  try {
    for (const item of toSave) {
      await apiFetch('mon_submit', { params: { child_id: child.id }, body: { program_task_id: item.ptId, tanggal: state.mon.tanggal, nilai: item.nilai, alasan: item.alasan || '' } });
      saved++;
    }
    const fresh = await apiFetch('mon_my', { params: { child_id: child.id, tanggal: state.mon.tanggal } });
    state.mon.my = fresh;
    const fp = fresh.programs?.find((p) => p.id === progId);
    const doneNow = fp && (fp.progres.wajib_total > 0 ? fp.progres.wajib_selesai >= fp.progres.wajib_total : fp.tugas.every((t) => t.logs.length > 0));
    if (doneNow) toast('Tugas hari ini selesai & tersimpan! Tunggu tugas besok lagi.', 'ok');
    else if (saved > 0) toast(`${saved} tugas tersimpan. Lengkapi tugas wajib yang tersisa.`, 'ok');
    else toast('Belum ada isian baru. Centang atau isi tugas wajib yang tersisa.', 'bad');
    render();
  } catch (e) {
    toast(e.message, 'bad');
    if (btn) btn.disabled = false;
  }
};

/* ================= SERTIFIKAT (capaian tugas wajib pada periode >= ambang di Pengaturan, default 75%) ================= */
function monCertHtml(c) {
  return `<div class="mon-cert">
    <div class="mon-cert-lembaga">${esc(c.nama_pesantren || 'Portal Wali Santri')}</div>
    <h2>SERTIFIKAT</h2>
    <div class="mon-cert-sub">Penyelesaian Program Monitoring Santri</div>
    <p style="margin:0">Diberikan kepada:</p>
    <div class="mon-cert-nama">${esc(c.santri.nama_santri)}</div>
    <div class="muted">${esc(c.santri.kelas || '')}${c.santri.nis ? ' · NIS ' + esc(c.santri.nis) : ''}</div>
    <p style="margin:14px 0 0">Atas penyelesaian program <strong>${esc(c.program.nama)}</strong><br/>periode ${esc(c.dari)} s/d ${esc(c.sampai)} dengan capaian <strong>${c.persen}%</strong> (${c.wajib_selesai}/${c.wajib_diharapkan} tugas wajib harian selesai dari total seluruh program).</p>
    <div class="mon-cert-row"><span>Nomor: ${esc(c.nomor)}</span><span>Diterbitkan ${esc(c.tanggal_terbit)}</span></div>
    ${c.penandatangan?.nama ? `<div style="margin-top:20px;text-align:right"><div style="font-size:12px;color:#555">${esc(c.penandatangan.jabatan || '')}</div><div style="margin-top:38px;font-weight:700">${esc(c.penandatangan.nama)}</div></div>` : ''}
  </div>`;
}

function monCertDialog(c) {
  if (!c.eligible) {
    const alasan = c.wajib_diharapkan > 0
      ? `Capaian tugas wajib harian dari total seluruh tugas program (<strong>${esc(c.dari)} s/d ${esc(c.sampai)}</strong>) baru <strong>${c.persen}%</strong> (${c.wajib_selesai}/${c.wajib_diharapkan} tugas), sedangkan syarat minimal sertifikat adalah <strong>${c.threshold}%</strong> dari total semua tugas selama program penuh — bukan dari tugas yang sudah terlewati saja. Sempurna di hari-hari pertama program belum cukup untuk lolos.`
      : `Belum ada tugas wajib harian yang dihitung pada periode <strong>${esc(c.dari)} s/d ${esc(c.sampai)}</strong>.`;
    const dErr = openDialog({ title: 'Sertifikat Belum Dapat Diunduh', bodyHtml: `
      <div class="alert alert-bad" style="margin-bottom:12px">${icon('alert', 16)}<div>${alasan}</div></div>
      <div class="kk-actions"><button type="button" class="btn" id="mc_err_close"><span>Mengerti</span></button></div>` });
    document.getElementById('mc_err_close').onclick = dErr.close;
    return;
  }
  state.mon.cert = c;
  const d = openDialog({ title: 'Sertifikat Monitoring', bodyHtml: `
    <div class="kk-wrap" id="monCertPreview">${monCertHtml(c)}</div>
    <div class="kk-actions">
      <button type="button" class="btn btn-outline" id="mc_close"><span>Tutup</span></button>
      <button type="button" class="btn btn-outline" id="mc_jpg">${icon('download', 15)}<span>Unduh JPG</span></button>
      <button type="button" class="btn" id="mc_print">${icon('fileText', 15)}<span>Cetak / PDF</span></button>
    </div>` });
  document.getElementById('mc_close').onclick = d.close;
  document.getElementById('mc_jpg').onclick = (e) => monCertJpg(e.currentTarget);
  document.getElementById('mc_print').onclick = () => monCertPrint();
}

window.monCertShow = async (pid, skey) => {
  try {
    // Tanpa dari/sampai: server selalu menilai dari total seluruh program.
    const c = await apiFetch('mon_certificate', { params: { program_id: pid, santri_key: skey } });
    monCertDialog(c);
  } catch (e) { toast(e.message, 'bad'); }
};

window.monCertWali = async (pid) => {
  const child = activeChild();
  if (!child) return;
  try {
    const c = await apiFetch('mon_certificate', { params: { program_id: pid, child_id: child.id } });
    monCertDialog(c);
  } catch (e) { toast(e.message, 'bad'); }
};

window.monCertPrint = () => {
  const c = state.mon.cert;
  if (!c) return;
  let root = document.getElementById('kkPrintRoot');
  if (!root) {
    root = document.createElement('div');
    root.id = 'kkPrintRoot';
    document.body.appendChild(root);
  }
  root.innerHTML = monCertHtml(c);
  let pageStyle = document.getElementById('kkPageStyle');
  if (!pageStyle) {
    pageStyle = document.createElement('style');
    pageStyle.id = 'kkPageStyle';
    document.head.appendChild(pageStyle);
  }
  pageStyle.textContent = '@page { size: A4 landscape; margin: 12mm; }';
  const cleanup = () => { pageStyle.textContent = ''; };
  window.addEventListener('afterprint', cleanup, { once: true });
  setTimeout(cleanup, 60000);
  window.print();
};

async function monCertJpg(btn) {
  const el = document.getElementById('monCertPreview');
  const c = state.mon.cert;
  if (!el || !c) return;
  if (typeof html2canvas !== 'function') { monCertPrint(); return; }
  const semula = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = icon('refresh', 16) + '<span>Membuat JPG</span>'; }
  try {
    const canvas = await html2canvas(el, { backgroundColor: '#ffffff', scale: 2, logging: false });
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/jpeg', 0.92);
    a.download = `Sertifikat_${String(c.santri.nama_santri || 'santri').replace(/[\\/:*?"<>|]+/g, '-')}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Sertifikat (JPG) diunduh.', 'ok');
  } catch (err) {
    toast(`Gagal membuat JPG (${err.message}). Gunakan Cetak / PDF.`, 'bad');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = semula; }
  }
}

/* ================= ADMIN ================= */
async function loadAdminMon() {
  try {
    const [p, m] = await Promise.all([apiFetch('mon_programs'), apiFetch('mon_masters')]);
    state.mon.programs = p.list;
    state.mon.masters = m.list;
  } catch (e) {
    toast(e.message, 'bad');
    state.mon.programs = state.mon.programs || [];
    state.mon.masters = state.mon.masters || [];
  }
  render();
}

async function loadMonProgramDetail(pid) {
  state.mon.progId = pid;
  state.mon.tasks = [];
  state.mon.enroll = [];
  render();
  try {
    const [t, e] = await Promise.all([apiFetch('mon_program_tasks', { params: { program_id: pid } }), apiFetch('mon_enroll', { params: { program_id: pid } })]);
    state.mon.tasks = t.list;
    state.mon.enroll = e.list;
  } catch (err) {
    toast(err.message, 'bad');
  }
  render();
}

function renderAdminMonitoring() {
  const m = state.mon;
  if (!m.programs || !m.masters) return `<div class="card">${renderEmpty('clock', 'Memuat modul Monitoring', 'Mengambil program dan master tugas.')}</div>`;
  const progRows = m.programs.map((p) => `
    <tr>
      <td data-label="Program"><strong>${esc(p.nama)}</strong><div class="muted" style="font-size:12px">${esc(p.tanggal_mulai)} s/d ${esc(p.tanggal_selesai)}</div></td>
      <td data-label="Status"><span class="badge ${({ aktif: 'badge-ok', selesai: 'badge-info', arsip: 'badge-bad' })[p.status] || 'badge-neutral'}">${esc(MON_PROG_STATUS[p.status] || p.status)}</span></td>
      <td data-label="Isi">${p.jumlah_tugas} tugas · ${p.jumlah_santri} santri</td>
      <td data-label="" style="white-space:nowrap"><button class="btn btn-sm btn-outline" onclick="monOpenProgram('${esc(p.id)}')">Kelola</button> <button class="btn btn-sm btn-outline" onclick="monProgramForm('${esc(p.id)}')">${icon('pencil', 14)}</button></td>
    </tr>`).join('');
  /* Master dikelompokkan per kategori; header kelompok punya toggle induk
     (state parsial = indeterminate) untuk mengaktifkan/nonaktifkan semua tugas kelompok itu sekaligus. */
  const katUrutan = Object.keys(MON_KAT_LABEL);
  const masterGroups = new Map();
  for (const t of m.masters) {
    if (!masterGroups.has(t.kategori)) masterGroups.set(t.kategori, []);
    masterGroups.get(t.kategori).push(t);
  }
  const katList = [...masterGroups.keys()].sort((a, b) => {
    const ia = katUrutan.indexOf(a); const ib = katUrutan.indexOf(b);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || String(MON_KAT_LABEL[a] || a).localeCompare(String(MON_KAT_LABEL[b] || b));
  });
  const masterGroupsHtml = katList.map((kat) => {
    const items = masterGroups.get(kat);
    const onCount = items.filter((t) => Number(t.aktif)).length;
    const label = MON_KAT_LABEL[kat] || kat;
    const rows = items.map((t) => `
    <tr>
      <td data-label="Tugas"><strong>${esc(t.nama)}</strong>${t.aktif ? '' : ' <span class="muted">(nonaktif)</span>'}</td>
      <td data-label="Input">${esc(MON_JENIS_LABEL[t.jenis_input] || t.jenis_input)}</td>
      <td data-label="Aktif"><label class="switch"><input type="checkbox" aria-label="Aktifkan ${esc(t.nama)}" ${Number(t.aktif) ? 'checked' : ''} onchange="monToggleMaster('${esc(t.id)}', this.checked, this)" /><span class="switch-track" aria-hidden="true"></span></label></td>
      <td data-label=""><button class="btn btn-sm btn-outline" onclick="monMasterForm('${esc(t.id)}')">${icon('pencil', 14)}</button></td>
    </tr>`).join('');
    return `
    <div style="margin-bottom:14px">
      <div class="row-between" style="margin-bottom:6px">
        <strong>${esc(label)} <span class="muted" style="font-weight:400;font-size:12px">(${onCount} dari ${items.length} aktif)</span></strong>
        <label class="switch"><input type="checkbox" data-mon-kat="${esc(kat)}" data-mon-on="${onCount}" data-mon-total="${items.length}" aria-label="Aktifkan semua tugas ${esc(label)}" ${onCount === items.length ? 'checked' : ''} onchange="monToggleKategori('${esc(kat)}', this.checked, this)" /><span class="switch-track" aria-hidden="true"></span></label>
      </div>
      <div class="table-wrap table-responsive"><table><thead><tr><th>Tugas</th><th>Input</th><th>Aktif</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    </div>`;
  }).join('');
  setTimeout(monSyncKatSwitches, 0);
  const av = m.progId ? 'program' : (m.adminView || 'program');
  const sub = `<div class="subtabs admin-subtabs" role="tablist" aria-label="Seksi monitoring admin">
      <button type="button" role="tab" aria-selected="${av === 'program'}" class="subtab ${av === 'program' ? 'active' : ''}" onclick="monSetAdminView('program')">${icon('target', 15)}<span>Program Monitoring</span></button>
      <button type="button" role="tab" aria-selected="${av === 'master'}" class="subtab ${av === 'master' ? 'active' : ''}" onclick="monSetAdminView('master')">${icon('layers', 15)}<span>Master Tugas</span></button>
    </div>`;
  const programCard = `
    <div class="card">
      <div class="row-between" style="margin-bottom:10px"><h3 style="margin:0;font-size:16px">Program Monitoring</h3><button class="btn btn-sm" onclick="monProgramForm('')">${icon('plus', 14)}<span>Program Baru</span></button></div>
      ${m.programs.length ? `<p class="muted" style="font-size:12.5px;margin:0 0 10px">Klik <strong>Kelola</strong> untuk membuka tugas program, dashboard harian, grafik perkembangan, rekap, dan peserta.</p><div class="table-wrap table-responsive"><table><thead><tr><th>Program</th><th>Status</th><th>Isi</th><th></th></tr></thead><tbody>${progRows}</tbody></table></div>` : renderEmpty('target', 'Belum ada program', 'Buat program pertama, misalnya Liburan Semester 1.')}
    </div>
    ${m.progId ? monProgramDetailHtml() : ''}`;
  const masterCard = `
    <div class="card">
      <div class="row-between" style="margin-bottom:10px"><h3 style="margin:0;font-size:16px">Master Tugas</h3><button class="btn btn-sm" onclick="monMasterForm('')">${icon('plus', 14)}<span>Master Baru</span></button></div>
      <p class="muted" style="font-size:12.5px;margin:0 0 10px">Katalog tugas yang bisa dipakai semua program. Ubah di sini, lalu atur tugasnya per program lewat detail program.</p>
      ${m.masters.length ? masterGroupsHtml : renderEmpty('bookmark', 'Belum ada master tugas', 'Tambahkan tugas seperti Salat Subuh atau Murajaah.')}
    </div>`;
  return sub + `<div ${av === 'program' ? '' : 'hidden'}>${programCard}</div><div ${av === 'master' ? '' : 'hidden'}>${masterCard}</div>`;
}

window.monSetAdminView = (v) => {
  state.mon.adminView = v;
  if (v === 'master') state.mon.progId = ''; // pindah ke master menutup detail program yang sedang dibuka
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};
window.monSetDetailTab = (k) => { state.mon.detailTab = k; render(); };

/* Saring baris tabel peserta langsung di DOM (tanpa render ulang, fokus ketik tetap). */
window.monFilterPeserta = (q) => {
  const needle = String(q || '').toLowerCase();
  let shown = 0;
  document.querySelectorAll('#monPesertaTable tbody tr[data-hay]').forEach((tr) => {
    const hit = !needle || String(tr.dataset.hay || '').includes(needle);
    tr.style.display = hit ? '' : 'none';
    if (hit) shown++;
  });
  const emptyRow = document.querySelector('#monPesertaTable .mon-peserta-empty');
  if (emptyRow) emptyRow.style.display = shown === 0 ? '' : 'none';
  const count = document.getElementById('monPesertaCount');
  if (count) count.textContent = `${shown} peserta`;
};

function monProgramDetailHtml() {
  const m = state.mon;
  const prog = m.programs.find((p) => p.id === m.progId);
  if (!prog) return '';
  const taskRows = m.tasks.map((t, idx) => {
    const j = t.jadwal;
    const frekTxt = j ? (MON_FREK_LABEL[j.frekuensi] || j.frekuensi) : '';
    return `<tr class="mon-drag-row" draggable="true" data-pt-id="${esc(t.id)}" ondragstart="monTaskDragStart(event)" ondragover="monTaskDragOver(event)" ondragleave="monTaskDragLeave(event)" ondrop="monTaskDrop(event)" ondragend="monTaskDragEnd(event)"><td class="mon-drag-handle" data-label="Urutan" title="Geser untuk ubah urutan" aria-label="Geser urutan" ontouchstart="monTaskTouchStart(event)" ontouchmove="monTaskTouchMove(event)" ontouchend="monTaskTouchEnd(event)">&#8942;&#8942;</td><td data-label="Tugas"><strong>${esc(t.nama)}</strong>${t.aktif ? '' : ' <span class="muted">(nonaktif)</span>'}</td><td data-label="Kategori">${esc(MON_KAT_LABEL[t.kategori] || t.kategori)}</td><td data-label="Pengaturan hari ini">${j ? esc(frekTxt) + (j.target !== null ? ' · target ' + esc(j.target) : '') + (j.wajib ? ' · wajib' : ' · opsional') : '<span class="muted">belum ada jadwal berlaku</span>'}</td><td data-label=""><div style="display:flex;gap:4px;justify-content:flex-end"><button type="button" class="btn btn-sm btn-outline" title="Geser ke atas" ${idx === 0 ? 'disabled' : ''} onclick="monTaskMove('${esc(t.id)}',-1)">&#8593;</button><button type="button" class="btn btn-sm btn-outline" title="Geser ke bawah" ${idx === m.tasks.length - 1 ? 'disabled' : ''} onclick="monTaskMove('${esc(t.id)}',1)">&#8595;</button><button type="button" class="btn btn-sm btn-outline" title="Edit tugas" onclick="monAssignForm('${esc(t.task_master_id)}')">${icon('pencil', 14)}</button><button type="button" class="btn btn-sm btn-outline" style="color:var(--danger);border-color:var(--danger-border)" title="Hapus dari program" onclick="monDeleteProgramTask('${esc(t.id)}','${esc(t.nama)}')">${icon('trash', 14)}</button></div></td></tr>`;
  }).join('');
  const active = m.enroll.filter((e) => e.status === 'aktif');
  /* Detail program dibagi per seksi sebagai sub-menu: satu seksi tampil
     dalam satu waktu, sisanya tidak ikut ter-render (urutan tab mengikuti
     alur kerja admin: atur tugas -> pantau hari ini -> lihat tren -> rekap -> peserta). */
  const dt = ['tugas', 'dashboard', 'grafik', 'rekap', 'peserta'].includes(m.detailTab) ? m.detailTab : 'tugas';
  const progBadge = { aktif: 'badge-ok', selesai: 'badge-info', arsip: 'badge-bad' }[prog.status] || 'badge-neutral';
  const detailTabs = [
    ['tugas', 'layers', 'Tugas Program'],
    ['dashboard', 'calendarCheck', 'Dashboard'],
    ['grafik', 'trending', 'Grafik Perkembangan'],
    ['rekap', 'fileText', 'Rekap Periode'],
    ['peserta', 'users', 'Peserta (' + active.length + ')'],
  ];
  const detailDesc = {
    tugas: 'Tugas yang berlaku di program ini dan urutannya di tampilan santri. Tambah/ubah tugas dari master tugas.',
    dashboard: 'Potret satu hari: siapa sudah mengisi dan tugas mana yang paling banyak terlewat.',
    grafik: 'Tren penyelesaian tugas wajib harian: per hari, per kelas, per santri, dan per tugas.',
    rekap: 'Akumulasi capaian per santri pada rentang tanggal, lengkap dengan unduh sertifikat.',
    peserta: 'Santri yang terdaftar aktif pada program ini. Hanya peserta aktif yang bisa mengisi mutabaah.',
  }[dt];
  const tugasSection = `
      <div class="row-between" style="margin-bottom:8px"><strong>Tugas program (${m.tasks.length})</strong><button class="btn btn-sm" onclick="monAssignForm('')">${icon('plus', 14)}<span>Tambah / Atur Tugas</span></button></div>
      ${m.tasks.length ? `<p class="muted" style="font-size:12.5px;margin:0 0 8px">Geser baris (&#8942;&#8942;) ke atas/bawah untuk mengubah urutan tampilan tugas di sisi santri.</p><div class="table-wrap table-responsive"><table><thead><tr><th style="width:32px"></th><th>Tugas</th><th>Kategori</th><th>Pengaturan hari ini</th><th></th></tr></thead><tbody id="monTasksTbody">${taskRows}</tbody></table></div>` : renderEmpty('layers', 'Belum ada tugas', 'Pilih master tugas yang dipakai program ini.')}`;
  const pesertaRows = active.map((e) => `<tr data-hay="${escAttr(`${e.nama_santri || ''} ${e.nis || ''} ${e.kelas || ''} ${e.kelompok || ''}`.toLowerCase())}"><td data-label="Santri"><strong>${esc(e.nama_santri)}</strong>${e.nis ? `<div class="muted" style="font-size:12px">NIS ${esc(e.nis)}</div>` : ''}</td><td data-label="Kelas">${esc(e.kelas || '-')}</td><td data-label="Kelompok">${esc(e.kelompok || '-')}</td><td data-label="Status"><span class="badge badge-ok">Aktif</span></td><td data-label="Bergabung"><span class="num">${esc(String(e.joined_at || '').slice(0, 10) || '-')}</span></td></tr>`).join('');
  const pesertaSection = `
      <div class="row-between" style="margin-bottom:10px"><strong>Peserta (${active.length} aktif)</strong><button class="btn btn-sm" onclick="monEnrollForm()">${icon('users', 14)}<span>Daftarkan Santri</span></button></div>
      ${active.length ? `<div class="search-row"><div class="search-box">${icon('search', 16)}<input class="input" id="monPesertaSearch" type="search" placeholder="Cari nama, NIS, kelas…" aria-label="Cari peserta" oninput="monFilterPeserta(this.value)" /></div><span class="muted" id="monPesertaCount" style="font-size:12px;white-space:nowrap">${active.length} peserta</span></div>
      <div class="table-wrap table-responsive"><table id="monPesertaTable"><thead><tr><th>Santri</th><th>Kelas</th><th>Kelompok</th><th>Status</th><th>Bergabung</th></tr></thead><tbody>${pesertaRows}<tr class="mon-peserta-empty" style="display:none"><td colspan="5" class="empty">Tidak ada peserta yang cocok dengan pencarian.</td></tr></tbody></table></div>` : renderEmpty('users', 'Belum ada peserta', 'Daftarkan santri agar wali bisa mengisi mutabaah.')}`;
  const sectionBody = dt === 'dashboard' ? monDashboardHtml()
    : dt === 'grafik' ? monGrafikAdminHtml()
    : dt === 'rekap' ? monRekapHtml()
    : dt === 'peserta' ? pesertaSection
    : tugasSection;
  return `
    <div class="card card-tahfidz">
      <div class="mon-detail-head">
        <div>
          <h3>${esc(prog.nama)}</h3>
          <div class="muted" style="font-size:12.5px">${esc(prog.tanggal_mulai)} s/d ${esc(prog.tanggal_selesai)} &middot; ${m.tasks.length} tugas &middot; ${active.length} peserta aktif</div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="badge ${progBadge}">${esc(MON_PROG_STATUS[prog.status] || prog.status)}</span>
          <button class="btn btn-sm btn-outline" onclick="state.mon.progId='';render()">Tutup</button>
        </div>
      </div>
      <div class="subtabs admin-subtabs mon-detail-tabs" role="tablist" aria-label="Seksi detail program">
        ${detailTabs.map(([k, ico, lbl]) => `<button type="button" role="tab" aria-selected="${dt === k}" class="subtab ${dt === k ? 'active' : ''}" onclick="monSetDetailTab('${esc(k)}')">${icon(ico, 15)}<span>${esc(lbl)}</span></button>`).join('')}
      </div>
      <p class="muted mon-sec-desc">${esc(detailDesc)}</p>
      ${sectionBody}
    </div>`;
}

let monDragId = '';
window.monTaskDragStart = (e) => {
  const tr = e.currentTarget;
  monDragId = tr.dataset.ptId || '';
  tr.classList.add('mon-dragging');
  if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', monDragId); }
};
window.monTaskDragOver = (e) => {
  e.preventDefault();
  const tr = e.currentTarget;
  if (tr.dataset.ptId && tr.dataset.ptId !== monDragId) tr.classList.add('mon-drag-over');
};
window.monTaskDragLeave = (e) => { e.currentTarget.classList.remove('mon-drag-over'); };
window.monTaskDragEnd = (e) => {
  e.currentTarget.classList.remove('mon-dragging');
  document.querySelectorAll('#monTasksTbody .mon-drag-over').forEach((el) => el.classList.remove('mon-drag-over'));
  monDragId = '';
};
async function monTaskReorderApply(fromId, toId) {
  if (!fromId || !toId || fromId === toId) return;
  const tasks = state.mon.tasks || [];
  const fromIdx = tasks.findIndex((t) => t.id === fromId);
  const toIdx = tasks.findIndex((t) => t.id === toId);
  if (fromIdx < 0 || toIdx < 0) return;
  const prev = tasks.slice();
  const [moved] = tasks.splice(fromIdx, 1);
  tasks.splice(toIdx, 0, moved);
  render();
  try {
    await apiFetch('mon_program_tasks', { method: 'PUT', body: { program_id: state.mon.progId, order: tasks.map((t) => t.id) } });
    toast('Urutan tugas disimpan.', 'ok');
  } catch (err) {
    state.mon.tasks = prev;
    render();
    toast(err.message, 'bad');
  }
}

window.monTaskMove = (ptId, dir) => {
  const tasks = state.mon.tasks || [];
  const idx = tasks.findIndex((t) => t.id === ptId);
  const toIdx = idx + dir;
  if (idx < 0 || toIdx < 0 || toIdx >= tasks.length) return;
  monTaskReorderApply(ptId, tasks[toIdx].id);
};

let monTouchOverId = '';
window.monTaskTouchStart = (e) => {
  const tr = e.currentTarget.closest('tr');
  if (!tr) return;
  monDragId = tr.dataset.ptId || '';
  monTouchOverId = '';
  tr.classList.add('mon-dragging');
};
window.monTaskTouchMove = (e) => {
  if (!monDragId || !e.touches?.length) return;
  e.preventDefault();
  const touch = e.touches[0];
  const el = document.elementFromPoint(touch.clientX, touch.clientY);
  const tr = el ? el.closest('#monTasksTbody tr.mon-drag-row') : null;
  document.querySelectorAll('#monTasksTbody .mon-drag-over').forEach((row) => row.classList.remove('mon-drag-over'));
  if (tr && tr.dataset.ptId && tr.dataset.ptId !== monDragId) {
    tr.classList.add('mon-drag-over');
    monTouchOverId = tr.dataset.ptId;
  } else {
    monTouchOverId = '';
  }
};
window.monTaskTouchEnd = () => {
  document.querySelectorAll('#monTasksTbody .mon-dragging, #monTasksTbody .mon-drag-over').forEach((row) => row.classList.remove('mon-dragging', 'mon-drag-over'));
  const fromId = monDragId;
  const toId = monTouchOverId;
  monDragId = '';
  monTouchOverId = '';
  if (fromId && toId) monTaskReorderApply(fromId, toId);
};

window.monTaskDrop = (e) => {
  e.preventDefault();
  const target = e.currentTarget;
  target.classList.remove('mon-drag-over');
  const targetId = target.dataset.ptId || '';
  monTaskReorderApply(monDragId, targetId);
};

async function loadMonDashboard() {
  const m = state.mon;
  if (!m.progId) return;
  m.dashLoading = true;
  render();
  try {
    m.dash = await apiFetch('mon_dashboard', { params: { program_id: m.progId, tanggal: m.dashTanggal || monToday() } });
    m.dashTanggal = m.dash.tanggal;
  } catch (e) {
    m.dash = null;
    toast(e.message, 'bad');
  }
  m.dashLoading = false;
  render();
}

function monDashboardHtml() {
  const m = state.mon;
  const tgl = m.dashTanggal || monToday();
  const head = `<div class="row-between" style="margin:0 0 8px"><strong>Dashboard harian</strong>
    <div style="display:flex;gap:6px;align-items:center"><input class="input" id="md_tgl" type="date" value="${esc(tgl)}" /><button class="btn btn-sm" onclick="monDashGoto(document.getElementById('md_tgl').value)">Tampilkan</button></div></div>`;
  if (m.dashLoading) return head + renderEmpty('clock', 'Memuat dashboard', 'Mohon tunggu sebentar.');
  const d = m.dash;
  if (!d) return head + `<p class="muted" style="font-size:12px">Pilih tanggal lalu tekan Tampilkan.</p>`;
  const r = d.ringkasan;
  const stat = (label, val) => `<div class="stat-box stat-emerald"><div class="stat-label">${esc(label)}</div><div class="stat-value">${esc(val)}</div></div>`;
  const tugasRows = d.tugas.map((t) => `<tr><td data-label="Tugas"><strong>${esc(t.nama)}</strong>${t.wajib ? '' : ' <span class="muted">(opsional)</span>'}<div class="muted" style="font-size:12px">${esc(MON_KAT_LABEL[t.kategori] || t.kategori)}</div></td><td data-label="Terisi">${t.jumlah_isi}/${r.peserta_total} (${t.persen}%)</td></tr>`).join('');
  const santriRows = d.santri.map((s) => `<tr><td data-label="Santri">${esc(s.nama_santri)}<div class="muted" style="font-size:12px">${esc(s.kelas || '-')}</div></td><td data-label="Tugas wajib">${s.wajib_selesai}/${s.wajib_total} (${s.persen}%)</td></tr>`).join('');
  return head + `
    <div class="grid-2" style="margin-bottom:10px">${stat('Peserta', r.peserta_total)}${stat('Sudah mengisi', r.sudah_mengisi)}${stat('Belum mengisi', r.belum_mengisi)}${stat('Menunggu verifikasi', r.menunggu_verifikasi)}</div>
    ${d.tugas.length ? `<div class="table-wrap table-responsive"><table><thead><tr><th>Tugas</th><th>Terisi</th></tr></thead><tbody>${tugasRows}</tbody></table></div>` : `<p class="muted" style="font-size:12px">Tidak ada tugas berlaku pada tanggal ini.</p>`}
    ${d.santri.length ? `<div class="table-wrap table-responsive" style="margin-top:10px"><table><thead><tr><th>Santri</th><th>Tugas wajib</th></tr></thead><tbody>${santriRows}</tbody></table></div>` : ''}`;
}

window.monDashGoto = (iso) => { state.mon.dashTanggal = iso; loadMonDashboard(); };

window.monOpenProgram = (pid) => { state.mon.adminView = 'program'; state.mon.detailTab = 'tugas'; state.mon.dash = null; state.mon.dashTanggal = ''; state.mon.rekap = null; state.mon.rekapDari = ''; state.mon.rekapSampai = ''; state.mon.grafik = null; state.mon.grafikDari = ''; state.mon.grafikSampai = ''; state.mon.grafikTab = 'harian'; loadMonProgramDetail(pid).then(loadMonDashboard).then(() => loadMonRekap()).then(() => loadMonGrafik()); };

async function loadMonRekap() {
  const m = state.mon;
  if (!m.progId) return;
  m.rekapLoading = true;
  render();
  try {
    const params = { program_id: m.progId };
    if (m.rekapDari) params.dari = m.rekapDari;
    if (m.rekapSampai) params.sampai = m.rekapSampai;
    m.rekap = await apiFetch('mon_rekap', { params });
    m.rekapDari = m.rekap.dari;
    m.rekapSampai = m.rekap.sampai;
  } catch (e) {
    m.rekap = null;
    toast(e.message, 'bad');
  }
  m.rekapLoading = false;
  render();
}

function monRekapHtml() {
  const m = state.mon;
  const head = `<div class="row-between" style="margin:0 0 8px"><strong>Rekap periode</strong>
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><input class="input" id="mr_dari" type="date" value="${esc(m.rekapDari || '')}" aria-label="Tanggal dari" /><input class="input" id="mr_sampai" type="date" value="${esc(m.rekapSampai || '')}" aria-label="Tanggal sampai" /><button class="btn btn-sm" onclick="monRekapGoto(document.getElementById('mr_dari').value, document.getElementById('mr_sampai').value)">Tampilkan</button></div></div>
    <p class="muted" style="font-size:12px;margin:0 0 8px">Rentang maksimal 92 hari. Kosongkan tanggal untuk memakai periode program. Hanya tugas wajib berfrekuensi harian yang dihitung.</p>`;
  if (m.rekapLoading) return head + renderEmpty('clock', 'Memuat rekap', 'Mohon tunggu sebentar.');
  const r = m.rekap;
  if (!r) return head + `<p class="muted" style="font-size:12px">Rekap belum dimuat.</p>`;
  const minPct = r.threshold ?? 75;
  const rows = r.santri.map((s) => {
    // Gerbang sertifikat memakai capaian dari TOTAL seluruh program (cert_*),
    // bukan persen rentang rekap di kolom sebelumnya.
    const certPersen = s.cert_persen ?? s.persen;
    const okCert = s.cert_eligible ?? (s.wajib_diharapkan > 0 && s.persen >= minPct);
    const certCell = okCert
      ? `<button class="btn btn-sm" onclick="monCertShow('${esc(r.program.id)}','${esc(s.santri_key)}')">${icon('download', 14)}<span>Unduh Sertifikat</span></button>`
      : `<span class="badge badge-bad" title="Belum memenuhi syarat minimal ${minPct}% dari total seluruh tugas program ${esc(r.cert_dari || r.program.tanggal_mulai)} s/d ${esc(r.cert_sampai || r.program.tanggal_selesai)}">Belum (${certPersen}% / min ${minPct}%)</span>`;
    return `<tr><td data-label="Santri">${esc(s.nama_santri)}<div class="muted" style="font-size:12px">${esc(s.kelas || '-')}</div></td><td data-label="Hari terisi">${s.hari_terisi}</td><td data-label="Wajib selesai">${s.wajib_selesai}/${s.wajib_diharapkan}</td><td data-label="Persentase">${s.persen}%</td><td data-label="Sertifikat">${certCell}</td></tr>`;
  }).join('');
  return head + `
    <p class="muted" style="font-size:12px;margin:0 0 8px">Periode rekap ${esc(r.dari)} s/d ${esc(r.sampai)} - ${r.hari_berlaku} hari berlaku - ${r.santri.length} santri. Kolom sertifikat memakai syarat minimal ${minPct}% dari total seluruh tugas program (${esc(r.cert_dari || r.program.tanggal_mulai)} s/d ${esc(r.cert_sampai || r.program.tanggal_selesai)}), bukan dari rentang rekap ini dan bukan hanya sampai hari ini. ${esc(r.catatan || '')}</p>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">
      <button class="btn btn-sm btn-outline" onclick="monRekapExportCsv()">${icon('download', 14)}<span>Excel (CSV)</span></button>
      <button class="btn btn-sm btn-outline" onclick="monRekapPrint()">${icon('fileText', 14)}<span>Cetak / PDF</span></button>
    </div>
    ${r.santri.length ? `<div class="table-wrap table-responsive"><table><thead><tr><th>Santri</th><th>Hari terisi</th><th>Wajib selesai</th><th>Persentase</th><th>Sertifikat</th></tr></thead><tbody>${rows}</tbody></table></div>` : renderEmpty('users', 'Belum ada peserta', 'Tidak ada santri aktif pada program ini.')}`;
}

window.monRekapGoto = (dari, sampai) => { state.mon.rekapDari = dari || ''; state.mon.rekapSampai = sampai || ''; loadMonRekap(); };

window.monRekapExportCsv = () => {
  const r = state.mon.rekap;
  if (!r) return;
  const cell = (v) => { const s = String(v ?? ''); return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [['Nama Santri', 'Kelas', 'Hari Terisi', 'Wajib Diharapkan', 'Wajib Selesai', 'Persentase (%)'].join(';')];
  for (const s of r.santri) lines.push([s.nama_santri, s.kelas || '', s.hari_terisi, s.wajib_diharapkan, s.wajib_selesai, s.persen].map(cell).join(';'));
  const blob = new Blob(['\uFEFF' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
  const namaProg = String(r.program?.nama || 'program').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'program';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `RekapMonitoring_${namaProg}_${r.dari}_${r.sampai}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Rekap diunduh (CSV, bisa dibuka di Excel).', 'ok');
};

window.monRekapPrint = () => {
  const r = state.mon.rekap;
  if (!r) return;
  let root = document.getElementById('kkPrintRoot');
  if (!root) {
    root = document.createElement('div');
    root.id = 'kkPrintRoot';
    document.body.appendChild(root);
  }
  const rows = r.santri.map((s) => `<tr><td>${esc(s.nama_santri)}</td><td>${esc(s.kelas || '-')}</td><td>${s.hari_terisi}</td><td>${s.wajib_selesai}/${s.wajib_diharapkan}</td><td>${s.persen}%</td></tr>`).join('');
  root.innerHTML = `<div class="mon-print"><h2>Rekap Monitoring Santri - ${esc(r.program.nama)}</h2><p>Periode ${esc(r.dari)} s/d ${esc(r.sampai)} (${r.hari_berlaku} hari berlaku, ${r.santri.length} santri). ${esc(r.catatan || '')}</p><table><thead><tr><th>Nama Santri</th><th>Kelas</th><th>Hari Terisi</th><th>Wajib Selesai</th><th>Persentase</th></tr></thead><tbody>${rows}</tbody></table><p>Dokumen diterbitkan otomatis dari Portal Wali pada ${esc(monToday())}.</p></div>`;
  let pageStyle = document.getElementById('kkPageStyle');
  if (!pageStyle) {
    pageStyle = document.createElement('style');
    pageStyle.id = 'kkPageStyle';
    document.head.appendChild(pageStyle);
  }
  pageStyle.textContent = '@page { size: A4 portrait; margin: 10mm; }';
  const cleanup = () => { pageStyle.textContent = ''; };
  window.addEventListener('afterprint', cleanup, { once: true });
  setTimeout(cleanup, 60000);
  window.print();
};

window.monProgramForm = (id) => {
  const p = id ? state.mon.programs.find((x) => x.id === id) : null;
  const d = openDialog({ title: p ? 'Ubah Program' : 'Program Baru', bodyHtml: `
    <div class="field"><label>Nama program</label><input class="input" id="mp_nama" maxlength="150" value="${esc(p?.nama)}" /></div>
    <div class="field"><label>Deskripsi</label><textarea class="input" id="mp_desc" rows="2">${esc(p?.deskripsi)}</textarea></div>
    <div class="grid-2"><div class="field"><label>Mulai</label><input class="input" id="mp_mulai" type="date" value="${esc(p?.tanggal_mulai || monToday())}" /></div>
    <div class="field"><label>Selesai</label><input class="input" id="mp_selesai" type="date" value="${esc(p?.tanggal_selesai || monToday())}" /></div></div>
    <div class="field"><label>Status</label><select class="input" id="mp_status">${monOpts(MON_PROG_STATUS, p?.status || 'draft')}</select></div>
    <button class="btn" id="mp_save">Simpan</button>` });
  document.getElementById('mp_save').onclick = async () => {
    try {
      await apiFetch('mon_programs', { body: { id: p?.id || '', nama: document.getElementById('mp_nama').value, deskripsi: document.getElementById('mp_desc').value, tanggal_mulai: document.getElementById('mp_mulai').value, tanggal_selesai: document.getElementById('mp_selesai').value, status: document.getElementById('mp_status').value } });
      d.close();
      toast('Program tersimpan.', 'ok');
      loadAdminMon();
    } catch (e) { toast(e.message, 'bad'); }
  };
};

function monSyncKatSwitches() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('input[data-mon-kat]').forEach((el) => {
    const on = Number(el.dataset.monOn || 0);
    const total = Number(el.dataset.monTotal || 0);
    el.checked = total > 0 && on === total;
    el.indeterminate = on > 0 && on < total;
  });
}

window.monToggleMaster = async (id, on, input) => {
  const t = state.mon.masters.find((x) => x.id === id);
  if (!t) return;
  if (input) input.disabled = true;
  try {
    await apiFetch('mon_masters', { body: { id: t.id, nama: t.nama, kategori: t.kategori, jenis_input: t.jenis_input, target_default: t.target_default ?? '', satuan: t.satuan || '', opsi: t.opsi || [], deskripsi: t.deskripsi || '', aktif: on } });
    t.aktif = on ? 1 : 0;
    toast(on ? 'Tugas diaktifkan.' : 'Tugas dinonaktifkan.', 'ok');
    render();
  } catch (e) {
    toast(e.message, 'bad');
    if (input) input.checked = !on;
  }
  if (input) input.disabled = false;
};

/* Toggle induk per kategori: aktifkan/nonaktifkan semua master dalam kategori itu sekaligus. */
window.monToggleKategori = async (kat, on, input) => {
  const label = MON_KAT_LABEL[kat] || kat;
  if (input) input.disabled = true;
  try {
    const r = await apiFetch('mon_masters_bulk_kategori', { body: { kategori: kat, aktif: on } });
    for (const t of state.mon.masters) if (t.kategori === kat) t.aktif = on ? 1 : 0;
    const n = Number(r.jumlah || 0);
    toast(n === 0
      ? `Tugas ${label} sudah ${on ? 'aktif semua' : 'nonaktif semua'}.`
      : `Tugas ${label}: ${n} tugas ${on ? 'diaktifkan' : 'dinonaktifkan'}.`, 'ok');
    render();
  } catch (e) {
    toast(e.message, 'bad');
    if (input) { input.checked = !on; input.indeterminate = false; }
  }
  if (input) input.disabled = false;
};

window.monMasterForm = (id) => {
  const t = id ? state.mon.masters.find((x) => x.id === id) : null;
  const d = openDialog({ title: t ? 'Ubah Master Tugas' : 'Master Tugas Baru', bodyHtml: `
    <div class="field"><label>Nama tugas</label><input class="input" id="mm_nama" maxlength="150" value="${esc(t?.nama)}" /></div>
    <div class="grid-2"><div class="field"><label>Kategori</label><select class="input" id="mm_kat">${monOpts(MON_KAT_LABEL, t?.kategori)}</select></div>
    <div class="field"><label>Jenis input</label><select class="input" id="mm_jenis">${monOpts(MON_JENIS_LABEL, t?.jenis_input || 'checkbox')}</select></div></div>
    <div class="grid-2"><div class="field"><label>Target default</label><input class="input" id="mm_target" type="number" min="0" step="any" value="${esc(t?.target_default ?? '')}" /></div>
    <div class="field"><label>Satuan</label><input class="input" id="mm_satuan" maxlength="30" value="${esc(t?.satuan)}" /></div></div>
    <div class="field" id="mm_opsi_wrap" style="display:${t?.jenis_input === 'select' ? '' : 'none'}"><label>Pilihan jawaban (minimal 2, pisahkan dengan koma)</label><input class="input" id="mm_opsi" placeholder="Contoh: Baik, Biasa, Kurang" value="${esc((t?.opsi || []).join(', '))}" /></div>
    <div class="field"><label>Deskripsi</label><input class="input" id="mm_desc" maxlength="1000" value="${esc(t?.deskripsi)}" /></div>
    <label style="display:flex;gap:8px;align-items:center;margin-bottom:12px"><input type="checkbox" id="mm_aktif" ${(!t || Number(t.aktif)) ? 'checked' : ''} /> Aktif (hilangkan centang untuk mengarsipkan)</label>
    <button class="btn" id="mm_save">Simpan</button>` });
  const mmSync = () => { document.getElementById('mm_opsi_wrap').style.display = document.getElementById('mm_jenis').value === 'select' ? '' : 'none'; };
  document.getElementById('mm_jenis').onchange = mmSync;
  document.getElementById('mm_save').onclick = async () => {
    try {
      await apiFetch('mon_masters', { body: { id: t?.id || '', nama: document.getElementById('mm_nama').value, kategori: document.getElementById('mm_kat').value, jenis_input: document.getElementById('mm_jenis').value, target_default: document.getElementById('mm_target').value, satuan: document.getElementById('mm_satuan').value, opsi: document.getElementById('mm_opsi').value.split(',').map((s) => s.trim()).filter(Boolean), deskripsi: document.getElementById('mm_desc').value, aktif: document.getElementById('mm_aktif').checked } });
      d.close();
      toast('Master tugas tersimpan.', 'ok');
      loadAdminMon();
    } catch (e) { toast(e.message, 'bad'); }
  };
};

window.monDeleteProgramTask = async (ptId, nama) => {
  if (!confirm(`Hapus tugas "${nama}" dari program ini?`)) return;
  try {
    await apiFetch('mon_program_tasks', { method: 'DELETE', params: { id: ptId } });
    toast('Tugas dihapus dari program.', 'ok');
    loadMonProgramDetail(state.mon.progId);
  } catch (e) { toast(e.message, 'bad'); }
};

window.monAssignForm = (masterId) => {
  const m = state.mon;
  const cur = masterId ? m.tasks.find((x) => x.task_master_id === masterId) : null;
  const j = cur?.jadwal || {};
  const masterOpts = m.masters.filter((x) => Number(x.aktif) || x.id === masterId).map((x) => `<option value="${esc(x.id)}" ${x.id === masterId ? 'selected' : ''}>${esc(x.nama)} (${esc(MON_KAT_LABEL[x.kategori] || x.kategori)})</option>`).join('');
  const d = openDialog({ title: cur ? 'Atur Tugas Program' : 'Tambah Tugas ke Program', bodyHtml: `
    <div class="field"><label>Master tugas</label><select class="input" id="ma_master">${masterOpts}</select></div>
    <div class="grid-2"><div class="field"><label>Frekuensi</label><select class="input" id="ma_frek">${monOpts({ harian: 'Harian', mingguan: 'Mingguan', bulanan: 'Bulanan', sekali: 'Sekali' }, j.frekuensi || 'harian')}</select></div>
    <div class="field"><label>Target</label><input class="input" id="ma_target" type="number" min="0" step="any" value="${esc(j.target ?? '')}" /></div></div>
    <div class="grid-2"><div class="field"><label>Batas waktu (HH:MM)</label><input class="input" id="ma_bw" placeholder="20:00" value="${esc(j.batas_waktu || '')}" /></div>
    <div class="field"><label>Berlaku mulai</label><input class="input" id="ma_berlaku" type="date" min="${monToday()}" value="${monToday()}" /></div></div>
    <div class="grid-2"><div class="field"><label>Tanggal mulai tugas</label><input class="input" id="ma_tm" type="date" value="${esc(j.tanggal_mulai || '')}" /></div>
    <div class="field"><label>Tanggal selesai tugas</label><input class="input" id="ma_ts" type="date" value="${esc(j.tanggal_selesai || '')}" /></div></div>
    <div style="display:grid;gap:6px;margin-bottom:12px">
      <label><input type="checkbox" id="ma_wajib" ${(j.wajib === undefined || Number(j.wajib)) ? 'checked' : ''} /> Wajib</label>
      <label><input type="checkbox" id="ma_bukti" ${Number(j.perlu_bukti) ? 'checked' : ''} /> Perlu bukti</label>
      <label><input type="checkbox" id="ma_verif" ${Number(j.perlu_verifikasi) ? 'checked' : ''} /> Perlu verifikasi</label>
      <label><input type="checkbox" id="ma_multi" ${Number(j.multi_entry) ? 'checked' : ''} /> Boleh lebih dari satu entri per hari</label>
      <label><input type="checkbox" id="ma_aktif" ${(!cur || Number(cur.aktif)) ? 'checked' : ''} /> Aktif di program ini</label>
    </div>
    <p class="muted" style="font-size:12px">Perubahan berlaku mulai tanggal di atas dan tidak mengubah laporan yang sudah dikirim.</p>
    <button class="btn" id="ma_save">Simpan</button>` });
  document.getElementById('ma_save').onclick = async () => {
    const g = (i) => document.getElementById(i);
    try {
      const r = await apiFetch('mon_program_tasks', { body: { program_id: m.progId, program_task_id: cur ? cur.id : '', task_master_id: g('ma_master').value, frekuensi: g('ma_frek').value, target: g('ma_target').value, batas_waktu: g('ma_bw').value, berlaku_mulai: g('ma_berlaku').value, tanggal_mulai: g('ma_tm').value, tanggal_selesai: g('ma_ts').value, wajib: g('ma_wajib').checked, perlu_bukti: g('ma_bukti').checked, perlu_verifikasi: g('ma_verif').checked, multi_entry: g('ma_multi').checked, aktif: g('ma_aktif').checked } });
      d.close();
      toast(r.versi_baru ? 'Tugas tersimpan (versi konfigurasi baru).' : 'Tidak ada perubahan konfigurasi.', 'ok');
      loadMonProgramDetail(m.progId);
    } catch (e) { toast(e.message, 'bad'); }
  };
};

window.monEnrollForm = () => {
  const d = openDialog({ title: 'Daftarkan Santri', small: true, bodyHtml: `
    <div class="field"><label>Peserta</label><select class="input" id="me_mode"><option value="all">Semua santri</option><option value="kelas">Per kelas</option></select></div>
    <div class="field" id="me_kelas_wrap" style="display:none"><label>Kelas (pisahkan koma, persis seperti data portal)</label><input class="input" id="me_kelas" placeholder="7A, 7B" /></div>
    <button class="btn" id="me_save">Daftarkan</button>` });
  document.getElementById('me_mode').onchange = (e) => { document.getElementById('me_kelas_wrap').style.display = e.target.value === 'kelas' ? '' : 'none'; };
  document.getElementById('me_save').onclick = async () => {
    const mode = document.getElementById('me_mode').value;
    const body = { program_id: state.mon.progId, mode };
    if (mode === 'kelas') body.kelas = document.getElementById('me_kelas').value.split(',').map((s) => s.trim()).filter(Boolean);
    try {
      const r = await apiFetch('mon_enroll', { body });
      d.close();
      toast(`${r.ditambahkan} ditambahkan, ${r.diperbarui} diperbarui.`, 'ok');
      loadMonProgramDetail(state.mon.progId);
    } catch (e) { toast(e.message, 'bad'); }
  };
};

window.renderWaliMonitoring = renderWaliMonitoring;
window.renderAdminMonitoring = renderAdminMonitoring;
window.loadMonMy = loadMonMy;
window.loadAdminMon = loadAdminMon;
window.loadMonDashboard = loadMonDashboard;
window.loadMonRekap = loadMonRekap;
window.loadMonGrafik = loadMonGrafik;
window.monGrafikAdminHtml = monGrafikAdminHtml;
window.renderWaliGrafik = renderWaliGrafik;
