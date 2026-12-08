/* ============================================================
   Portal Wali Santri Terpadu - PWA Frontend & Admin Console
   ============================================================ */

const API_BASE = 'api/index.php';
const TOKEN_KEY = 'portalwali_token';

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  user: null,
  settings: { nama_pesantren: 'Pondok Pesantren', subjudul: 'Portal Wali Santri Terpadu' },
  children: [],
  activeChildId: '',
  isDefaultAdminPass: false,
  tab: 'beranda', // wali: beranda | tahfidz | keuangan | akun ; admin: sync | wali | settings | preview
  tahfidzSub: 'hafalan', // hafalan | tahsin | murojaah | mutqin | kehadiran | catatan
  keuSub: 'tagihan', // tagihan | mutasi | riwayat | kepulangan
  keuAkun: 'uang-saku',
  keuTahun: '',
  overviewData: null,
  tahfidzData: null,
  keuData: {},
  keuYears: [],
  adminSync: null,
  adminWaliList: [],
  previewChild: null,
  deferredPrompt: null,
  loading: false,
};

/* ---------------- Monochrome SVG Icons ---------------- */
const ICON_PATHS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M16 14h.01"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  alert: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  sync: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  arrowLeft: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
  building: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
  coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/>',
  fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
};

function icon(name, size = 17) {
  const paths = ICON_PATHS[name] || ICON_PATHS.fileText;
  return `<svg class="ico-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

/* ---------------- PWA Service Worker & Install ---------------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  state.deferredPrompt = e;
  if (state.tab === 'akun') render();
});

/* ---------------- Helpers ---------------- */
function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rp(n) {
  const num = Number(n || 0);
  const abs = Math.abs(Math.round(num));
  const fmt = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (num < 0 ? '-Rp ' : 'Rp ') + fmt;
}

function fmtDate(d) {
  if (!d) return '-';
  return String(d).slice(0, 10);
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function toast(msg, type = '') {
  const c = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function renderEmpty(iconName, title, desc = '', actionHtml = '') {
  return `
    <div class="empty-state">
      <div class="empty-icon">${icon(iconName, 20)}</div>
      <div class="empty-title">${esc(title)}</div>
      ${desc ? `<p class="empty-desc">${esc(desc)}</p>` : ''}
      ${actionHtml ? `<div style="margin-top:12px">${actionHtml}</div>` : ''}
    </div>`;
}

function passwordField(id, label, attrs = '') {
  return `
    <div class="field">
      <label for="${id}">${esc(label)}</label>
      <div class="input-group">
        <input class="input" id="${id}" type="password" ${attrs} />
        <button type="button" class="input-toggle" aria-label="Tampilkan kata sandi" onclick="togglePasswordField('${id}', this)">
          ${icon('eye', 16)}
        </button>
      </div>
    </div>`;
}

window.togglePasswordField = (id, btn) => {
  const inp = document.getElementById(id);
  if (!inp) return;
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  btn.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
  btn.innerHTML = icon(show ? 'eyeOff' : 'eye', 16);
};

function openDialog({ title, bodyHtml, small = false }) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  const titleId = 'dlg-' + Math.random().toString(36).slice(2, 8);
  modal.innerHTML = `
    <div class="modal ${small ? 'modal-sm' : ''}" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
      <div class="row-between" style="margin-bottom:14px">
        <h3 id="${titleId}" style="margin:0;font-size:16px;font-weight:700">${esc(title)}</h3>
        <button type="button" class="btn btn-sm btn-outline btn-icon" data-dlg-close aria-label="Tutup dialog">${icon('x', 16)}</button>
      </div>
      ${bodyHtml}
    </div>`;

  const close = () => {
    document.removeEventListener('keydown', onKey);
    modal.remove();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  modal.querySelector('[data-dlg-close]').onclick = close;
  document.body.appendChild(modal);
  return { modal, close };
}

async function apiFetch(action, opts = {}) {
  const params = new URLSearchParams(opts.params || {});
  params.set('action', action);
  const headers = { ...(opts.headers || {}) };
  if (state.token) headers['Authorization'] = 'Bearer ' + state.token;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_BASE}?${params.toString()}`, {
    method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && action !== 'login') {
    logout(true);
    throw new Error(data.error || 'Sesi berakhir');
  }
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

function activeChild() {
  if (state.user?.role === 'admin' && state.previewChild) return state.previewChild;
  return state.children.find((c) => c.id === state.activeChildId) || state.children[0] || null;
}

function logout(silent = false) {
  state.token = '';
  state.user = null;
  state.children = [];
  state.activeChildId = '';
  state.overviewData = null;
  state.tahfidzData = null;
  state.keuData = {};
  state.previewChild = null;
  localStorage.removeItem(TOKEN_KEY);
  if (!silent) toast('Anda telah keluar.');
  render();
}

/* ---------------- Boot & Data Loading ---------------- */
async function boot() {
  try {
    const pub = await apiFetch('public');
    state.settings = { ...state.settings, ...pub };
  } catch (e) {}

  if (!state.token) {
    render();
    return;
  }

  try {
    const me = await apiFetch('me');
    state.user = me.user;
    state.children = me.children || [];
    state.settings = me.settings || state.settings;
    state.isDefaultAdminPass = !!me.is_default_admin_password;
    if (state.user.role === 'admin') {
      state.tab = 'sync';
      render();
      loadAdminSync();
      loadAdminWali();
    } else {
      state.tab = 'beranda';
      state.activeChildId = state.children[0]?.id || '';
      render();
      if (state.activeChildId) loadOverview();
    }
  } catch (e) {
    render();
  }
}

async function selectChild(childId) {
  state.activeChildId = childId;
  state.overviewData = null;
  state.tahfidzData = null;
  state.keuData = {};
  render();
  if (state.tab === 'beranda') await loadOverview();
  else if (state.tab === 'tahfidz') await loadTahfidz();
  else if (state.tab === 'keuangan') await loadKeuangan();
}

async function loadOverview() {
  const ch = activeChild();
  if (!ch) return;
  try {
    const res = await apiFetch('overview', { params: { child_id: ch.id, tahun: state.keuTahun } });
    state.overviewData = res;
    render();
  } catch (e) {
    toast(e.message, 'bad');
  }
}

async function loadTahfidz() {
  const ch = activeChild();
  if (!ch) return;
  try {
    const res = await apiFetch('tahfidz', { params: { child_id: ch.id } });
    state.tahfidzData = res.tahfidz;
    render();
  } catch (e) {
    state.tahfidzData = { _error: e.message };
    render();
  }
}

async function loadKeuangan(sub = state.keuSub) {
  const ch = activeChild();
  if (!ch) return;
  try {
    if (!state.keuYears.length) {
      apiFetch('keuangan', { params: { child_id: ch.id, sub: 'tahun' } })
        .then((r) => {
          state.keuYears = r.keuangan?.tahun_daftar || [];
          if (!state.keuTahun && r.keuangan?.tahun_aktif) state.keuTahun = String(r.keuangan.tahun_aktif);
          render();
        })
        .catch(() => {});
    }
    const params = { child_id: ch.id, sub };
    if (state.keuTahun) params.tahun = state.keuTahun;
    if (sub === 'mutasi') params.akun = state.keuAkun;
    const apiSub = sub === 'riwayat' ? 'tagihan' : sub;
    params.sub = apiSub;
    const res = await apiFetch('keuangan', { params });
    const cacheKey = sub === 'mutasi' ? `mutasi:${state.keuAkun}` : apiSub;
    state.keuData[cacheKey] = res.keuangan;
    render();
  } catch (e) {
    state.keuData[`err:${sub}`] = e.message;
    render();
  }
}

async function loadAdminSync() {
  try {
    state.adminSync = await apiFetch('admin_sync_preview');
    render();
  } catch (e) {
    toast(e.message, 'bad');
  }
}

async function loadAdminWali() {
  try {
    const res = await apiFetch('admin_wali');
    state.adminWaliList = res.list || [];
    render();
  } catch (e) {
    toast(e.message, 'bad');
  }
}

/* ---------------- Tahfidz Computations ---------------- */
function summarizeTahfidz(data) {
  if (!data || data._error) return null;
  const ziyadah = data.ziyadahHafalan || [];
  const mutqin = data.mutqin || [];
  const murojaah = data.murojaah || [];
  const tahsin = data.tahsin || [];
  const hadir = data.kehadiran || [];

  const allHafalan = [...ziyadah, ...mutqin];
  let pages = 0;
  let juzText = '-';
  if (typeof cakupanHalaman === 'function' && allHafalan.length) {
    const cov = cakupanHalaman(allHafalan);
    pages = cov.full.size;
    if (cov.touched.size) {
      const arr = [...cov.touched];
      const j1 = pageToJuz(Math.min(...arr));
      const j2 = pageToJuz(Math.max(...arr));
      juzText = j1 === j2 ? `Juz ${j1}` : `Juz ${j1}–${j2}`;
    }
  }
  const hadirCount = hadir.filter((h) => String(h.status || '').toLowerCase() === 'hadir').length;
  const pctHadir = hadir.length ? Math.round((hadirCount / hadir.length) * 100) : 0;

  const sortedZ = [...ziyadah].sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
  const lastSetor = sortedZ[0] || null;
  const pctMushaf = Math.min(100, Math.round((pages / 604) * 100));
  return {
    pages,
    pctMushaf,
    juzText,
    totalZiyadah: ziyadah.length,
    totalTahsin: tahsin.length,
    totalMurojaah: murojaah.length,
    totalMutqin: mutqin.length,
    hadirTotal: hadir.length,
    hadirCount,
    pctHadir,
    lastSetor,
  };
}

function setoranTitle(rec) {
  if (typeof formatSetoranLabel === 'function') return formatSetoranLabel(rec);
  return `Surat ${rec.sAwal}:${rec.aAwal} -> ${rec.sAkhir}:${rec.aAkhir}`;
}

/* ---------------- Views ---------------- */
function renderLogin() {
  return `
    <div class="login-wrap">
      <div class="login-card">
        <div class="login-head">
          <img src="assets/img/logo.png" alt="Logo Pesantren" onerror="this.style.display='none'" />
          <h1>${esc(state.settings.nama_pesantren)}</h1>
          <p>${esc(state.settings.subjudul)}</p>
        </div>
        <form id="login-form">
          <div class="field">
            <label for="f-user">Nomor WhatsApp / Username</label>
            <input class="input" id="f-user" placeholder="Contoh: 081234567890" autocomplete="username" required />
          </div>
          ${passwordField('f-pass', 'Kata Sandi', 'placeholder="Masukkan kata sandi" autocomplete="current-password" required')}
          <button class="btn" style="width:100%;margin-top:4px" type="submit">Masuk Portal</button>
        </form>
        <p class="login-foot">
          Satu akun untuk memantau perkembangan Tahfidz dan administrasi Keuangan putra/putri Anda.
        </p>
      </div>
    </div>
  `;
}

function renderTopbar(isAdminMode) {
  return `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand">
          <div class="brand-mark">
            <img src="assets/img/icon-192.png" alt="Logo" onerror="this.remove()" />
          </div>
          <div style="min-width:0">
            <div class="brand-title">${esc(state.settings.nama_pesantren)}</div>
            <div class="brand-sub">${isAdminMode ? 'Panel Admin Portal Wali' : esc(state.user?.nama || 'Wali Santri')}</div>
          </div>
        </div>
        <div class="topbar-actions">
          ${state.previewChild ? `<button class="btn btn-sm btn-outline" onclick="exitPreview()">${icon('arrowLeft', 15)}<span>Kembali</span></button>` : ''}
          <button class="btn btn-sm btn-ghost btn-icon" onclick="refreshCurrent()" aria-label="Muat ulang data" title="Muat ulang">
            ${icon('refresh', 16)}
          </button>
          <button class="btn btn-sm btn-ghost" onclick="logout()" aria-label="Keluar dari portal">
            ${icon('logout', 15)}<span>Keluar</span>
          </button>
        </div>
      </div>
    </header>
  `;
}

function renderChildBar() {
  const ch = activeChild();
  if (!ch) {
    return `<div class="alert alert-warn">${icon('alert', 16)}<span>Akun Anda belum terhubung ke data santri. Silakan hubungi admin pondok.</span></div>`;
  }
  const pills = state.children.length > 1
    ? `<div class="child-pills">${state.children.map((c) => `
        <button class="child-pill ${c.id === ch.id ? 'active' : ''}" onclick="selectChild('${esc(c.id)}')">
          ${esc(c.nama_santri)}${c.kelas ? ` (${esc(c.kelas)})` : ''}
        </button>`).join('')}</div>`
    : `<div class="child-identity">
        <span class="avatar-mono" aria-hidden="true">${esc(initials(ch.nama_santri))}</span>
        <div style="min-width:0">
          <div style="font-weight:700;font-size:15px">${esc(ch.nama_santri)}</div>
          <div class="muted" style="font-size:12px">NIS: ${esc(ch.nis || '-')} &middot; Kelas: ${esc(ch.kelas || '-')}</div>
        </div>
      </div>`;

  return `
    <div class="child-bar">
      ${pills}
      ${state.children.length > 1 ? `<div class="muted num" style="font-size:12px">NIS: ${esc(ch.nis || '-')}</div>` : ''}
    </div>
  `;
}

function renderWaliBeranda() {
  const ch = activeChild();
  if (!ch) return '';
  const ov = state.overviewData;
  if (!ov) return `<div class="card">${renderEmpty('refresh', 'Memuat ringkasan', 'Mengambil data terbaru dari server Tahfidz dan Keuangan.')}</div>`;

  const thOk = ov.tahfidz?.ok;
  const thData = thOk ? ov.tahfidz.data : null;
  const thSum = summarizeTahfidz(thData);

  const keuOk = ov.keuangan?.ok;
  const keu = keuOk ? ov.keuangan.data : null;
  const isPreview = state.user?.role === 'admin' && state.previewChild;

  return `
    <div class="card card-tahfidz">
      <div class="card-header">
        <h2 class="card-title"><span class="card-ico card-ico-emerald">${icon('book', 16)}</span><span>Ringkasan Tahfidz</span></h2>
        ${!isPreview ? `<button class="btn btn-sm btn-outline" onclick="switchWaliTab('tahfidz')"><span>Detail</span>${icon('arrowRight', 14)}</button>` : ''}
      </div>
      ${!thOk ? `<div class="alert alert-warn">${icon('alert', 16)}<span>${esc(ov.tahfidz?.error || 'Data tahfidz belum tersedia.')}</span></div>` : `
        <div class="grid-3">
          <div class="stat-box stat-emerald">
            <div class="stat-label">Hafalan Penuh</div>
            <div class="stat-value">${thSum.pages} hal</div>
            <div class="stat-sub">${esc(thSum.juzText)} (${thSum.pctMushaf}% mushaf)</div>
            <div class="progress-track"><div class="progress-fill" style="width:${thSum.pctMushaf}%"></div></div>
          </div>
          <div class="stat-box stat-sky">
            <div class="stat-label">Setoran Ziyadah</div>
            <div class="stat-value">${thSum.totalZiyadah}x</div>
            <div class="stat-sub">Murojaah ${thSum.totalMurojaah}x</div>
          </div>
          <div class="stat-box stat-sage">
            <div class="stat-label">Kehadiran</div>
            <div class="stat-value">${thSum.pctHadir}%</div>
            <div class="stat-sub">${thSum.hadirCount} dari ${thSum.hadirTotal} sesi</div>
          </div>
        </div>
        ${thSum.lastSetor ? `
          <div class="highlight-row">
            <div>
              <span class="muted">Ziyadah Terakhir (${fmtDate(thSum.lastSetor.tanggal)}):</span>
              <strong>${esc(setoranTitle(thSum.lastSetor))}</strong>
            </div>
            ${thSum.lastSetor.nilai ? `<span class="badge badge-ok">Nilai ${esc(thSum.lastSetor.nilai)}</span>` : ''}
          </div>` : ''}
      `}
    </div>

    <div class="card card-keuangan">
      <div class="card-header">
        <h2 class="card-title"><span class="card-ico card-ico-amber">${icon('wallet', 16)}</span><span>Ringkasan Keuangan</span></h2>
        ${!isPreview ? `<button class="btn btn-sm btn-outline" onclick="switchWaliTab('keuangan')"><span>Detail</span>${icon('arrowRight', 14)}</button>` : ''}
      </div>
      ${!keuOk ? `<div class="alert alert-warn">${icon('alert', 16)}<span>${esc(ov.keuangan?.error || 'Data keuangan belum tersedia.')}</span></div>` : `
        <div class="grid-3" style="margin-bottom:10px">
          <div class="stat-box stat-amber">
            <div class="stat-label">${icon('coins', 13)}<span>Uang Saku</span></div>
            <div class="stat-value">${rp(keu.saldo?.uang_saku)}</div>
          </div>
          <div class="stat-box stat-sky">
            <div class="stat-label">${icon('building', 13)}<span>Tabungan</span></div>
            <div class="stat-value">${rp(keu.saldo?.tabungan)}</div>
          </div>
          <div class="stat-box stat-indigo">
            <div class="stat-label">${icon('fileText', 13)}<span>Tagihan Lain</span></div>
            <div class="stat-value">${rp(keu.saldo?.tagihan_lain)}</div>
          </div>
        </div>
        <div class="grid-2">
          <div class="stat-box ${(keu.tagihan_bulan?.sisa || 0) > 0 ? 'stat-amber' : 'stat-emerald'}">
            <div class="stat-label">Sisa Tagihan (${esc(keu.periode || '-')})</div>
            <div class="stat-value">
              ${rp(keu.tagihan_bulan?.sisa || 0)}
            </div>
            <div class="stat-sub">Terbayar ${keu.tagihan_bulan?.persen ?? 100}% dari ${rp(keu.tagihan_bulan?.total || 0)}</div>
          </div>
          <div class="stat-box ${(keu.tunggakan?.total || 0) > 0 ? 'stat-rose' : 'stat-emerald'}">
            <div class="stat-label">Tunggakan Periode Lalu</div>
            <div class="stat-value">
              ${rp(keu.tunggakan?.total || 0)}
            </div>
            <div class="stat-sub">${keu.tunggakan?.jumlah || 0} tagihan belum lunas</div>
          </div>
        </div>
      `}
    </div>
  `;
}

function renderWaliTahfidz() {
  const ch = activeChild();
  if (!ch) return '';
  const data = state.tahfidzData;
  if (!data) return `<div class="card">${renderEmpty('book', 'Memuat data tahfidz', 'Mengambil riwayat setoran dan kehadiran.')}</div>`;
  if (data._error) return `<div class="card"><div class="alert alert-warn">${icon('alert', 16)}<span>${esc(data._error)}</span></div></div>`;

  const sum = summarizeTahfidz(data);
  const sub = state.tahfidzSub;

  const listByDate = (arr) => [...(arr || [])].sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));

  let content = '';
  if (sub === 'hafalan') {
    const rows = listByDate(data.ziyadahHafalan);
    content = rows.length ? rows.map((r) => `
      <div class="list-item">
        <div class="list-main">
          <div class="list-title">${esc(setoranTitle(r))}</div>
          <div class="list-meta">${fmtDate(r.tanggal)}${r.catatan ? ' &middot; ' + esc(r.catatan) : ''}</div>
        </div>
        <div class="list-right">
          ${r.nilai ? `<span class="badge badge-ok">Nilai ${esc(r.nilai)}</span>` : '<span class="badge badge-info">Setoran</span>'}
        </div>
      </div>`).join('') : renderEmpty('book', 'Belum ada setoran ziyadah', 'Riwayat setoran hafalan baru akan tampil di sini.');
  } else if (sub === 'tahsin') {
    const rows = listByDate(data.tahsin);
    content = rows.length ? rows.map((r) => `
      <div class="list-item">
        <div class="list-main">
          <div class="list-title">Halaman ${esc(r.halAwal)} &ndash; ${esc(r.halAkhir)}</div>
          <div class="list-meta">${fmtDate(r.tanggal)}${r.catatan ? ' &middot; ' + esc(r.catatan) : ''}</div>
        </div>
        <div class="list-right">${r.nilai ? `<span class="badge badge-ok">Nilai ${esc(r.nilai)}</span>` : ''}</div>
      </div>`).join('') : renderEmpty('book', 'Belum ada data tahsin', 'Catatan bacaan tahsin akan tampil di sini.');
  } else if (sub === 'murojaah') {
    const rows = listByDate(data.murojaah);
    content = rows.length ? rows.map((r) => `
      <div class="list-item">
        <div class="list-main">
          <div class="list-title">${esc(setoranTitle(r))}</div>
          <div class="list-meta">${fmtDate(r.tanggal)}${r.catatan ? ' &middot; ' + esc(r.catatan) : ''}</div>
        </div>
        <div class="list-right">${r.nilai ? `<span class="badge badge-ok">Nilai ${esc(r.nilai)}</span>` : '<span class="badge badge-info">Murojaah</span>'}</div>
      </div>`).join('') : renderEmpty('refresh', 'Belum ada data murojaah', 'Riwayat pengulangan hafalan akan tampil di sini.');
  } else if (sub === 'mutqin') {
    const rows = listByDate(data.mutqin);
    content = rows.length ? rows.map((r) => `
      <div class="list-item">
        <div class="list-main">
          <div class="list-title">${esc(setoranTitle(r))}</div>
          <div class="list-meta">${fmtDate(r.tanggal)}${r.catatan ? ' &middot; ' + esc(r.catatan) : ''}</div>
        </div>
        <div class="list-right">${r.nilai ? `<span class="badge badge-ok">Nilai ${esc(r.nilai)}</span>` : '<span class="badge badge-ok">Mutqin</span>'}</div>
      </div>`).join('') : renderEmpty('check', 'Belum ada ujian mutqin', 'Hasil ujian penguatan hafalan akan tampil di sini.');
  } else if (sub === 'kehadiran') {
    const rows = listByDate(data.kehadiran);
    content = rows.length ? rows.map((r) => {
      const st = String(r.status || '-');
      const cls = st.toLowerCase() === 'hadir' ? 'badge-ok' : (st.toLowerCase() === 'alfa' ? 'badge-bad' : 'badge-warn');
      return `
        <div class="list-item">
          <div class="list-main">
            <div class="list-title">${fmtDate(r.tanggal)} &middot; Sesi ${esc(r.sesi || '-')}</div>
          </div>
          <div class="list-right"><span class="badge ${cls}">${esc(st)}</span></div>
        </div>`;
    }).join('') : renderEmpty('calendar', 'Belum ada data kehadiran', 'Rekap kehadiran halaqah akan tampil di sini.');
  } else if (sub === 'catatan') {
    const rows = listByDate(data.catatan);
    content = rows.length ? rows.map((r) => `
      <div class="list-item">
        <div class="list-main">
          <div class="list-title">${esc(r.isi || '-')}</div>
          <div class="list-meta">${fmtDate(r.tanggal)}</div>
        </div>
      </div>`).join('') : renderEmpty('fileText', 'Belum ada catatan ustadz', 'Catatan perkembangan dari pembimbing akan tampil di sini.');
  }

  return `
    <div class="card card-tahfidz">
      <div class="grid-3">
        <div class="stat-box stat-emerald">
          <div class="stat-label">Hafalan Penuh</div>
          <div class="stat-value">${sum.pages} hal</div>
          <div class="stat-sub">${esc(sum.juzText)} (${sum.pctMushaf}%)</div>
          <div class="progress-track"><div class="progress-fill" style="width:${sum.pctMushaf}%"></div></div>
        </div>
        <div class="stat-box stat-sky">
          <div class="stat-label">Halaqah</div>
          <div class="stat-value" style="font-size:14px">${esc(data.santri?.halaqah || '-')}</div>
          <div class="stat-sub">${esc((data.ustadz || []).map((u) => u.nama).join(', ') || '-')}</div>
        </div>
        <div class="stat-box stat-sage">
          <div class="stat-label">Kehadiran</div>
          <div class="stat-value">${sum.pctHadir}%</div>
          <div class="stat-sub">${sum.hadirCount}/${sum.hadirTotal} sesi</div>
        </div>
      </div>
    </div>

    <div class="subtabs">
      ${[
        ['hafalan', `Ziyadah (${sum.totalZiyadah})`],
        ['tahsin', `Tahsin (${sum.totalTahsin})`],
        ['murojaah', `Murojaah (${sum.totalMurojaah})`],
        ['mutqin', `Mutqin (${sum.totalMutqin})`],
        ['kehadiran', `Kehadiran (${sum.hadirTotal})`],
        ['catatan', `Catatan (${(data.catatan || []).length})`],
      ].map(([k, lbl]) => `
        <button class="subtab ${sub === k ? 'active' : ''}" onclick="setTahfidzSub('${k}')">${lbl}</button>
      `).join('')}
    </div>

    <div class="card">${content}</div>
  `;
}

function renderWaliKeuangan() {
  const ch = activeChild();
  if (!ch) return '';
  const sub = state.keuSub;
  const cacheKey = sub === 'mutasi' ? `mutasi:${state.keuAkun}` : (sub === 'riwayat' ? 'tagihan' : sub);
  const data = state.keuData[cacheKey];
  const errMsg = state.keuData[`err:${sub}`];

  const yearSelect = state.keuYears.length ? `
    <select class="input" style="width:auto;min-height:36px;padding:6px 10px;font-size:13px" aria-label="Pilih tahun keuangan" onchange="changeKeuYear(this.value)">
      ${state.keuYears.map((y) => `<option value="${y}" ${String(y) === String(state.keuTahun) ? 'selected' : ''}>Tahun ${y}</option>`).join('')}
    </select>` : '';

  let bodyHtml = '';
  if (errMsg) {
    bodyHtml = `<div class="card"><div class="alert alert-warn">${icon('alert', 16)}<span>${esc(errMsg)}</span></div></div>`;
  } else if (!data) {
    bodyHtml = `<div class="card">${renderEmpty('wallet', 'Memuat data keuangan', 'Mengambil rincian tagihan dan saldo santri.')}</div>`;
  } else if (sub === 'tagihan') {
    const rows = data.list || [];
    bodyHtml = `
      <div class="card card-keuangan">
        <div class="grid-3">
          <div class="stat-box stat-sky"><div class="stat-label">Total Tagihan</div><div class="stat-value">${rp(data.ringkas?.total)}</div></div>
          <div class="stat-box stat-emerald"><div class="stat-label">Sudah Dibayar</div><div class="stat-value">${rp(data.ringkas?.dibayar)}</div></div>
          <div class="stat-box ${(data.ringkas?.sisa || 0) > 0 ? 'stat-amber' : 'stat-emerald'}"><div class="stat-label">Sisa Tagihan</div><div class="stat-value">${rp(data.ringkas?.sisa)}</div></div>
        </div>
      </div>
      <div class="card">
        ${rows.length ? rows.map((r) => {
          const badgeCls = r.status === 'lunas' ? 'badge-ok' : (r.status === 'sebagian' ? 'badge-warn' : 'badge-bad');
          return `
            <div class="list-item">
              <div class="list-main">
                <div class="list-title">${esc(r.label)}</div>
                <div class="list-meta">Periode: ${esc(r.periode)} &middot; Nominal: ${rp(r.nominal)} &middot; Dibayar: ${rp(r.dibayar)}</div>
              </div>
              <div class="list-right">
                <div style="font-weight:700;font-size:14px">${rp(r.tampil_sisa ?? r.sisa)}</div>
                <span class="badge ${badgeCls}">${esc(r.status)}</span>
              </div>
            </div>`;
        }).join('') : renderEmpty('fileText', 'Belum ada tagihan', 'Tagihan aktif pada tahun ini akan tampil di sini.')}
      </div>`;
  } else if (sub === 'mutasi') {
    const rows = data.list || [];
    bodyHtml = `
      <div class="subtabs">
        ${[['uang-saku', 'coins', 'Uang Saku'], ['tabungan', 'building', 'Tabungan'], ['tagihan-lain', 'fileText', 'Tagihan Lain']].map(([k, ic, lbl]) => `
          <button class="subtab ${state.keuAkun === k ? 'active' : ''}" onclick="setKeuAkun('${k}')">${icon(ic, 14)}<span>${lbl}</span></button>
        `).join('')}
      </div>
      <div class="card card-keuangan">
        <div class="grid-3">
          <div class="stat-box stat-sky"><div class="stat-label">Saldo Awal</div><div class="stat-value">${rp(data.saldo_awal)}</div></div>
          <div class="stat-box stat-indigo"><div class="stat-label">Masuk / Keluar</div><div class="stat-value" style="font-size:14px">+${rp(data.total_masuk)}<br/>-${rp(data.total_keluar)}</div></div>
          <div class="stat-box stat-emerald"><div class="stat-label">Saldo Akhir</div><div class="stat-value">${rp(data.saldo_akhir)}</div></div>
        </div>
      </div>
      <div class="card">
        ${rows.length ? [...rows].reverse().map((r) => `
          <div class="list-item">
            <div class="list-main">
              <div class="list-title">${esc(r.keterangan || r.label_tagihan || r.akun || '-')}</div>
              <div class="list-meta">${fmtDate(r.tanggal)}${r.no_bkm || r.no_bkk ? ' &middot; ' + esc(r.no_bkm || r.no_bkk) : ''}</div>
            </div>
            <div class="list-right">
              <div style="font-weight:700;color:${r.arah === 'masuk' ? 'var(--success)' : 'var(--danger)'}">
                ${r.arah === 'masuk' ? '+' : '-'}${rp(r.nominal)}
              </div>
              <div class="muted" style="font-size:11px">Saldo: ${rp(r.saldo)}</div>
            </div>
          </div>`).join('') : renderEmpty('wallet', 'Belum ada mutasi', 'Transaksi keluar atau masuk pada akun ini akan tampil di sini.')}
      </div>`;
  } else if (sub === 'riwayat') {
    const payments = [];
    for (const t of (data.list || [])) {
      for (const p of (t.riwayat || [])) {
        payments.push({ ...p, tagihan_label: t.label, periode: t.periode });
      }
    }
    payments.sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
    bodyHtml = `
      <div class="card">
        ${payments.length ? payments.map((p) => `
          <div class="list-item">
            <div class="list-main">
              <div class="list-title">${esc(p.tagihan_label)}</div>
              <div class="list-meta">${fmtDate(p.tanggal)} &middot; ${esc(p.metode || p.jenis || 'Tunai')}${p.no_bkm ? ' &middot; ' + esc(p.no_bkm) : ''}</div>
            </div>
            <div class="list-right">
              <div style="font-weight:700;color:var(--success)">${rp(p.nominal)}</div>
            </div>
          </div>`).join('') : renderEmpty('check', 'Belum ada riwayat pembayaran', 'Pembayaran yang telah diverifikasi bendahara akan tampil di sini.')}
      </div>`;
  } else if (sub === 'kepulangan') {
    const rows = data.rows || [];
    bodyHtml = `
      <div class="card">
        <div class="row-between" style="margin-bottom:10px">
          <div>
            <div class="card-title">${icon('ticket', 17)}<span>Status Kartu Kepulangan</span></div>
            <div class="muted" style="font-size:12px;margin-top:2px">Batas kepulangan: ${esc(data.tanggal_kepulangan || 'Belum diatur')}</div>
          </div>
          <span class="badge ${data.boleh_unduh ? 'badge-ok' : (data.terkunci ? 'badge-bad' : 'badge-warn')}">
            ${data.lunas ? 'LUNAS' : (data.boleh_unduh ? 'SIAP' : (data.terkunci ? 'TERKUNCI' : 'BELUM LENGKAP'))}
          </span>
        </div>
        <div class="alert ${data.boleh_unduh ? 'alert-ok' : 'alert-warn'}" style="margin-bottom:12px">
          ${icon(data.boleh_unduh ? 'check' : 'alert', 16)}<span>${esc(data.alasan)}</span>
        </div>
        ${rows.filter((r) => r.sisa > 0).map((r) => `
          <div class="list-item">
            <div class="list-main">
              <div class="list-title">${esc(r.label)}</div>
              <div class="list-meta">Sisa: <strong class="num">${rp(r.sisa)}</strong>
                ${r.rencana ? ` &middot; Rencana bayar: <strong>${esc(r.rencana)}</strong>` : ''}
                ${(r.angsur && r.angsur.length) ? ` &middot; Angsuran: ${r.angsur.length}x` : ''}
              </div>
            </div>
            <div class="list-right">
              ${r.id && !data.terkunci ? `<button class="btn btn-sm btn-outline" onclick="openRencanaModal('${esc(r.id)}')">${icon('calendar', 14)}<span>Rencana</span></button>` : ''}
            </div>
          </div>`).join('') || renderEmpty('check', 'Semua tagihan lunas', 'Tidak ada sisa kewajiban untuk periode kepulangan ini.')}
      </div>`;
  }

  return `
    <div class="row-between" style="margin-bottom:10px">
      <div class="subtabs" style="margin-bottom:0;flex:1">
        ${[['tagihan', 'Tagihan'], ['mutasi', 'Mutasi Kas'], ['riwayat', 'Riwayat Bayar'], ['kepulangan', 'Kepulangan']].map(([k, lbl]) => `
          <button class="subtab ${sub === k ? 'active' : ''}" onclick="setKeuSub('${k}')">${lbl}</button>
        `).join('')}
      </div>
      ${yearSelect}
    </div>
    ${bodyHtml}
  `;
}

function renderWaliAkun() {
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const installSection = state.deferredPrompt
    ? `<button class="btn" style="width:100%;margin-bottom:14px" onclick="installPwa()">${icon('download', 16)}<span>Instal Aplikasi di HP</span></button>`
    : (isIos ? `<div class="alert alert-warn">${icon('download', 16)}<span>Untuk iPhone/iPad: ketuk tombol Bagikan (Share) di Safari lalu pilih <strong>Tambahkan ke Layar Utama</strong>.</span></div>` : '');

  return `
    <div class="card card-akun">
      <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-sky">${icon('user', 16)}</span><span>Informasi Akun Wali</span></h2></div>
      <div class="list-item"><div class="list-main"><div class="muted" style="font-size:12px">Nama</div><div class="list-title">${esc(state.user.nama)}</div></div></div>
      <div class="list-item"><div class="list-main"><div class="muted" style="font-size:12px">Username / No. WA</div><div class="list-title num">${esc(state.user.username)}</div></div></div>
      <div class="list-item"><div class="list-main"><div class="muted" style="font-size:12px">Santri Terhubung</div><div class="list-title">${state.children.map((c) => esc(c.nama_santri)).join(', ') || '-'}</div></div></div>
    </div>

    ${installSection}

    <div class="card card-tahfidz">
      <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-emerald">${icon('lock', 16)}</span><span>Ganti Kata Sandi</span></h2></div>
      <form id="pwd-form">
        ${passwordField('pwd-old', 'Kata Sandi Lama', 'required')}
        ${passwordField('pwd-new', 'Kata Sandi Baru (min. 6 karakter)', 'minlength="6" required')}
        <button class="btn" type="submit">Simpan Kata Sandi</button>
      </form>
    </div>
  `;
}

function renderAdmin() {
  const subTabs = `
    <div class="subtabs">
      <button class="subtab ${state.tab === 'sync' ? 'active' : ''}" onclick="switchAdminTab('sync')">${icon('sync', 15)}<span>Sinkronisasi Santri</span></button>
      <button class="subtab ${state.tab === 'wali' ? 'active' : ''}" onclick="switchAdminTab('wali')">${icon('users', 15)}<span>Akun Wali (${state.adminWaliList.length})</span></button>
      <button class="subtab ${state.tab === 'settings' ? 'active' : ''}" onclick="switchAdminTab('settings')">${icon('settings', 15)}<span>Pengaturan</span></button>
    </div>
  `;

  const warnBanner = state.isDefaultAdminPass
    ? `<div class="alert alert-warn">${icon('alert', 16)}<span>Keamanan: Anda masih memakai kata sandi bawaan admin. Segera ubah di tab <strong>Pengaturan</strong>.</span></div>`
    : '';

  if (state.tab === 'preview' && state.previewChild) {
    return `
      <div class="alert alert-ok">${icon('eye', 16)}<span>Mode Pratinjau Portal Wali untuk: <strong>${esc(state.previewChild.nama_santri)}</strong></span></div>
      ${renderWaliBeranda()}
      ${renderWaliTahfidz()}
      ${renderWaliKeuangan()}
    `;
  }

  let body = '';
  if (state.tab === 'sync') {
    const s = state.adminSync;
    if (!s) {
      body = `<div class="card">${renderEmpty('sync', 'Memuat data santri', 'Menghubungkan ke server Tahfidzku dan Keuangan.')}</div>`;
    } else {
      const tSt = s.tahfidz_status;
      const kSt = s.keuangan_status;
      const rows = s.matches || [];
      body = `
        <div class="card card-tahfidz">
          <div class="grid-2" style="margin-bottom:14px">
            <div class="stat-box ${tSt.ok ? 'stat-emerald' : 'stat-rose'}">
              <div class="stat-label">Koneksi Server Tahfidzku</div>
              <div class="stat-value" style="font-size:14px;display:flex;align-items:center;gap:6px">
                ${icon(tSt.ok ? 'check' : 'alert', 16)}
                <span>${tSt.ok ? `Terhubung (${tSt.count} santri)` : esc(tSt.error)}</span>
              </div>
            </div>
            <div class="stat-box ${kSt.ok ? 'stat-emerald' : 'stat-rose'}">
              <div class="stat-label">Koneksi Server Keuangan</div>
              <div class="stat-value" style="font-size:14px;display:flex;align-items:center;gap:6px">
                ${icon(kSt.ok ? 'check' : 'alert', 16)}
                <span>${kSt.ok ? `Terhubung (${kSt.count} santri)` : esc(kSt.error)}</span>
              </div>
            </div>
          </div>
          <div class="row-between" style="margin-bottom:12px">
            <div class="muted" style="font-size:13px">Pencocokan otomatis berbasis <strong>NIS</strong> (dan cadangan nama). Centang baris untuk membuat atau memperbarui akun wali.</div>
            <div style="display:flex;gap:8px">
              <button class="btn btn-sm btn-outline" onclick="loadAdminSync()">${icon('refresh', 14)}<span>Muat Ulang</span></button>
              <button class="btn btn-sm" onclick="runAutoSync()">${icon('sync', 14)}<span>Sinkronkan Terpilih</span></button>
            </div>
          </div>
          <div class="table-wrap table-responsive">
            <table>
              <thead>
                <tr>
                  <th><input type="checkbox" aria-label="Pilih semua santri" checked onchange="toggleAllSync(this.checked)" /></th>
                  <th>NIS</th>
                  <th>Santri (Tahfidzku)</th>
                  <th>Cocok di Keuangan</th>
                  <th>No. WA Wali</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map((r, idx) => `
                  <tr>
                    <td data-label="Pilih"><input type="checkbox" class="sync-cb" data-idx="${idx}" aria-label="Pilih ${esc(r.nama_santri)}" ${r.no_wa_wali ? 'checked' : ''} /></td>
                    <td data-label="NIS" class="num">${esc(r.nis || '-')}</td>
                    <td data-label="Santri"><div><strong>${esc(r.nama_santri)}</strong><div class="muted" style="font-size:11px">${esc(r.kelas)}</div></div></td>
                    <td data-label="Keuangan">${r.keuangan_santri_id ? `<span class="badge badge-ok">${esc(r.match_by.toUpperCase())}</span> ${esc(r.keuangan_nama)}` : '<span class="badge badge-warn">Belum cocok</span>'}</td>
                    <td data-label="No. WA"><input class="input sync-wa" data-idx="${idx}" style="min-height:34px;padding:5px 8px;font-size:12px;min-width:130px" value="${esc(r.no_wa_wali)}" placeholder="628..." /></td>
                    <td data-label="Status">${r.already_linked ? '<span class="badge badge-info">Terhubung</span>' : '<span class="badge badge-warn">Baru</span>'}</td>
                  </tr>`).join('') || '<tr><td colspan="6" class="empty">Tidak ada data santri.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }
  } else if (state.tab === 'wali') {
    body = `
      <div class="card card-akun">
        <div class="row-between" style="margin-bottom:12px">
          <h2 class="card-title"><span class="card-ico card-ico-sky">${icon('users', 16)}</span><span>Daftar Akun Wali</span></h2>
          <button class="btn btn-sm" onclick="openWaliModal()">${icon('plus', 14)}<span>Tambah Akun Wali</span></button>
        </div>
        <div class="table-wrap table-responsive">
          <table>
            <thead>
              <tr>
                <th>Wali & Username (WA)</th>
                <th>Anak Terhubung</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${state.adminWaliList.map((w) => `
                <tr>
                  <td data-label="Wali"><div><strong>${esc(w.nama)}</strong><div class="muted num" style="font-size:12px">${esc(w.username)}</div></div></td>
                  <td data-label="Anak"><div>${(w.children || []).map((c) => `
                    <div style="margin-bottom:4px;display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap">
                      <span class="badge badge-info">${esc(c.nama_santri)}</span>
                      <button class="btn btn-sm btn-outline" style="min-height:26px;padding:2px 7px;font-size:11px" onclick="previewChildById('${esc(c.id)}')">${icon('eye', 12)}<span>Lihat</span></button>
                    </div>`).join('') || '<span class="muted">Belum ada</span>'}</div></td>
                  <td data-label="Status"><span class="badge ${w.aktif ? 'badge-ok' : 'badge-bad'}">${w.aktif ? 'Aktif' : 'Nonaktif'}</span></td>
                  <td data-label="Aksi" style="white-space:nowrap">
                    <div style="display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
                      <button class="btn btn-sm btn-outline" onclick="openWaliModal('${esc(w.id)}')">Edit</button>
                      <button class="btn btn-sm btn-outline" onclick="resetWaliPass('${esc(w.id)}')">Reset Sandi</button>
                      <button class="btn btn-sm btn-danger" onclick="deleteWaliById('${esc(w.id)}')">Hapus</button>
                    </div>
                  </td>
                </tr>`).join('') || '<tr><td colspan="4" class="empty">Belum ada akun wali. Gunakan tab Sinkronisasi Santri atau Tambah Akun.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  } else if (state.tab === 'settings') {
    body = `
      <div class="card card-akun">
        <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-sky">${icon('building', 16)}</span><span>Identitas Portal</span></h2></div>
        <form id="settings-form">
          <div class="field"><label for="set-nama">Nama Pesantren</label><input class="input" id="set-nama" value="${esc(state.settings.nama_pesantren)}" required /></div>
          <div class="field"><label for="set-sub">Subjudul</label><input class="input" id="set-sub" value="${esc(state.settings.subjudul)}" /></div>
          <button class="btn" type="submit">Simpan Pengaturan</button>
        </form>
      </div>
      <div class="card card-keuangan">
        <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-amber">${icon('lock', 16)}</span><span>Ganti Kata Sandi Admin</span></h2></div>
        <form id="pwd-form">
          ${passwordField('pwd-old', 'Kata Sandi Lama', 'required')}
          ${passwordField('pwd-new', 'Kata Sandi Baru (min. 6 karakter)', 'minlength="6" required')}
          <button class="btn" type="submit">Simpan Kata Sandi</button>
        </form>
      </div>`;
  }

  return warnBanner + subTabs + body;
}

function renderBottomNav() {
  if (state.user?.role !== 'wali') return '';
  const items = [
    ['beranda', 'home', 'Beranda'],
    ['tahfidz', 'book', 'Tahfidz'],
    ['keuangan', 'wallet', 'Keuangan'],
    ['akun', 'user', 'Akun'],
  ];
  return `
    <nav class="bottom-nav" aria-label="Navigasi utama">
      ${items.map(([id, icoName, lbl]) => `
        <button class="nav-btn ${state.tab === id ? 'active' : ''}" onclick="switchWaliTab('${id}')">
          ${icon(icoName, 20)}
          <span>${lbl}</span>
        </button>`).join('')}
    </nav>`;
}

function render() {
  const app = document.getElementById('app');
  if (!state.token || !state.user) {
    app.innerHTML = renderLogin();
    bindLoginEvents();
    return;
  }

  const isAdmin = state.user.role === 'admin';
  let main = '';
  if (isAdmin) {
    main = renderAdmin();
  } else {
    main = renderChildBar();
    if (state.tab === 'beranda') main += renderWaliBeranda();
    else if (state.tab === 'tahfidz') main += renderWaliTahfidz();
    else if (state.tab === 'keuangan') main += renderWaliKeuangan();
    else if (state.tab === 'akun') main += renderWaliAkun();
  }

  app.innerHTML = `
    <div class="app-shell">
      ${renderTopbar(isAdmin)}
      <main class="container">${main}</main>
      ${renderBottomNav()}
    </div>`;

  bindAppEvents();
}

/* ---------------- Event Handlers & Actions ---------------- */
function bindLoginEvents() {
  const form = document.getElementById('login-form');
  if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const res = await apiFetch('login', {
        body: {
          username: document.getElementById('f-user').value.trim(),
          password: document.getElementById('f-pass').value,
        },
      });
      state.token = res.token;
      localStorage.setItem(TOKEN_KEY, res.token);
      await boot();
    } catch (err) {
      toast(err.message, 'bad');
      btn.disabled = false;
    }
  };
}

function bindAppEvents() {
  const pwdForm = document.getElementById('pwd-form');
  if (pwdForm) {
    pwdForm.onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiFetch('password', {
          body: {
            old: document.getElementById('pwd-old').value,
            new: document.getElementById('pwd-new').value,
          },
        });
        toast('Kata sandi berhasil diperbarui.', 'ok');
        state.isDefaultAdminPass = false;
        pwdForm.reset();
        render();
      } catch (err) {
        toast(err.message, 'bad');
      }
    };
  }

  const setForm = document.getElementById('settings-form');
  if (setForm) {
    setForm.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('admin_settings', {
          method: 'PUT',
          body: {
            nama_pesantren: document.getElementById('set-nama').value,
            subjudul: document.getElementById('set-sub').value,
          },
        });
        state.settings = res.settings;
        toast('Pengaturan disimpan.', 'ok');
        render();
      } catch (err) {
        toast(err.message, 'bad');
      }
    };
  }
}

window.switchWaliTab = (tab) => {
  if (state.user?.role === 'admin' && state.previewChild) return;
  state.tab = tab;
  render();
  if (tab === 'beranda' && !state.overviewData) loadOverview();
  if (tab === 'tahfidz' && !state.tahfidzData) loadTahfidz();
  if (tab === 'keuangan' && !state.keuData[state.keuSub === 'mutasi' ? `mutasi:${state.keuAkun}` : (state.keuSub === 'riwayat' ? 'tagihan' : state.keuSub)]) {
    loadKeuangan();
  }
};

window.setTahfidzSub = (sub) => { state.tahfidzSub = sub; render(); };
window.setKeuSub = (sub) => { state.keuSub = sub; render(); loadKeuangan(sub); };
window.setKeuAkun = (akun) => { state.keuAkun = akun; render(); loadKeuangan('mutasi'); };
window.changeKeuYear = (yr) => { state.keuTahun = yr; state.keuData = {}; loadKeuangan(); };
window.selectChild = selectChild;

window.refreshCurrent = () => {
  if (state.user?.role === 'admin') {
    if (state.tab === 'sync') loadAdminSync();
    else if (state.tab === 'wali') loadAdminWali();
    else if (state.tab === 'preview') { loadOverview(); loadTahfidz(); loadKeuangan(); }
    return;
  }
  state.overviewData = null;
  state.tahfidzData = null;
  state.keuData = {};
  if (state.tab === 'beranda') loadOverview();
  else if (state.tab === 'tahfidz') loadTahfidz();
  else if (state.tab === 'keuangan') loadKeuangan();
};

window.switchAdminTab = (t) => {
  state.tab = t;
  state.previewChild = null;
  render();
  if (t === 'sync' && !state.adminSync) loadAdminSync();
  if (t === 'wali') loadAdminWali();
};

window.previewChildPortal = async (childObj) => {
  state.previewChild = childObj;
  state.tab = 'preview';
  state.overviewData = null;
  state.tahfidzData = null;
  state.keuData = {};
  render();
  await Promise.all([loadOverview(), loadTahfidz(), loadKeuangan('tagihan')]);
};

window.previewChildById = (childId) => {
  for (const w of state.adminWaliList) {
    const found = (w.children || []).find((c) => c.id === childId);
    if (found) return window.previewChildPortal(found);
  }
};

window.exitPreview = () => {
  state.previewChild = null;
  state.tab = 'wali';
  render();
};

window.toggleAllSync = (checked) => {
  document.querySelectorAll('.sync-cb').forEach((cb) => { cb.checked = checked; });
};

window.runAutoSync = async () => {
  const matches = state.adminSync?.matches || [];
  const items = [];
  document.querySelectorAll('.sync-cb:checked').forEach((cb) => {
    const idx = Number(cb.dataset.idx);
    const waEl = document.querySelector(`.sync-wa[data-idx="${idx}"]`);
    const row = { ...matches[idx], no_wa_wali: waEl ? waEl.value.trim() : matches[idx].no_wa_wali };
    items.push(row);
  });
  if (!items.length) return toast('Pilih minimal satu santri.', 'bad');

  try {
    const res = await apiFetch('admin_auto_sync', { body: { items } });
    toast(`Sinkron selesai: ${res.created_accounts} akun baru, ${res.linked_children} santri terhubung (sandi awal: ${res.default_password}).`, 'ok');
    loadAdminSync();
    loadAdminWali();
  } catch (err) {
    toast(err.message, 'bad');
  }
};

window.resetWaliPass = (id) => {
  const w = state.adminWaliList.find((x) => x.id === id);
  const { modal, close } = openDialog({
    title: 'Reset Sandi Wali',
    small: true,
    bodyHtml: `
      <form id="rp-form">
        <p class="muted" style="font-size:13px;margin:0 0 12px">Atur ulang kata sandi untuk <strong>${esc(w?.nama || id)}</strong>.</p>
        ${passwordField('rp-pass', 'Kata Sandi Baru (kosongkan untuk 12345678)', 'placeholder="Default 12345678"')}
        <div class="row-between" style="margin-top:14px">
          <button type="button" class="btn btn-outline" id="rp-cancel">Batal</button>
          <button type="submit" class="btn">Reset Sandi</button>
        </div>
      </form>`,
  });
  modal.querySelector('#rp-cancel').onclick = close;
  modal.querySelector('#rp-form').onsubmit = async (e) => {
    e.preventDefault();
    const np = modal.querySelector('#rp-pass').value;
    try {
      const res = await apiFetch('admin_wali_reset_password', { body: { id, password: np } });
      close();
      toast(`Sandi direset ke: ${res.password}`, 'ok');
    } catch (err) {
      toast(err.message, 'bad');
    }
  };
};

window.deleteWaliById = async (id) => {
  const w = state.adminWaliList.find((x) => x.id === id);
  const nama = w ? w.nama : id;
  if (!confirm(`Hapus akun wali "${nama}"?`)) return;
  try {
    await apiFetch('admin_wali', { method: 'DELETE', params: { id } });
    toast('Akun wali dihapus.', 'ok');
    loadAdminWali();
  } catch (err) {
    toast(err.message, 'bad');
  }
};

window.openWaliModal = (id = '') => {
  const existing = id ? state.adminWaliList.find((w) => w.id === id) : null;
  const children = existing?.children?.length ? existing.children : [{ nis: '', nama_santri: '', kelas: '', tahfidz_santri_id: '', keuangan_santri_id: '' }];

  const renderChildRows = (rows) => rows.map((c, i) => `
    <div class="card" style="padding:12px;margin-bottom:8px;background:var(--surface-subtle)" data-row="${i}">
      <div class="grid-2">
        <div class="field"><label>Nama Santri</label><input class="input ch-nama" value="${esc(c.nama_santri)}" required /></div>
        <div class="field"><label>NIS</label><input class="input ch-nis" value="${esc(c.nis)}" /></div>
      </div>
      <div class="grid-3">
        <div class="field"><label>Kelas</label><input class="input ch-kelas" value="${esc(c.kelas)}" /></div>
        <div class="field"><label>ID Tahfidzku</label><input class="input ch-tid" value="${esc(c.tahfidz_santri_id)}" /></div>
        <div class="field"><label>ID Keuangan</label><input class="input ch-kid" value="${esc(c.keuangan_santri_id)}" /></div>
      </div>
      <button type="button" class="btn btn-sm btn-danger" onclick="this.closest('[data-row]').remove()">Hapus Anak Ini</button>
    </div>`).join('');

  const { modal, close } = openDialog({
    title: existing ? 'Edit Akun Wali' : 'Tambah Akun Wali',
    bodyHtml: `
      <form id="m-form">
        <div class="grid-2">
          <div class="field"><label for="m-nama">Nama Wali</label><input class="input" id="m-nama" value="${esc(existing?.nama || '')}" required /></div>
          <div class="field"><label for="m-user">Username / No. WA</label><input class="input" id="m-user" value="${esc(existing?.username || '')}" required /></div>
        </div>
        <div class="grid-2">
          ${passwordField('m-pass', `Kata Sandi ${existing ? '(kosongkan jika tetap)' : ''}`, `placeholder="${existing ? 'Tetap' : 'Default 12345678'}"`)}
          <div class="field"><label for="m-aktif">Status</label>
            <select class="input" id="m-aktif">
              <option value="1" ${existing?.aktif !== false ? 'selected' : ''}>Aktif</option>
              <option value="0" ${existing?.aktif === false ? 'selected' : ''}>Nonaktif</option>
            </select>
          </div>
        </div>
        <div class="row-between" style="margin:8px 0">
          <strong>Daftar Anak</strong>
          <button type="button" class="btn btn-sm btn-outline" id="m-add-child">${icon('plus', 14)}<span>Tambah Anak</span></button>
        </div>
        <div id="m-children">${renderChildRows(children)}</div>
        <div class="row-between" style="margin-top:12px">
          <button type="button" class="btn btn-outline" id="m-cancel">Batal</button>
          <button type="submit" class="btn">Simpan Akun</button>
        </div>
      </form>`,
  });

  modal.querySelector('#m-cancel').onclick = close;
  modal.querySelector('#m-add-child').onclick = () => {
    const wrap = modal.querySelector('#m-children');
    const div = document.createElement('div');
    div.innerHTML = renderChildRows([{ nis: '', nama_santri: '', kelas: '', tahfidz_santri_id: '', keuangan_santri_id: '' }]);
    wrap.appendChild(div.firstElementChild);
  };
  modal.querySelector('#m-form').onsubmit = async (e) => {
    e.preventDefault();
    const chList = [];
    modal.querySelectorAll('[data-row]').forEach((el) => {
      const nama_santri = el.querySelector('.ch-nama').value.trim();
      if (!nama_santri) return;
      chList.push({
        nama_santri,
        nis: el.querySelector('.ch-nis').value.trim(),
        kelas: el.querySelector('.ch-kelas').value.trim(),
        tahfidz_santri_id: el.querySelector('.ch-tid').value.trim(),
        keuangan_santri_id: el.querySelector('.ch-kid').value.trim(),
      });
    });
    try {
      await apiFetch('admin_wali', {
        body: {
          id: existing?.id || '',
          nama: modal.querySelector('#m-nama').value.trim(),
          username: modal.querySelector('#m-user').value.trim(),
          no_wa: modal.querySelector('#m-user').value.trim(),
          password: modal.querySelector('#m-pass').value,
          aktif: modal.querySelector('#m-aktif').value === '1',
          children: chList,
        },
      });
      close();
      toast('Akun wali berhasil disimpan.', 'ok');
      loadAdminWali();
    } catch (err) {
      toast(err.message, 'bad');
    }
  };
};

window.openRencanaModal = (tagihanId) => {
  const kep = state.keuData['kepulangan'];
  const row = (kep?.rows || []).find((r) => String(r.id) === String(tagihanId));
  const label = row?.label || tagihanId;
  const currentTanggal = row?.rencana || '';
  const ch = activeChild();
  if (!ch) return;

  const { modal, close } = openDialog({
    title: 'Rencana Pembayaran',
    small: true,
    bodyHtml: `
      <form id="rc-form">
        <p class="muted" style="font-size:13px;margin:0 0 12px">Tagihan: <strong>${esc(label)}</strong></p>
        <div class="field">
          <label for="rc-date">Tanggal Rencana Bayar</label>
          <input class="input" id="rc-date" type="date" value="${esc(currentTanggal)}" required />
        </div>
        <div class="row-between" style="margin-top:14px">
          <button type="button" class="btn btn-outline" id="rc-cancel">Batal</button>
          <button type="submit" class="btn">Simpan Rencana</button>
        </div>
      </form>`,
  });
  modal.querySelector('#rc-cancel').onclick = close;
  modal.querySelector('#rc-form').onsubmit = async (e) => {
    e.preventDefault();
    const tgl = modal.querySelector('#rc-date').value.trim();
    if (!tgl) return;
    try {
      const res = await apiFetch('keuangan_kepulangan', {
        params: { child_id: ch.id, tahun: state.keuTahun },
        body: { act: 'rencana', tagihan_id: tagihanId, tanggal: tgl },
      });
      state.keuData['kepulangan'] = res.kepulangan;
      close();
      toast('Rencana bayar disimpan.', 'ok');
      render();
    } catch (err) {
      toast(err.message, 'bad');
    }
  };
};

window.installPwa = async () => {
  if (!state.deferredPrompt) return;
  state.deferredPrompt.prompt();
  await state.deferredPrompt.userChoice;
  state.deferredPrompt = null;
  render();
};

window.logout = logout;
boot();
