/* ============================================================
   Portal Wali Santri Terpadu - PWA Frontend & Admin Console
   ============================================================ */

const API_BASE = 'api/index.php';
const TOKEN_KEY = 'portalwali_token';

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  user: null,
  settings: { nama_pesantren: 'Pondok Pesantren', subjudul: 'Portal Wali Santri Terpadu', logo: '', logo_v: '', logo_icons: '', mon_cert_min_persen: '75', mon_cert_wali_unduh: '1', mon_cert_penandatangan_nama: '', mon_cert_penandatangan_jabatan: '' },
  features: {}, // peta efektif fitur wali dari server (kunci tidak ada = aktif, kompatibel data lama)
  children: [],
  activeChildId: '',
  isDefaultAdminPass: false,
  tab: 'beranda', // wali: beranda | tahfidz | keuangan | akun ; admin: sync | wali | settings | preview
  settingsView: 'fitur', // seksi Pengaturan admin: fitur | tampilan | sertifikat | keamanan
  tahfidzSub: 'hafalan', // hafalan | tahsin | murojaah | mutqin | kehadiran | catatan
  tahfidzOpen: false, // false: grid Menu Tahfidz saja; true: isi submenu saja (grid hilang)
  keuOpen: false, // false: grid Menu Keuangan saja; true: isi submenu saja (grid hilang)
  keuSub: 'tagihan', // tagihan | mutasi | riwayat | kepulangan
  keuAkun: 'uang-saku',
  keuTahun: String(new Date().getFullYear()),
  overviewData: null,
  tahfidzData: null,
  keuData: {},
  keuYears: [],
  adminSync: null,
  syncFilter: 'semua',
  adminWaliList: [],
  previewChild: null,
  deferredPrompt: null,
  loading: false,
  saldoVisible: false,
  updateReady: false, // true bila ada rilis baru terdeteksi (SW berubah) — tampilkan peringatan Update
  swReg: null,
};

/* ---------------- Katalog fitur frontend wali (toggle admin) ----------------
   Cermin dari waliFeatureCatalog() di api/db.php — server adalah penegak
   utamanya (API menolak fitur mati untuk wali), daftar ini untuk panel
   Pengaturan admin & gerbang tampilan. Kunci tidak ada di settings =
   aktif, jadi payload lama tetap menampilkan semua fitur. */
const WALI_FEATURES = [
  { k: 'tahfidz', label: 'Tab & Menu Tahfidz', group: 'Modul Utama' },
  { k: 'keuangan', label: 'Tab & Menu Keuangan', group: 'Modul Utama' },
  { k: 'monitoring', label: 'Tab & Menu Monitoring Santri', desc: 'Mutabaah harian santri yang diisi wali', group: 'Modul Utama' },
  { k: 'monitoring_grafik', label: 'Grafik Perkembangan Monitoring', desc: 'Grafik harian & per tugas anak sendiri di sisi wali', group: 'Menu Monitoring', parent: 'monitoring' },
  { k: 'beranda_saldo', label: 'Saldo di Beranda', desc: 'Hero total saldo + chip Uang Saku / Tabungan / Tagihan Lain', group: 'Beranda', parent: 'keuangan' },
  { k: 'beranda_tagihan', label: 'Tagihan Bulan Berjalan di Beranda', desc: 'Kartu tagihan bulan ini, tunggakan & progress pembayaran', group: 'Beranda', parent: 'keuangan' },
  { k: 'beranda_ringkasan_tahfidz', label: 'Ringkasan Tahfidz di Beranda', group: 'Beranda', parent: 'tahfidz' },
  { k: 'tahfidz_blok', label: 'Blok Hafalan', group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'tahfidz_ziyadah', label: 'Ziyadah Hafalan', group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'tahfidz_bacaan', label: 'Ziyadah Bacaan', group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'tahfidz_tahsin', label: 'Tahsin', group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'tahfidz_mutqin', label: "Tasmi' 1 Juz (Mutqin)", group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'tahfidz_murojaah', label: 'Murojaah Harian', group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'tahfidz_kehadiran', label: 'Kehadiran', group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'tahfidz_talim', label: 'Jurnal Talim', group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'tahfidz_raport', label: 'Raport', group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'tahfidz_catatan', label: 'Catatan Ustadz', group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'tahfidz_profil', label: 'Profil Santri', desc: 'Data diri santri, halaqah & ustadz pengampu di menu Tahfidz', group: 'Menu Tahfidz', parent: 'tahfidz' },
  { k: 'keu_tagihan', label: 'Biaya Tagihan', group: 'Menu Keuangan', parent: 'keuangan' },
  { k: 'keu_mutasi_uang_saku', label: 'Mutasi Uang Saku', group: 'Menu Keuangan', parent: 'keuangan' },
  { k: 'keu_mutasi_tabungan', label: 'Mutasi Tabungan', group: 'Menu Keuangan', parent: 'keuangan' },
  { k: 'keu_mutasi_tagihan_lain', label: 'Mutasi Tagihan Lain', group: 'Menu Keuangan', parent: 'keuangan' },
  { k: 'keu_riwayat', label: 'Riwayat Pembayaran', group: 'Menu Keuangan', parent: 'keuangan' },
  { k: 'keu_rekening', label: 'No. Rekening', desc: 'Rekening resmi pondok untuk transfer + fitur salin nomor', group: 'Menu Keuangan', parent: 'keuangan' },
  { k: 'keu_kepulangan', label: 'Kartu Kepulangan', desc: 'Termasuk rencana bayar & angsuran kepulangan', group: 'Menu Keuangan', parent: 'keuangan' },
];
const WALI_FEATURE_PARENT = {};
WALI_FEATURES.forEach((f) => { if (f.parent) WALI_FEATURE_PARENT[f.k] = f.parent; });
const WALI_FEATURE_LABEL = {};
WALI_FEATURES.forEach((f) => { WALI_FEATURE_LABEL[f.k] = f.label; });

function featureRawOn(key) {
  const s = state.settings || {};
  if (s['feat_' + key] !== undefined) return String(s['feat_' + key]) === '1';
  if (s.features && typeof s.features === 'object' && s.features[key] !== undefined) return !!s.features[key];
  if (state.features && state.features[key] !== undefined) return !!state.features[key];
  return true;
}

/* Efektif: fitur itu sendiri dan semua induknya aktif. */
function featureOn(key) {
  if (!key) return true;
  const seen = {};
  let cur = key;
  while (cur && !seen[cur]) {
    seen[cur] = true;
    if (!featureRawOn(cur)) return false;
    cur = WALI_FEATURE_PARENT[cur] || null;
  }
  return true;
}

function featureOffToast(key) {
  toast(`Fitur ${WALI_FEATURE_LABEL[key] || 'ini'} sedang tidak aktif.`, 'bad');
}

const TAHFIDZ_PORTAL_FEAT = {
  blok: 'tahfidz_blok', ziyadah: 'tahfidz_ziyadah', bacaan: 'tahfidz_bacaan', tahsin: 'tahfidz_tahsin',
  mutqin: 'tahfidz_mutqin', murojaah: 'tahfidz_murojaah', kehadiran: 'tahfidz_kehadiran',
  talim: 'tahfidz_talim', raport: 'tahfidz_raport', catatan: 'tahfidz_catatan', profil: 'tahfidz_profil',
};

/* Blok Hafalan adalah turunan ziyadah+mutqin: tanpa keduanya tak ada isi. */
function tahfidzSubEnabled(sub) {
  if (!featureOn('tahfidz')) return false;
  if (sub === 'blok') return featureOn('tahfidz_blok') && (featureOn('tahfidz_ziyadah') || featureOn('tahfidz_mutqin'));
  return featureOn(TAHFIDZ_PORTAL_FEAT[sub] || '');
}

function keuanganSubEnabled(sub, akun) {
  if (!featureOn('keuangan')) return false;
  if (sub === 'mutasi') {
    const byAkun = { 'uang-saku': 'keu_mutasi_uang_saku', 'tabungan': 'keu_mutasi_tabungan', 'tagihan-lain': 'keu_mutasi_tagihan_lain' };
    return featureOn(byAkun[akun || state.keuAkun] || 'keu_mutasi_uang_saku');
  }
  if (sub === 'riwayat') return featureOn('keu_riwayat');
  if (sub === 'rekening') return featureOn('keu_rekening');
  if (sub === 'kepulangan') return featureOn('keu_kepulangan');
  if (sub === 'tagihan') return featureOn('keu_tagihan');
  return true; // ringkas/tahun: cukup modul Keuangan
}

function syncFeaturesFrom(res) {
  if (!res) return;
  if (res.settings) state.settings = { ...state.settings, ...res.settings };
  if (res.features) state.features = res.features;
}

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
  calendarCheck: '<path d="M8 2v4"/><path d="M16 2v4"/><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  chevronRight: '<polyline points="9 18 15 12 9 6"/>',
  bookOpen: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  layoutGrid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  messageSquare: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  graduationCap: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M14 8H8"/><path d="M16 12H8"/><path d="M13 16H8"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  landmark: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  shieldCheck: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  trending: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  creditCard: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/><line x1="6" y1="15" x2="10" y2="15"/>',
};

function icon(name, size = 17) {
  const paths = ICON_PATHS[name] || ICON_PATHS.fileText;
  return `<svg class="ico-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

/* ---------------- Flat Colored Icons (menu tiles & nav) ----------------
   Ikon berwarna flat (warna solid, tanpa gradasi) yang digambar sesuai
   judul menunya — dipakai khusus tile menu & navigasi bawah, sedangkan
   ikon UI lain (tombol, alert, dst.) tetap monokrom via icon(). */
const FLAT_ICONS = {
  home: '<path fill="#dc2626" d="M12 2.8 2.8 10.5h2.4V21h13.6V10.5h2.4Z"/><path fill="#fff7ed" d="M10.4 21v-5.2a1.6 1.6 0 0 1 1.6-1.6 1.6 1.6 0 0 1 1.6 1.6V21Z"/>',
  book: '<rect fill="#047857" x="5" y="2.8" width="14" height="18.4" rx="2.4"/><rect fill="#ecfdf5" x="8" y="5" width="8.6" height="14" rx="1.2"/><rect fill="#059669" x="10" y="7.4" width="5" height="1.7" rx=".85"/><rect fill="#059669" x="10" y="10.6" width="5" height="1.7" rx=".85"/><path fill="#f59e0b" d="M15.4 2.8H19v6.4l-1.8-1.4-1.8 1.4Z"/>',
  wallet: '<rect fill="#b45309" x="2.8" y="5.6" width="18.4" height="13.6" rx="3"/><rect fill="#92400e" x="2.8" y="5.6" width="18.4" height="4.6" rx="2.3"/><rect fill="#fde68a" x="14.6" y="11.6" width="5" height="3.6" rx="1.4"/><circle fill="#92400e" cx="16.4" cy="13.4" r=".95"/>',
  user: '<circle fill="#0284c7" cx="12" cy="8" r="4.1"/><path fill="#0284c7" d="M3.6 20.4c1.4-3.7 4.6-5.6 8.4-5.6s7 1.9 8.4 5.6a1.6 1.6 0 0 1-1.5 2H5.1a1.6 1.6 0 0 1-1.5-2Z"/>',
  layers: '<path fill="#047857" d="M12 2.8 21.4 8 12 13.2 2.6 8Z"/><path fill="#10b981" d="M2.6 12.4 12 17.6l9.4-5.2v2.9L12 20.5l-9.4-5.2Z"/><path fill="#6ee7b7" d="M2.6 16.9 12 22.1l9.4-5.2v2.2L12 24l-9.4-4.9Z" transform="translate(0 -1.4)"/>',
  bookmark: '<path fill="#059669" d="M12 5.2C10 3.6 7 3 4 3v15.4c3 0 6 .6 8 2.2 2-1.6 5-2.2 8-2.2V3c-3 0-6 .6-8 2.2Z"/><path fill="#ecfdf5" d="M12 7.2c-1.7-1.2-4-1.8-6.2-1.8v10.8c2.2 0 4.5.6 6.2 1.8 1.7-1.2 4-1.8 6.2-1.8V5.4c-2.2 0-4.5.6-6.2 1.8Z"/><path fill="#f59e0b" d="M16.6 2.6h3.6v7.6l-1.8-1.5-1.8 1.5Z"/>',
  bookOpen: '<path fill="#0284c7" d="M12 5.2C10 3.6 7 3 4 3v15.4c3 0 6 .6 8 2.2 2-1.6 5-2.2 8-2.2V3c-3 0-6 .6-8 2.2Z"/><path fill="#f0f9ff" d="M12 7.2c-1.7-1.2-4-1.8-6.2-1.8v10.8c2.2 0 4.5.6 6.2 1.8 1.7-1.2 4-1.8 6.2-1.8V5.4c-2.2 0-4.5.6-6.2 1.8Z"/><rect fill="#38bdf8" x="7" y="8" width="3.6" height="1.4" rx=".7"/><rect fill="#38bdf8" x="7" y="10.6" width="3.6" height="1.4" rx=".7"/><rect fill="#38bdf8" x="13.4" y="8" width="3.6" height="1.4" rx=".7"/><rect fill="#38bdf8" x="13.4" y="10.6" width="3.6" height="1.4" rx=".7"/>',
  target: '<circle fill="#f43f5e" cx="12" cy="12" r="9.6"/><circle fill="#ffffff" cx="12" cy="12" r="6.9"/><circle fill="#f43f5e" cx="12" cy="12" r="4.4"/><circle fill="#ffffff" cx="12" cy="12" r="2.1"/><circle fill="#881337" cx="12" cy="12" r="1"/>',
  star: '<path fill="#e11d48" d="M8.8 12.6 5.4 21.4 9 19.6l3 2.2-1.2-8.4Z"/><path fill="#fb7185" d="M15.2 12.6l3.4 8.8-3.6-1.8-3 2.2 1.2-8.4Z"/><circle fill="#f59e0b" cx="12" cy="9" r="6.4"/><circle fill="#fbbf24" cx="12" cy="9" r="4.6"/><polygon fill="#fff7ed" points="12,6.7 12.8,8.4 14.6,8.6 13.3,9.9 13.7,11.7 12,10.8 10.3,11.7 10.7,9.9 9.4,8.6 11.2,8.4"/>',
  repeat: '<path d="M19.6 12a7.6 7.6 0 1 1-2.2-5.4" fill="none" stroke="#7c3aed" stroke-width="3" stroke-linecap="round"/><path d="M19.8 2.8v4.4h-4.4" fill="none" stroke="#7c3aed" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.4 12a7.6 7.6 0 0 1 2.2 5.4" fill="none" stroke="#a78bfa" stroke-width="3" stroke-linecap="round"/><path d="M4.2 21.2v-4.4h4.4" fill="none" stroke="#a78bfa" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  calendarCheck: '<rect fill="#38bdf8" x="3" y="5" width="18" height="16" rx="3"/><path fill="#0369a1" d="M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v1.6H3Z"/><rect fill="#075985" x="7" y="2.4" width="2.2" height="5" rx="1.1"/><rect fill="#075985" x="14.8" y="2.4" width="2.2" height="5" rx="1.1"/><circle fill="#16a34a" cx="17" cy="17.2" r="4.3"/><path d="m14.9 17.3 1.6 1.6 3-3.1" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  graduationCap: '<polygon fill="#4338ca" points="12,3.8 22.2,9 12,14.2 1.8,9"/><path fill="#6366f1" d="M6 11.2v4.9c0 1.6 2.7 3 6 3s6-1.4 6-3v-4.9L12 14.2Z"/><rect fill="#f59e0b" x="19" y="9.6" width="2" height="5.6" rx="1"/><circle fill="#f59e0b" cx="20" cy="16.4" r="1.7"/>',
  award: '<rect fill="#fef3c7" x="4.6" y="2.8" width="14.8" height="18.4" rx="2" stroke="#d97706" stroke-width="1.6"/><rect fill="#d97706" x="4.6" y="2.8" width="14.8" height="3.6" rx="1.8"/><rect fill="#b45309" x="7.4" y="9.2" width="9.2" height="1.7" rx=".85"/><rect fill="#b45309" x="7.4" y="12.4" width="6.4" height="1.7" rx=".85"/><path fill="#e11d48" d="M16.9 16.6l-1 4.6 2.2-1.6 2.2 1.6-1-4.6Z"/><circle fill="#f43f5e" cx="16.9" cy="15.4" r="2.4"/><circle fill="#fff1f2" cx="16.9" cy="15.4" r="1"/>',
  messageSquare: '<path fill="#f43f5e" d="M7 16.4 5.8 21l5.6-3.6Z"/><path fill="#f43f5e" d="M4 4h16a2.4 2.4 0 0 1 2.4 2.4v8.2A2.4 2.4 0 0 1 20 17H8.4L4 20.6V6.4A2.4 2.4 0 0 1 6.4 4Z"/><rect fill="#ffffff" x="6.8" y="7.4" width="10.4" height="1.9" rx=".95"/><rect fill="#ffffff" x="6.8" y="11" width="6.8" height="1.9" rx=".95"/>',
  receipt: '<path fill="#f59e0b" d="M6 2.8h12v15.6l-2-1.6-2 1.6-2-1.6-2 1.6-2-1.6-2 1.6Z"/><rect fill="#fff7ed" x="8.6" y="6" width="6.8" height="1.8" rx=".9"/><rect fill="#fff7ed" x="8.6" y="9.4" width="6.8" height="1.8" rx=".9"/><rect fill="#fff7ed" x="8.6" y="12.8" width="4.2" height="1.8" rx=".9"/>',
  coins: '<circle fill="#d97706" cx="9" cy="9" r="5.8"/><circle fill="#f59e0b" cx="14" cy="14.4" r="6.4"/><circle fill="none" stroke="#b45309" stroke-width="1.5" stroke-dasharray="2.2 2" cx="14" cy="14.4" r="3.8"/>',
  landmark: '<polygon fill="#1d4ed8" points="12,2.6 22,8.4 2,8.4"/><circle fill="#f59e0b" cx="12" cy="6.7" r="1.35"/><rect fill="#1e3a8a" x="2.6" y="9.6" width="18.8" height="2" rx="1"/><rect fill="#3b82f6" x="4.7" y="12.8" width="2.2" height="6.4"/><rect fill="#3b82f6" x="9.5" y="12.8" width="2.2" height="6.4"/><rect fill="#3b82f6" x="14.3" y="12.8" width="2.2" height="6.4"/><rect fill="#3b82f6" x="19.1" y="12.8" width="2.2" height="6.4"/><rect fill="#1e40af" x="2.2" y="20.3" width="19.6" height="2.2" rx="1.1"/>',
  fileText: '<path fill="#6366f1" d="M6.4 2.4h7.2l4.8 4.8v14.4a1.8 1.8 0 0 1-1.8 1.8H6.4Z"/><path fill="#c7d2fe" d="M13.6 2.4v4.8h4.8Z"/><rect fill="#ffffff" x="8.8" y="10.4" width="6.4" height="1.8" rx=".9"/><rect fill="#ffffff" x="8.8" y="13.8" width="6.4" height="1.8" rx=".9"/><rect fill="#ffffff" x="8.8" y="17.2" width="4" height="1.8" rx=".9"/>',
  history: '<path d="M4.6 9.8a8.4 8.4 0 0 1 13.6-3.4" fill="none" stroke="#65a30d" stroke-width="2.6" stroke-linecap="round"/><polygon fill="#65a30d" points="18.6,3.2 18.8,7.4 14.8,6.4"/><circle fill="#65a30d" cx="12" cy="13.4" r="8"/><circle fill="#ecfcc5" cx="12" cy="13.4" r="5.6"/><path d="M12 13.4V10M12 13.4l2.6 1.7" stroke="#3f6212" stroke-width="2" stroke-linecap="round" fill="none"/>',
  ticket: '<rect fill="#f43f5e" x="2" y="6.6" width="20" height="10.8" rx="3"/><path d="M15.4 7.4v9.2" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="2.4 2.2" stroke-linecap="round"/><circle fill="#ffffff" cx="7.6" cy="12" r="2.5"/><rect fill="#ffffff" x="11" y="10" width="2.6" height="1.6" rx=".8"/><rect fill="#ffffff" x="11" y="12.8" width="2.6" height="1.6" rx=".8"/>',
  creditCard: '<rect fill="#1d4ed8" x="2.2" y="5" width="19.6" height="14" rx="2.6"/><rect fill="#3b82f6" x="2.2" y="8.2" width="19.6" height="3"/><rect fill="#93c5fd" x="2.2" y="16.4" width="19.6" height="2.6"/><rect fill="#dbeafe" x="4.8" y="13" width="6.6" height="2.2" rx="1.1"/><circle fill="#f59e0b" cx="17.4" cy="14.1" r="2.2"/><circle fill="#fbbf24" cx="19.8" cy="14.1" r="2.2"/>',
};

function flatIcon(name, size = 22) {
  const art = FLAT_ICONS[name];
  if (!art) return icon(name, size);
  return `<svg class="ico-svg flat-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${art}</svg>`;
}

/* ---------------- Logo kustom (diunggah admin) ----------------
   Satu logo unggahan memberi: logo halaman login, logo topbar aplikasi,
   favicon, dan ikon aplikasi/PWA terinstal (icon-192/512/maskable hasil
   generate server). Ikon aplikasi itulah yang kelak dipakai Android
   sebagai ikon notifikasi push bila notifikasi diaktifkan — jadi tidak
   perlu file terpisah untuk "besok kalau ada notif". */
function logoUrl() {
  const logo = String(state.settings.logo || '').trim();
  // Tanpa logo kustom: pakai ikon aplikasi (motif bank) — file logo.png lama
  // ternyata screenshot dashboard dan tidak terbaca sebagai logo di 56px.
  if (!logo) return 'assets/img/icon-192.png';
  const v = String(state.settings.logo_v || '').trim();
  return v ? `${logo}?v=${encodeURIComponent(v)}` : logo;
}

function appIconUrl(size = 192) {
  const logo = String(state.settings.logo || '').trim();
  if (!logo) return `assets/img/icon-${size}.png`;
  if (String(state.settings.logo_icons || '') === '1') {
    const v = String(state.settings.logo_v || '').trim();
    return `assets/img/icon-${size}.png${v ? `?v=${encodeURIComponent(v)}` : ''}`;
  }
  return logoUrl(); // server tanpa GD: file logo asli dipakai langsung
}

function applyAppIcons() {
  try {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
    const fav = document.querySelector('link[rel="icon"]');
    if (fav) fav.setAttribute('href', appIconUrl(192));
    const apple = document.querySelector('link[rel="apple-touch-icon"]');
    if (apple) apple.setAttribute('href', appIconUrl(192));
  } catch (e) {}
}

/* ---------------- PWA Service Worker & Install ----------------
   Deteksi pembaruan: setiap kali ada perubahan aplikasi (file sw.js
   berubah karena versi cache dinaikkan), service worker baru terpasang
   dan peringatan "Update" ditampilkan — tidak ada reload paksa, wali
   yang menekan tombol Update. */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    state.swReg = reg;
    const swLamaAda = !!reg.active; // SW lama = ini pembaruan, bukan instalasi pertama
    const tandaiUpdate = () => {
      if (state.updateReady || !swLamaAda) return;
      state.updateReady = true;
      render();
      toast('Pembaruan aplikasi tersedia — ketuk tombol Update.', 'ok');
    };
    const cekUpdate = () => reg.update().catch(() => {});
    cekUpdate();
    setInterval(cekUpdate, 30 * 60 * 1000); // periksa tiap 30 menit
    document.addEventListener('visibilitychange', () => { if (!document.hidden) cekUpdate(); });
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      if (!sw) return;
      sw.addEventListener('statechange', () => {
        if (sw.state === 'installed' || sw.state === 'activated') tandaiUpdate();
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', tandaiUpdate);
  }).catch(() => {});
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

function sisaTampil(r) {
  const t = Number((r && r.tampil_sisa) || 0);
  return t > 0 ? t : Number((r && r.sisa) || 0);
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
  if (opts.body !== undefined && !(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_BASE}?${params.toString()}`, {
    method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: opts.body !== undefined ? (opts.body instanceof FormData ? opts.body : JSON.stringify(opts.body)) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  // Logout HANYA bila sesi Portal sendiri yang berakhir (backend menandainya
  // code=session_expired). Kegagalan server lain — mis. server Keuangan
  // menolak kunci server-to-server — tampil sebagai pesan error di menu
  // terkait, tidak boleh mengeluarkan wali dari aplikasi.
  if (res.status === 401 && action !== 'login' && data.code === 'session_expired') {
    logout(true);
    throw new Error(data.error || 'Sesi berakhir');
  }
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    if (data.code) err.code = data.code;
    throw err;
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
    state.features = pub.features || state.features;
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
    state.features = me.features || state.features;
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
  state.tahfidzOpen = false; // anak lain mulai dari grid menu lagi
  state.keuOpen = false;
  state.overviewData = null;
  state.tahfidzData = null;
  state.keuData = {};
  render();
  if (state.tab === 'beranda') await loadOverview();
  else if (state.tab === 'tahfidz') await loadTahfidz();
  else if (state.tab === 'keuangan') await loadKeuangan();
  else if (state.tab === 'monitoring' && typeof loadMonMy === 'function') await loadMonMy();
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
  if (!featureOn('tahfidz')) return;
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
  if (!keuanganSubEnabled(sub)) return;
  // No. Rekening bersifat statis (bukan data santri) — cukup render, tanpa API.
  if (sub === 'rekening') { render(); return; }
  const ch = activeChild();
  if (!ch) return;
  delete state.keuData[`err:${sub}`]; // error percobaan sebelumnya jangan menutupi data hasil retry
  try {
    ensureKeuTahunList();
    const params = { child_id: ch.id, sub };
    if (state.keuTahun) params.tahun = state.keuTahun;
    if (sub === 'mutasi') params.akun = state.keuAkun;
    const apiSub = sub === 'riwayat' ? 'tagihan' : sub;
    params.sub = apiSub;
    const res = await apiFetch('keuangan', { params });
    const cacheKey = sub === 'mutasi' ? `mutasi:${state.keuAkun}` : apiSub;
    delete state.keuData[`err:${sub}`];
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
  const byDateDesc = (arr) => [...arr].sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
  const lastTahsin = byDateDesc(tahsin)[0] || null;
  const lastMutqin = byDateDesc(mutqin)[0] || null;
  const lastMurojaah = byDateDesc(murojaah)[0] || null;
  const pctMushaf = Math.min(100, Math.round((pages / 604) * 100));
  // Rata-rata nilai mengikuti Tahfidzku: ziyadah + tahsin + mutqin (murojaah tidak ikut).
  const nilaiList = [...ziyadah, ...mutqin, ...tahsin]
    .map((r) => Number(r.nilai))
    .filter((n) => Number.isFinite(n) && n > 0);
  const avgNilai = nilaiList.length ? Math.round(nilaiList.reduce((a, b) => a + b, 0) / nilaiList.length) : 0;
  const catatan = [...(data.catatan || [])].sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
  return {
    pages,
    pctMushaf,
    juzText,
    totalZiyadah: ziyadah.length,
    totalBacaan: (data.ziyadahBacaan || []).length,
    totalTahsin: tahsin.length,
    totalMurojaah: murojaah.length,
    totalMutqin: mutqin.length,
    totalTalim: (data.jurnalTalim || []).length,
    totalRaport: (data.raport || []).length,
    hadirTotal: hadir.length,
    hadirCount,
    pctHadir,
    lastSetor,
    lastTahsin,
    lastMutqin,
    lastMurojaah,
    avgNilai,
    lastCatatan: catatan[0] || null,
    ustadzNames: (data.ustadz || []).map((u) => u.nama).filter(Boolean),
    halaqahNames: (data.halaqah || []).map((h) => h.nama).filter(Boolean),
  };
}

/* Fitur Tahfidzku aktif? (semantik sama dengan Store.hasFeature: kunci tidak
   ada berarti aktif; payload lama tanpa settings berarti semua aktif.) */
function tahfidzFeature(data, key) {
  const f = data?.settings?.features;
  if (!f || typeof f !== 'object') return true;
  return f[key] === undefined ? true : Boolean(f[key]);
}

/* ---------------- Program/Kelas Tahfidz per santri ----------------
   Di Tahfidzku santri punya program aktif (Tahsin / Ziyadah / Mutqin):
   `programAktif` (bisa banyak sekaligus), fallback `level` (program
   utama), lalu `halaqahProgram`, lalu level halaqah yang diikutinya.
   Menu Tahfidz di portal disesuaikan dengan program itu:
   - Tahsin  -> hanya setoran Tahsin
   - Ziyadah -> Ziyadah Hafalan + Ziyadah Bacaan + Blok Hafalan
   - Mutqin  -> Tasmi' 1 Juz (mutqin) + Blok Hafalan
   Murojaah Harian berlaku untuk semua kelas (di Tahfidzku memang bebas),
   begitu juga Kehadiran, Jurnal Talim, Raport, Catatan, dan Profil.
   Bila program santri tidak diketahui sama sekali, semua menu program
   ditampilkan seperti sebelumnya (santri lama tanpa level tidak hilang). */
function normalizeTahfidzProgram(v) {
  const s = String(v || '').toLowerCase();
  if (!s) return null;
  if (s.includes('tahsin')) return 'Tahsin';
  if (s.includes('mutqin') || s.includes('tasmi')) return 'Mutqin';
  if (s.includes('ziyadah') || s.includes('tahfidz') || s.includes('hafal')) return 'Ziyadah';
  return null;
}

function tahfidzProgramsFor(data, child) {
  const s = data?.santri || {};
  const collect = (vals) => [...new Set((Array.isArray(vals) ? vals : [vals]).map(normalizeTahfidzProgram).filter(Boolean))];
  let programs = collect(s.programAktif);
  if (!programs.length) programs = collect(s.level);
  if (!programs.length && s.halaqahProgram && typeof s.halaqahProgram === 'object' && !Array.isArray(s.halaqahProgram)) {
    programs = collect(Object.keys(s.halaqahProgram));
  }
  if (!programs.length) programs = collect((data?.halaqah || []).map((h) => h.level));
  if (!programs.length) {
    // Terakhir: pindai teks kelas/tingkat/halaqah apa pun yang memuat nama program.
    const words = [s.level, s.kelas, s.tingkat, child?.kelas, s.halaqah,
      ...(data?.halaqah || []).map((h) => `${h.nama || ''} ${h.level || ''}`)]
      .join(' ').split(/[^a-zA-Z]+/).filter(Boolean);
    programs = collect(words);
  }
  // Program utama (level) selalu di depan.
  const primary = normalizeTahfidzProgram(s.level);
  if (primary && programs.includes(primary)) programs = [primary, ...programs.filter((p) => p !== primary)];
  return programs; // [] = tidak diketahui
}

function tahfidzProgramLabel(programs) {
  return (programs || []).map((p) => (p === 'Ziyadah' ? 'Tahfidz' : p)).join(' · ');
}

function tahfidzAllowedSubs(programs) {
  if (!programs || !programs.length) return null; // null = semua menu boleh tampil
  const set = new Set(['murojaah', 'kehadiran', 'talim', 'raport', 'catatan', 'profil']);
  if (programs.includes('Tahsin')) set.add('tahsin');
  if (programs.includes('Ziyadah')) ['ziyadah', 'bacaan', 'blok'].forEach((k) => set.add(k));
  if (programs.includes('Mutqin')) ['mutqin', 'blok'].forEach((k) => set.add(k));
  return set;
}

function tahfidzMenuOrder(programs) {
  const utama = (programs || [])[0] === 'Mutqin' ? ['mutqin', 'blok']
    : (programs || [])[0] === 'Tahsin' ? ['tahsin']
    : ['ziyadah', 'bacaan', 'blok'];
  const sisa = ['blok', 'ziyadah', 'bacaan', 'tahsin', 'mutqin'];
  return [...utama, ...sisa.filter((k) => !utama.includes(k)),
    'murojaah', 'kehadiran', 'talim', 'raport', 'catatan', 'profil'];
}

const MONTH_NAMES_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function fmtPeriode(p) {
  const m = String(p || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return p || '-';
  return `${MONTH_NAMES_ID[Number(m[2]) - 1] || m[2]} ${m[1]}`;
}

function rpMask(n) {
  return state.saldoVisible ? rp(n) : 'Rp ••••••';
}

/* ---------------- Kartu Kepulangan (pratinjau + cetak/PDF) ---------------- */
function tglPanjang(d) {
  const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return esc(d || '-');
  return `${Number(m[3])} ${MONTH_NAMES_ID[Number(m[2]) - 1] || m[2]} ${m[1]}`;
}

function tglSingkat(d) {
  const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(d || '-');
  return `${m[3]}/${m[2]}/${m[1].slice(2)}`;
}

function angkaKw(n) {
  return (Number(n) || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function tglLabel(d) {
  const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${Number(m[3])} ${(MONTH_NAMES_ID[Number(m[2]) - 1] || m[2]).slice(0, 3)} ${m[1]}`;
}

/* URL gambar profil Keuangan -> proxy same-origin Portal (agar bisa dirender
   ke JPG tanpa tercemar CORS). Path dibatasi assets/img/*, token lewat query. */
function kartuImgSrc(url) {
  const u = String(url || '').trim();
  if (!u || u.startsWith('data:')) return u;
  let path = u;
  try {
    const parsed = new URL(u, location.href);
    path = parsed.pathname.replace(/^\//, '');
  } catch (e) { path = u.replace(/^\//, ''); }
  path = path.split('?')[0];
  if (/^assets\/img\/[A-Za-z0-9._-]+$/.test(path) && /\.(png|jpe?g|gif|webp|svg)$/i.test(path)) {
    return `api/index.php?action=keu_image&path=${encodeURIComponent(path)}&tk=${encodeURIComponent(state.token || '')}`;
  }
  return u;
}

function kartuKepulanganHTML(d) {
  const p = d.profil || {};
  const s = d.santri || {};
  const statusTeks = d.lunas ? 'LUNAS' : (d.kesanggupan ? 'SURAT KESANGGUPAN' : (d.siap ? 'RENCANA PEMBAYARAN' : 'BELUM LENGKAP'));
  const rows = d.tagihan || d.rows || [];
  const belum = rows.filter((r) => Number(r.sisa || 0) > 0);
  const planOf = (r) => {
    if (r.rencana) return 'Rencana ' + tglPanjang(r.rencana);
    if (r.per_angsur && r.per_angsur.length) return `Angsur ${r.per_angsur.length}x — ` + r.per_angsur.map((a) => `${tglSingkat(a.tanggal)}${Number(a.nominal || 0) > 0 ? ` (${rp(a.nominal)})` : ''}`).join(', ');
    if (r.angsur && r.angsur.length) return `Angsur ${r.angsur.length}x — ` + r.angsur.map((t) => tglSingkat(t)).join(', ');
    return '—';
  };
  const baris = belum.map((r) => `<tr><td>${esc(r.label)}</td><td>${esc(r.periode)}</td><td class="num">${esc(rp(sisaTampil(r)))}</td><td>${esc(planOf(r))}</td></tr>`).join('');
  const kes = d.kesanggupan && typeof d.kesanggupan === 'object' ? d.kesanggupan : null;
  return `
  <div class="kk-kartu" id="kkKartuPreview">
    <div class="kk-kop">
      ${p.logo ? `<img class="kk-logo" src="${esc(kartuImgSrc(p.logo))}" alt="" onerror="this.remove()">` : `<span class="kk-logo-teks">${esc(p.logo_teks || 'PP')}</span>`}
      <div class="kk-kop-teks">
        <strong>${esc(p.nama_pesantren || 'Pondok Pesantren')}</strong>
        <span>${esc(p.alamat || '')}</span>
      </div>
    </div>
    <div class="kk-judul">KARTU KEPULANGAN</div>
    <div class="kk-identitas">
      <div><span>NIS</span><strong>${esc(s.nis || '-')}</strong></div>
      <div><span>Nama</span><strong>${esc(s.nama || '-')}</strong></div>
      <div><span>Kelas</span><strong>${esc(s.kelas || '-')}</strong></div>
      <div><span>Asrama</span><strong>${esc(s.asrama || '-')}</strong></div>
    </div>
    <div class="kk-status${d.lunas ? ' kk-status-lunas' : ''}">
      <div><span>Status Tagihan</span><strong>${esc(statusTeks)}</strong></div>
      <div><span>Tanggal Kepulangan</span><strong>${d.tanggal_kepulangan ? tglPanjang(d.tanggal_kepulangan) : 'Belum diatur'}</strong></div>
    </div>
    ${belum.length ? `
    <table class="kk-tabel">
      <thead><tr><th style="text-align:left">Tagihan</th><th style="text-align:left">Periode</th><th class="num">Sisa</th><th style="text-align:left">Rencana / Angsur</th></tr></thead>
      <tbody>${baris}</tbody>
    </table>` : `<div class="kk-lunas-notice">&#10004; SELURUH TAGIHAN SUDAH LUNAS</div>`}
    ${kes ? `<div class="kk-kes"><strong>Surat Kesanggupan</strong>${kes.batas ? ` — batas ${esc(tglPanjang(kes.batas))}` : ''}${kes.catatan ? `<br>${esc(kes.catatan)}` : ''}</div>` : ''}
    <div class="kk-ttd">
      <div class="kk-ttd-kiri">
        <span class="kk-ttd-kecil">Mengetahui,</span>
        <div class="kk-ttd-blok">
          <strong>Mudir</strong>
          <div class="kk-ttd-ttd">
            ${p.ttd_mudir ? `<img class="kk-ttd-img" src="${esc(kartuImgSrc(p.ttd_mudir))}" alt="" onerror="this.remove()">` : '<div class="kk-ttd-ruang"></div>'}
            ${p.cap ? `<img class="kk-ttd-capov" src="${esc(kartuImgSrc(p.cap))}" alt="" onerror="this.remove()">` : ''}
          </div>
          <span>${esc(p.mudir || '')}</span>
        </div>
      </div>
      <div class="kk-ttd-kanan">
        <span>${esc(p.kota || '')}${p.kota ? ', ' : ''}${tglPanjang(d.hari_ini || '')}</span>
        <div class="kk-ttd-blok">
          <strong>Bendahara</strong>
          <div class="kk-ttd-ttd">
            ${p.ttd_bendahara ? `<img class="kk-ttd-img" src="${esc(kartuImgSrc(p.ttd_bendahara))}" alt="" onerror="this.remove()">` : '<div class="kk-ttd-ruang"></div>'}
          </div>
          <span>${esc(p.bendahara || '')}</span>
        </div>
      </div>
    </div>
    <div class="kk-foot">Dokumen diterbitkan otomatis dari Portal Wali pada ${tglPanjang(d.hari_ini || '')}.</div>
  </div>`;
}

window.openKartuModal = () => {
  const d = state.keuData['kepulangan'];
  if (!d) return;
  const { modal, close } = openDialog({
    title: 'Kartu Kepulangan',
    bodyHtml: `
      <div class="kk-wrap">${kartuKepulanganHTML(d)}</div>
      <div class="kk-actions">
        <button type="button" class="btn btn-outline" id="kk-cancel">${icon('x', 15)}<span>Tutup</span></button>
        <button type="button" class="btn" id="kk-unduh">${icon('download', 16)}<span>Unduh JPG (Potret)</span></button>
        <button type="button" class="btn btn-outline" id="kk-cetak">${icon('fileText', 15)}<span>Cetak (Landscape)</span></button>
      </div>
      <p class="muted" style="font-size:12px;margin-top:9px"><strong>Unduh JPG</strong> mengunduh gambar kartu <strong>potret fullcolor</strong> langsung jadi file (siap dibagikan). <strong>Cetak</strong> membuka dialog cetak halaman <strong>landscape</strong> untuk dicetak di kertas — dari sana file juga bisa disimpan sebagai PDF bila perlu.</p>`,
  });
  modal.querySelector('#kk-cancel').onclick = close;
  modal.querySelector('#kk-unduh').onclick = (e) => unduhKartuJPG(e.currentTarget);
  modal.querySelector('#kk-cetak').onclick = () => printKartu('landscape');
};

/* Unduh kartu sebagai JPG potret fullcolor (render elemen -> canvas -> file). */
async function unduhKartuJPG(btn) {
  const el = document.getElementById('kkKartuPreview');
  if (!el) return;
  if (typeof html2canvas !== 'function') { printKartu('portrait'); return; }
  const semula = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = `${icon('refresh', 16)}<span>Membuat JPG…</span>`; }
  try {
    // Pastikan gambar selesai dimuat (logo/ttd/cap via proxy) sebelum dirender.
    await Promise.all([...el.querySelectorAll('img')].map((img) => img.complete && img.naturalWidth ? Promise.resolve() : new Promise((res) => {
      img.addEventListener('load', res, { once: true });
      img.addEventListener('error', res, { once: true });
      setTimeout(res, 4000);
    })));
    // Di HP pratinjau memakai lebar layar; JPG selalu dirender lebar penuh 640px.
    el.classList.add('kk-force-wide');
    const canvas = await html2canvas(el, {
      backgroundColor: '#ffffff',
      scale: 2.5,
      useCORS: true,
      logging: false,
    });
    const kep = state.keuData['kepulangan'] || {};
    const nis = String(kep.santri?.nis || 'tanpa-nis').replace(/[\\/:*?"<>|]+/g, '-');
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/jpeg', 0.92);
    a.download = `KartuKepulangan_${nis}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Kartu Kepulangan (JPG) diunduh.', 'ok');
  } catch (err) {
    toast(`Gagal membuat JPG (${err.message}). Gunakan "Cetak (Landscape)" lalu Simpan sebagai PDF.`, 'bad');
  } finally {
    el.classList.remove('kk-force-wide');
    if (btn) { btn.disabled = false; btn.innerHTML = semula; }
  }
}

/* Cetak kartu saja: unduh = A4 potret, cetak = A4 landscape (via @page dinamis). */
function printKartu(orientation = 'portrait') {
  const src = document.getElementById('kkKartuPreview');
  if (!src) return;
  let root = document.getElementById('kkPrintRoot');
  if (!root) {
    root = document.createElement('div');
    root.id = 'kkPrintRoot';
    document.body.appendChild(root);
  }
  root.innerHTML = '';
  root.appendChild(src.cloneNode(true));
  root.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  root.classList.toggle('kk-landscape', orientation === 'landscape');

  let pageStyle = document.getElementById('kkPageStyle');
  if (!pageStyle) {
    pageStyle = document.createElement('style');
    pageStyle.id = 'kkPageStyle';
    document.head.appendChild(pageStyle);
  }
  pageStyle.textContent = `@page { size: A4 ${orientation}; margin: 10mm; }`;
  const cleanup = () => { pageStyle.textContent = ''; root.classList.remove('kk-landscape'); };
  window.addEventListener('afterprint', cleanup, { once: true });
  setTimeout(cleanup, 60000);
  window.print();
}

/* Peta Blok Hafalan: per juz, halaman penuh & tersentuh dari ziyadah + mutqin
   (sumber hitungan yang sama dengan total hafalan Tahfidzku). */
function blokHafalanData(data) {
  const recs = [...(data.ziyadahHafalan || []), ...(data.mutqin || [])];
  let full = new Set();
  let touched = new Set();
  if (typeof cakupanHalaman === 'function' && recs.length) {
    const cov = cakupanHalaman(recs);
    full = cov.full;
    touched = cov.touched;
  }
  const starts = (typeof JUZ_PAGES !== 'undefined' && JUZ_PAGES.length >= 30) ? JUZ_PAGES : null;
  const out = [];
  for (let j = 1; j <= 30; j++) {
    const a = starts ? starts[j - 1] : (j - 1) * 20 + 1;
    const b = starts ? (starts[j] ? starts[j] - 1 : 604) : a + 19;
    let f = 0;
    let t = 0;
    for (let p = a; p <= b; p++) {
      if (full.has(p)) f++;
      if (touched.has(p)) t++;
    }
    out.push({ juz: j, from: a, to: b, total: b - a + 1, full: f, touched: t, pct: Math.round((f / (b - a + 1)) * 100) });
  }
  return out;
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
          <img src="${esc(logoUrl())}" alt="Logo Pesantren" onerror="this.style.display='none'" />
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
            <img src="${esc(appIconUrl(192))}" alt="Logo" onerror="this.remove()" />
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
          <button class="btn btn-sm btn-ghost btn-logout" onclick="logout()" aria-label="Keluar dari portal">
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
    ? `<div class="child-switch" role="tablist" aria-label="Pilih santri">
        <span class="child-switch-label">${icon('users', 15)}<span>Anak:</span></span>
        <div class="child-pills nice">${state.children.map((c) => `
          <button type="button" role="tab" aria-selected="${c.id === ch.id}" class="child-pill-nice ${c.id === ch.id ? 'active' : ''}" onclick="selectChild('${esc(c.id)}')">
            <span class="avatar-mono avatar-sm" aria-hidden="true">${esc(initials(c.nama_santri))}</span>
            <span class="cp-txt"><strong>${esc(c.nama_santri)}</strong><small>NIS ${esc(c.nis || '-')} &middot; ${esc(c.kelas || '-')}</small></span>
          </button>`).join('')}
        </div>
      </div>`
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
    </div>
  `;
}

/* Menu-menu tab Keuangan (grid ikon SVG + label + sublabel). */
function keuanganMenuItems() {
  return [
    ['tagihan', '', 'receipt', 'Biaya Tagihan', 'Tagihan & sisa', 'amber'],
    ['mutasi', 'uang-saku', 'coins', 'Mutasi Uang Saku', 'Saldo & mutasi', 'emerald'],
    ['mutasi', 'tabungan', 'landmark', 'Mutasi Tabungan', 'Saldo & mutasi', 'sky'],
    ['mutasi', 'tagihan-lain', 'fileText', 'Mutasi Tagihan Lain', 'Saldo & mutasi', 'indigo'],
    ['riwayat', '', 'history', 'Riwayat Pembayaran', 'Yang sudah dibayar', 'sage'],
    ['rekening', '', 'creditCard', 'No. Rekening', 'Transfer pembayaran', 'sky'],
    ['kepulangan', '', 'ticket', 'Kartu Kepulangan', 'Rencana & angsuran', 'rose'],
  ].filter(([msub, akun]) => keuanganSubEnabled(msub, akun || undefined));
}

function menuTileHtml(onclick, icoName, label, sub, tone, active = false) {
  return `
    <button type="button" class="menu-tile ${active ? 'active' : ''}" aria-pressed="${active}" onclick="${onclick}">
      <span class="menu-ico tone-${tone}">${flatIcon(icoName, 32)}</span>
      <span class="menu-label">${esc(label)}</span>
      ${sub ? `<span class="menu-sub">${esc(sub)}</span>` : ''}
    </button>`;
}

function keuanganYearSelectHtml() {
  return state.keuYears.length ? `
    <select class="input" style="width:auto;min-height:36px;padding:6px 10px;font-size:13px" aria-label="Pilih tahun keuangan" onchange="changeKeuYear(this.value)">
      ${state.keuYears.map((y) => `<option value="${y}" ${String(y) === String(state.keuTahun) ? 'selected' : ''}>Tahun ${y}</option>`).join('')}
    </select>` : '';
}

/* Daftar tahun sekali per sesi — dipakai pemilih Tahun di kartu Menu Keuangan
   (tab Keuangan & Beranda) tanpa menunggu buka tab Keuangan. */
function ensureKeuTahunList() {
  if (state.keuYears.length || state._keuYearsAsked) return;
  const ch = activeChild();
  if (!ch) return;
  state._keuYearsAsked = true;
  apiFetch('keuangan', { params: { child_id: ch.id, sub: 'tahun' } })
    .then((r) => {
      state.keuYears = r.keuangan?.tahun_daftar || [];
      if (!state.keuYears.some((y) => String(y) === state.keuTahun)) {
        const aktif = String(r.keuangan?.tahun_aktif || '');
        state.keuTahun = state.keuYears.some((y) => String(y) === aktif)
          ? aktif
          : String(state.keuYears[state.keuYears.length - 1] || '');
      }
      render();
    })
    .catch(() => { state._keuYearsAsked = false; });
}

/* Kartu "Menu Keuangan" (grid 6 tile ikon 3D) — dipakai tab Keuangan
   (activeTile mengikuti sub terakhir dibuka) dan Beranda (tanpa tile aktif). */
function keuanganMenuCardHtml({ activeTile = true } = {}) {
  return `
    <div class="card card-menu-keu">
      <div class="card-header">
        <h2 class="card-title"><span class="card-ico card-ico-amber">${flatIcon('landmark', 22)}</span><span>Menu Keuangan</span></h2>
        ${keuanganYearSelectHtml()}
      </div>
      ${keuanganMenuItems().length ? `<div class="menu-grid menu-grid-keu">
        ${keuanganMenuItems().map(([msub, akun, ico, lbl, sub2, tone]) => {
          const isActive = activeTile && state.keuSub === msub && (!akun || akun === state.keuAkun);
          return menuTileHtml(akun ? `goKeuanganSub('${msub}', '${akun}')` : `goKeuanganSub('${msub}')`, ico, lbl, sub2, tone, isActive);
        }).join('')}
      </div>` : renderEmpty('wallet', 'Menu Keuangan tidak aktif', 'Semua menu Keuangan sedang dinonaktifkan admin pondok.')}
    </div>`;
}

/* Nama wali masih bawaan/dummy? (hasil fallback sinkronisasi "Wali {nama anak}",
   atau isian generik seperti "Bpk Fulan") — harus diganti lewat Edit Profil. */
function isPlaceholderWaliName() {
  if (state.user?.role !== 'wali') return false;
  const nama = String(state.user?.nama || '').trim();
  if (!nama) return true;
  const low = nama.toLowerCase();
  if (low === 'wali') return true;
  if (/^(bpk|ibu|bapak)\.?\s+(fulan|xxx|nama wali|orang tua|wali santri|test|belum)\b/i.test(low)) return true;
  if (/^(fulan|xxx|belum diisi|orang tua santri|nama wali)$/i.test(low)) return true;
  const m = low.match(/^wali\s+(.+)$/);
  if (m) {
    const rest = m[1].trim();
    if (state.children.some((c) => String(c.nama_santri || '').trim().toLowerCase() === rest)) return true;
  }
  return false;
}

function renderNameAlert() {
  if (!isPlaceholderWaliName()) return '';
  return `
    <div class="alert alert-warn name-alert" role="alert">
      ${icon('alert', 17)}
      <span><strong>Nama orang tua masih bawaan (“${esc(state.user.nama || '-') }”).</strong> Silakan ganti dengan nama asli Anda supaya sapaan dan pesan untuk Anda benar.</span>
      <button type="button" class="btn btn-sm" onclick="goEditProfile()">${icon('pencil', 14)}<span>Ganti Nama</span></button>
    </div>`;
}

window.goEditProfile = () => {
  state.tab = 'akun';
  render();
  setTimeout(() => { if (typeof openProfileModal === 'function') openProfileModal(); }, 60);
};

/* Peringatan pembaruan di Beranda: muncul otomatis setiap ada perubahan
   aplikasi (rilis baru terdeteksi). Tombol aksinya bernama Update. */
function renderUpdateAlert() {
  if (!state.updateReady) return '';
  return `
    <div class="alert alert-warn" role="alert" style="margin-bottom:12px">
      ${icon('alert', 16)}
      <span><strong>Pembaruan aplikasi tersedia.</strong> Ada perubahan pada aplikasi — ketuk Update untuk memuat versi terbaru (cache lama dibersihkan, sesi login tetap aman).</span>
    </div>
    <button type="button" class="btn btn-block" style="margin-bottom:14px" onclick="resetAppCache()">${icon('download', 16)}<span>Update Aplikasi</span></button>`;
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

  const sTh = thData?.santri || {};
  const sKeu = keu?.santri || {};
  const namaSantri = sTh.nama || sKeu.nama || ch.nama_santri || '-';
  const kelasLabel = [sTh.tingkat, sTh.kelas || sKeu.kelas].filter(Boolean).join(' ') || ch.kelas || '';
  const asrama = sKeu.asrama && sKeu.asrama !== '-' ? sKeu.asrama : '';
  const metaBits = [`NIS ${ch.nis || sTh.nis || sKeu.nis || '-'}`, kelasLabel, asrama ? `Asrama ${asrama}` : ''].filter(Boolean).join(' · ');

  const saldo = keu?.saldo || {};
  const totalSaldo = saldo.total !== undefined && saldo.total !== null
    ? Number(saldo.total)
    : Number(saldo.uang_saku || 0) + Number(saldo.tabungan || 0) + Number(saldo.tagihan_lain || 0);
  const tb = keu?.tagihan_bulan || {};
  const sisaBulan = Number(tb.sisa || 0);
  const persenBulan = tb.total ? Math.min(100, Math.round((Number(tb.dibayar || 0) / Number(tb.total)) * 100)) : 100;
  const tunggakanTotal = Number(keu?.tunggakan?.total || 0);

  const heroPills = state.children.length > 1 ? `
    <div class="hero-pills" role="tablist" aria-label="Pilih santri">
      ${state.children.map((c) => `<button type="button" class="hero-pill ${c.id === ch.id ? 'active' : ''}" onclick="selectChild('${esc(c.id)}')"><span class="hp-ava" aria-hidden="true">${esc(initials(c.nama_santri))}</span><span>${esc(c.nama_santri)}</span></button>`).join('')}
    </div>` : '';

  const showBerandaSaldo = featureOn('beranda_saldo');
  const showBerandaTagihan = featureOn('beranda_tagihan');
  const heroKeu = !featureOn('keuangan') || (!showBerandaSaldo && !showBerandaTagihan) ? '' : !keuOk ? `
      <div class="hero-alert">${icon('alert', 16)}<span>${esc(ov.keuangan?.error || 'Data keuangan belum tersedia.')}</span></div>` : `
      ${showBerandaSaldo ? `<div class="hero-saldo">
        <div class="hero-saldo-left">
          <div class="hero-saldo-label">Total Saldo ${esc(namaSantri.split(' ')[0])}</div>
          <div class="hero-saldo-value num ${totalSaldo < 0 ? 'neg-on-dark' : ''}" id="heroSaldoValue">${esc(rpMask(totalSaldo))}</div>
        </div>
        <button type="button" class="hero-eye" onclick="toggleSaldo()" aria-label="${state.saldoVisible ? 'Sembunyikan saldo' : 'Tampilkan saldo'}">${icon(state.saldoVisible ? 'eyeOff' : 'eye', 18)}</button>
      </div>
      <div class="hero-saldo-grid">
        <button type="button" class="hero-chip" onclick="goKeuanganSub('mutasi', 'uang-saku')">
          <span class="hero-chip-ico">${icon('coins', 16)}</span>
          <span class="hero-chip-txt"><span>Uang Saku</span><strong class="num ${Number(saldo.uang_saku || 0) < 0 ? 'neg-on-dark' : ''}">${esc(rpMask(saldo.uang_saku || 0))}</strong></span>
        </button>
        <button type="button" class="hero-chip" onclick="goKeuanganSub('mutasi', 'tabungan')">
          <span class="hero-chip-ico">${icon('landmark', 16)}</span>
          <span class="hero-chip-txt"><span>Tabungan</span><strong class="num ${Number(saldo.tabungan || 0) < 0 ? 'neg-on-dark' : ''}">${esc(rpMask(saldo.tabungan || 0))}</strong></span>
        </button>
        <button type="button" class="hero-chip" onclick="goKeuanganSub('mutasi', 'tagihan-lain')">
          <span class="hero-chip-ico">${icon('receipt', 16)}</span>
          <span class="hero-chip-txt"><span>Tagihan Lain</span><strong class="num ${Number(saldo.tagihan_lain || 0) < 0 ? 'neg-on-dark' : ''}">${esc(rpMask(saldo.tagihan_lain || 0))}</strong></span>
        </button>
      </div>` : ''}
      ${showBerandaTagihan ? `<button type="button" class="hero-tagihan" onclick="goKeuanganSub('tagihan')">
        <span class="hero-tagihan-ico">${icon(sisaBulan > 0 ? 'receipt' : 'shieldCheck', 18)}</span>
        <span class="hero-tagihan-main">
          <span class="hero-tagihan-label">Tagihan ${esc(fmtPeriode(tb.periode || keu.periode))}
            ${tunggakanTotal > 0 ? `<span class="hero-tagihan-pill">Tunggakan ${esc(rpMask(tunggakanTotal))}</span>` : ''}
          </span>
          <span class="hero-tagihan-sub">${sisaBulan > 0 ? `Sisa ${rpMask(sisaBulan)} · terbayar ${persenBulan}% dari ${rpMask(tb.total || 0)}` : 'Lunas bulan ini — tidak ada sisa tagihan'}</span>
          <span class="progress-track hero-progress"><span class="progress-fill" style="width:${persenBulan}%"></span></span>
        </span>
        ${icon('chevronRight', 18)}
      </button>` : ''}`;

  const thProgs = thData ? tahfidzProgramsFor(thData, ch) : [];
  const thTahsinOnly = thProgs.length > 0 && !thProgs.includes('Ziyadah') && !thProgs.includes('Mutqin');
  const thHighlight = !thOk || !thSum ? '' : thTahsinOnly && thSum.lastTahsin ? `
        <button type="button" class="highlight-row highlight-btn" onclick="goTahfidzSub('tahsin')">
          <span><span class="muted">Tahsin terakhir (${fmtDate(thSum.lastTahsin.tanggal)}):</span> <strong>Halaman ${esc(thSum.lastTahsin.halAwal)} &ndash; ${esc(thSum.lastTahsin.halAkhir)}</strong></span>
          ${thSum.lastTahsin.nilai ? `<span class="badge badge-ok">Nilai ${esc(thSum.lastTahsin.nilai)}</span>` : ''}
        </button>` : thProgs[0] === 'Mutqin' && thSum.lastMutqin ? `
        <button type="button" class="highlight-row highlight-btn" onclick="goTahfidzSub('mutqin')">
          <span><span class="muted">Tasmi' terakhir (${fmtDate(thSum.lastMutqin.tanggal)}):</span> <strong>${esc(setoranTitle(thSum.lastMutqin))}</strong></span>
          ${thSum.lastMutqin.nilai ? `<span class="badge badge-ok">Nilai ${esc(thSum.lastMutqin.nilai)}</span>` : `<span class="badge badge-ok">Tasmi' 1 Juz</span>`}
        </button>` : thSum.lastSetor ? `
        <button type="button" class="highlight-row highlight-btn" onclick="goTahfidzSub('ziyadah')">
          <span><span class="muted">Ziyadah terakhir (${fmtDate(thSum.lastSetor.tanggal)}):</span> <strong>${esc(setoranTitle(thSum.lastSetor))}</strong></span>
          ${thSum.lastSetor.nilai ? `<span class="badge badge-ok">Nilai ${esc(thSum.lastSetor.nilai)}</span>` : ''}
        </button>` : '';

  const ringkasanTh = !featureOn('beranda_ringkasan_tahfidz') ? '' : !thOk ? `
    <div class="card card-tahfidz">
      <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-emerald">${flatIcon('book', 17)}</span><span>Ringkasan Tahfidz</span></h2></div>
      <div class="alert alert-warn">${icon('alert', 16)}<span>${esc(ov.tahfidz?.error || 'Data tahfidz belum tersedia.')}</span></div>
    </div>` : `
    <div class="card card-tahfidz">
      <div class="card-header">
        <h2 class="card-title"><span class="card-ico card-ico-emerald">${flatIcon('book', 17)}</span><span>Ringkasan Tahfidz</span></h2>
        ${thTahsinOnly
          ? `<button class="btn btn-sm btn-outline" onclick="goTahfidzSub('tahsin')"><span>Tahsin</span>${icon('arrowRight', 14)}</button>`
          : `<button class="btn btn-sm btn-outline" onclick="goTahfidzSub('blok')"><span>Blok Hafalan</span>${icon('arrowRight', 14)}</button>`}
      </div>
      <div class="ring-summary">
        ${thTahsinOnly ? '' : `
        <div class="ring-progress" style="--pct:${thSum.pctMushaf}" role="img" aria-label="Hafalan ${thSum.pctMushaf}% dari mushaf">
          <div class="ring-center"><strong>${thSum.pctMushaf}%</strong><span>mushaf</span></div>
        </div>`}
        <div class="ring-stats">
          ${thTahsinOnly ? `
          <div class="ring-row"><span class="ring-row-ico tone-sage">${flatIcon('target', 18)}</span><span class="ring-row-txt"><strong>Tahsin ${thSum.totalTahsin}x setor</strong><span>${thSum.lastTahsin ? `Terakhir ${fmtDate(thSum.lastTahsin.tanggal)} · Hal ${esc(thSum.lastTahsin.halAwal)}–${esc(thSum.lastTahsin.halAkhir)}` : 'Belum ada setoran tahsin'}</span></span></div>` : `
          <div class="ring-row"><span class="ring-row-ico tone-emerald">${flatIcon('bookmark', 18)}</span><span class="ring-row-txt"><strong>${thSum.pages} halaman</strong><span>Hafalan penuh · ${esc(thSum.juzText)}</span></span></div>`}
          <div class="ring-row"><span class="ring-row-ico tone-sky">${flatIcon('calendarCheck', 18)}</span><span class="ring-row-txt"><strong>Kehadiran ${thSum.pctHadir}%</strong><span>${thSum.hadirCount} dari ${thSum.hadirTotal} sesi halaqah</span></span></div>
          <div class="ring-row"><span class="ring-row-ico tone-amber">${flatIcon('award', 18)}</span><span class="ring-row-txt"><strong>Rata-rata nilai ${thSum.avgNilai || '-'}</strong><span>${esc(tahfidzProgramLabel(thProgs) || 'Ziyadah · Tahsin · Mutqin')}</span></span></div>
        </div>
      </div>
      ${thHighlight}
      <div class="ring-meta">
        <span>${icon('layers', 14)}<span>Halaqah: <strong>${esc(thSum.halaqahNames.join(', ') || sTh.halaqah || '-')}</strong></span></span>
        <span>${icon('graduationCap', 14)}<span>Ustadz: <strong>${esc(thSum.ustadzNames.join(', ') || '-')}</strong></span></span>
      </div>
      ${thSum.lastCatatan ? `
        <div class="ring-catatan">
          <span class="ring-catatan-ico">${icon('messageSquare', 15)}</span>
          <span><em>“${esc(thSum.lastCatatan.isi)}”</em><span class="muted"> — Catatan ustadz, ${fmtDate(thSum.lastCatatan.tanggal)}</span></span>
        </div>` : ''}
    </div>`;

  /* Menu-menu lengkap kini tinggal di tab-nya masing-masing (grid ikon di
     tab Tahfidz & Keuangan); Beranda cukup hero saldo/tagihan + ringkasan. */

  return `
    ${renderNameAlert()}
    ${renderUpdateAlert()}
    <section class="hero-bank" aria-label="Saldo dan tagihan">
      <div class="hero-top">
        <span class="avatar-mono avatar-hero" aria-hidden="true">${esc(initials(namaSantri))}</span>
        <div class="hero-id">
          <div class="hero-greet">Assalamu'alaikum${state.user?.nama ? `, ${esc(state.user.nama)}` : ''}</div>
          <div class="hero-name">${esc(namaSantri)}</div>
          <div class="hero-meta">${esc(metaBits)}</div>
        </div>
        <span class="hero-badge">${icon('shieldCheck', 14)}<span>Portal Wali</span></span>
      </div>
      ${heroPills}
      ${heroKeu}
    </section>
    ${ringkasanTh}
  `;
}

function renderWaliTahfidz() {
  const ch = activeChild();
  if (!ch) return '';
  if (!featureOn('tahfidz')) return `<div class="card">${renderEmpty('book', 'Menu Tahfidz tidak aktif', 'Menu Tahfidz sedang dinonaktifkan admin pondok. Silakan hubungi admin bila membutuhkan data ini.')}</div>`;
  const data = state.tahfidzData;
  if (!data) return `<div class="card">${renderEmpty('book', 'Memuat data tahfidz', 'Mengambil riwayat setoran dan kehadiran.')}</div>`;
  if (data._error) return `<div class="card"><div class="alert alert-warn">${icon('alert', 16)}<span>${esc(data._error)}</span></div></div>`;

  const sum = summarizeTahfidz(data);
  let sub = state.tahfidzSub === 'hafalan' ? 'ziyadah' : state.tahfidzSub;
  const feat = (k) => tahfidzFeature(data, k);
  const listByDate = (arr) => [...(arr || [])].sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));

  // Menu disesuaikan dengan kelas/program santri (lihat tahfidzProgramsFor):
  // Tahsin hanya Tahsin, Tahfidz (Ziyadah) ziyadah+bacaan+blok,
  // Mutqin tasmi' 1 juz+blok; Murojaah Harian & menu umum untuk semua kelas.
  const programs = tahfidzProgramsFor(data, ch);
  const allowedSubs = tahfidzAllowedSubs(programs);
  const menuOrder = tahfidzMenuOrder(programs);
  const orderOf = (k) => { const i = menuOrder.indexOf(k); return i < 0 ? 99 : i; };

  const SUBS = [
    ['blok', 'Blok Hafalan', 'layers', (feat('ziyadah') || feat('mutqin')) ? '' : 'ziyadah'],
    ['ziyadah', `Ziyadah (${sum.totalZiyadah})`, 'bookmark', feat('ziyadah') ? '' : 'ziyadah'],
    ['bacaan', `Ziyadah Bacaan (${sum.totalBacaan})`, 'bookOpen', feat('ziyadah') ? '' : 'ziyadah'],
    ['tahsin', `Tahsin (${sum.totalTahsin})`, 'target', feat('tahsin') ? '' : 'tahsin'],
    ['mutqin', `Mutqin (${sum.totalMutqin})`, 'star', feat('mutqin') ? '' : 'mutqin'],
    ['murojaah', `Murojaah Harian (${sum.totalMurojaah})`, 'repeat', feat('murojaah') ? '' : 'murojaah'],
    ['kehadiran', `Kehadiran (${sum.hadirTotal})`, 'calendarCheck', feat('presensi') ? '' : 'presensi'],
    ['talim', `Jurnal Talim (${sum.totalTalim})`, 'graduationCap', feat('talim') ? '' : 'talim'],
    ['raport', `Raport (${sum.totalRaport})`, 'award', feat('raport') ? '' : 'raport'],
    ['catatan', `Catatan (${(data.catatan || []).length})`, 'messageSquare', ''],
    ['profil', 'Profil Santri', 'user', ''],
  ].filter((s) => !s[3] && tahfidzSubEnabled(s[0]) && (!allowedSubs || allowedSubs.has(s[0])))
   .sort((a, b) => orderOf(a[0]) - orderOf(b[0]));
  if (!SUBS.length) return `<div class="card">${renderEmpty('book', 'Menu Tahfidz tidak aktif', 'Semua menu Tahfidz sedang dinonaktifkan admin pondok.')}</div>`;
  if (!SUBS.some((s) => s[0] === sub)) sub = SUBS[0][0];
  const tahsinOnly = programs.length > 0 && !programs.includes('Ziyadah') && !programs.includes('Mutqin');

  const setoranRows = (rows, emptyIco, emptyTitle, emptyDesc, badgeDefault) => rows.length ? rows.map((r) => `
    <div class="list-item">
      <div class="list-main">
        <div class="list-title">${esc(setoranTitle(r))}</div>
        <div class="list-meta">${fmtDate(r.tanggal)}${r.catatan ? ' &middot; ' + esc(r.catatan) : ''}</div>
      </div>
      <div class="list-right">
        ${r.nilai !== undefined && r.nilai !== null && r.nilai !== '' ? `<span class="badge badge-ok">Nilai ${esc(r.nilai)}</span>` : `<span class="badge badge-info">${badgeDefault}</span>`}
      </div>
    </div>`).join('') : renderEmpty(emptyIco, emptyTitle, emptyDesc);

  // Isi submenu hanya dibuat/ditampilkan bila tile-nya diklik (state.tahfidzOpen);
  // saat masih di tampilan menu, grid submenu-lah yang tampil sendirian.
  const showTahfidzDetail = !!state.tahfidzOpen;
  let content = '';
  if (!showTahfidzDetail) {
    // tampilan menu: isi submenu tidak ditampilkan
  } else if (sub === 'blok') {
    const blok = blokHafalanData(data);
    const terisi = blok.filter((b) => b.touched > 0);
    content = `
      <div class="blok-summary">
        <div class="stat-box stat-emerald"><div class="stat-label">Hafalan Penuh</div><div class="stat-value">${sum.pages} hal</div><div class="stat-sub">${esc(sum.juzText)} (${sum.pctMushaf}% mushaf)</div></div>
        <div class="stat-box stat-sky"><div class="stat-label">Juz Tersentuh</div><div class="stat-value">${terisi.length} / 30</div><div class="stat-sub">dari ziyadah + mutqin</div></div>
      </div>
      <div class="blok-grid" role="img" aria-label="Peta blok hafalan per juz">
        ${blok.map((b) => `
          <div class="blok-cell ${b.full === b.total ? 'blok-full' : (b.pct >= 50 ? 'blok-strong' : (b.touched > 0 ? 'blok-part' : ''))}" title="Juz ${b.juz}: ${b.full}/${b.total} halaman penuh">
            <strong>${b.juz}</strong>
            <span>${b.full}/${b.total}</span>
            <span class="blok-bar"><span style="width:${b.pct}%"></span></span>
          </div>`).join('')}
      </div>
      <div class="list-meta" style="text-align:center">Angka = halaman penuh / total halaman tiap juz · blok hijau = juz tuntas</div>
      ${terisi.length ? `<div style="margin-top:10px">${terisi.map((b) => `
        <div class="list-item">
          <div class="list-main"><div class="list-title">Juz ${b.juz}</div><div class="list-meta">Halaman mushaf ${b.from}–${b.to}</div></div>
          <div class="list-right"><span class="badge ${b.full === b.total ? 'badge-ok' : 'badge-info'}">${b.full}/${b.total} hal penuh</span></div>
        </div>`).join('')}</div>` : ''}`;
  } else if (sub === 'ziyadah') {
    content = setoranRows(listByDate(data.ziyadahHafalan), 'bookmark', 'Belum ada setoran ziyadah hafalan', 'Riwayat setoran hafalan baru akan tampil di sini.', 'Ziyadah');
  } else if (sub === 'bacaan') {
    content = setoranRows(listByDate(data.ziyadahBacaan), 'bookOpen', 'Belum ada ziyadah bacaan', 'Setoran bacaan ziyadah akan tampil di sini.', 'Bacaan');
  } else if (sub === 'tahsin') {
    const rows = listByDate(data.tahsin);
    content = rows.length ? rows.map((r) => `
      <div class="list-item">
        <div class="list-main">
          <div class="list-title">Halaman ${esc(r.halAwal)} &ndash; ${esc(r.halAkhir)}</div>
          <div class="list-meta">${fmtDate(r.tanggal)}${r.catatan ? ' &middot; ' + esc(r.catatan) : ''}</div>
        </div>
        <div class="list-right">${r.nilai ? `<span class="badge badge-ok">Nilai ${esc(r.nilai)}</span>` : ''}</div>
      </div>`).join('') : renderEmpty('target', 'Belum ada data tahsin', 'Catatan bacaan tahsin akan tampil di sini.');
  } else if (sub === 'mutqin') {
    const rows = listByDate(data.mutqin);
    content = rows.length ? rows.map((r) => {
      let span = setoranTitle(r);
      if (r.totalHafalan) span += ` · ${esc(r.totalHafalan)} hlm`;
      else if (typeof computeHafalan === 'function' && r.sAwal) { try { span += ` · ${esc(formatHafalan(computeHafalan(r.sAwal, r.aAwal, r.sAkhir, r.aAkhir)))}`; } catch (e) {} }
      return `
      <div class="list-item">
        <div class="list-main">
          <div class="list-title">${esc(span)}</div>
          <div class="list-meta">${fmtDate(r.tanggal)}${r.catatan ? ' &middot; ' + esc(r.catatan) : ''}</div>
        </div>
        <div class="list-right">${r.nilai ? `<span class="badge badge-ok">Nilai ${esc(r.nilai)}</span>` : `<span class="badge badge-ok">Tasmi' 1 Juz</span>`}</div>
      </div>`;
    }).join('') : renderEmpty('star', "Belum ada tasmi' 1 juz", "Hasil tasmi' 1 juz (ujian mutqin) ananda akan tampil di sini.");
  } else if (sub === 'murojaah') {
    content = setoranRows(listByDate(data.murojaah), 'repeat', 'Belum ada setoran murojaah harian', 'Setoran murojaah harian ananda akan tampil di sini.', 'Murojaah');
  } else if (sub === 'kehadiran') {
    const rows = listByDate(data.kehadiran);
    const countBy = (st) => rows.filter((r) => String(r.status || '').toLowerCase() === st).length;
    const chips = [`Hadir ${countBy('hadir')}`, `Izin ${countBy('izin')}`, `Sakit ${countBy('sakit')}`, `Alfa ${countBy('alfa')}`, `Libur ${countBy('libur')}`]
      .filter((c) => !c.endsWith(' 0')).join(' · ');
    content = (rows.length ? `<div class="alert alert-ok" style="margin-bottom:8px">${icon('calendarCheck', 15)}<span><strong>${sum.pctHadir}% hadir</strong> — ${esc(chips)}</span></div>` : '') + (rows.length ? rows.map((r) => {
      const st = String(r.status || '-');
      const low = st.toLowerCase();
      const cls = low === 'hadir' ? 'badge-ok' : (low === 'alfa' ? 'badge-bad' : 'badge-warn');
      return `
        <div class="list-item">
          <div class="list-main">
            <div class="list-title">${fmtDate(r.tanggal)} &middot; Sesi ${esc(r.sesi || '-')}</div>
            ${r.halaqahId ? `<div class="list-meta">${esc(r.halaqahId)}</div>` : ''}
          </div>
          <div class="list-right"><span class="badge ${cls}">${esc(st)}</span></div>
        </div>`;
    }).join('') : renderEmpty('calendarCheck', 'Belum ada data kehadiran', 'Rekap kehadiran halaqah akan tampil di sini.'));
  } else if (sub === 'talim') {
    const rows = listByDate(data.jurnalTalim);
    content = rows.length ? rows.map((r) => `
      <div class="list-item">
        <div class="list-main">
          <div class="list-title">${esc(r.mapel || r.judulKitab || r.mapelId || 'Kajian Talim')}</div>
          <div class="list-meta">${fmtDate(r.tanggal)}${r.judulKitab ? ' &middot; Kitab: ' + esc(r.judulKitab) : ''}${r.bab ? ' &middot; Bab: ' + esc(r.bab) : ''}${r.halaman ? ' &middot; Hal: ' + esc(r.halaman) : ''}</div>
          ${r.materi ? `<div class="list-meta">${esc(r.materi)}</div>` : ''}
        </div>
        <div class="list-right">${r.nilai ? `<span class="badge badge-ok">Nilai ${esc(r.nilai)}</span>` : '<span class="badge badge-info">Kajian</span>'}</div>
      </div>`).join('') : renderEmpty('graduationCap', 'Belum ada jurnal talim', 'Materi kajian/talim kelas ananda akan tampil di sini.');
  } else if (sub === 'raport') {
    const rows = listByDate(data.raport);
    const summary = `
      <div class="grid-3" style="margin-bottom:12px">
        <div class="stat-box stat-amber"><div class="stat-label">Rata-rata Nilai</div><div class="stat-value">${sum.avgNilai || '-'}</div><div class="stat-sub">${esc(tahfidzProgramLabel(programs) || 'Ziyadah · Tahsin · Mutqin')}</div></div>
        <div class="stat-box stat-emerald"><div class="stat-label">Total Hafalan</div><div class="stat-value">${sum.pages} hal</div><div class="stat-sub">${esc(sum.juzText)}</div></div>
        <div class="stat-box stat-sky"><div class="stat-label">Kehadiran</div><div class="stat-value">${sum.pctHadir}%</div><div class="stat-sub">${sum.hadirCount}/${sum.hadirTotal} sesi</div></div>
      </div>`;
    const raportCard = (r) => {
      const judul = [r.tahunAjaran ? `Tahun Ajaran ${r.tahunAjaran}` : '', r.semester ? `Semester ${r.semester}` : ''].filter(Boolean).join(' · ') || 'Raport Santri';
      const lines = [];
      const skip = new Set(['id', 'santriId', 'tahunAjaran', 'semester', 'tanggal', '_created']);
      for (const [k, v] of Object.entries(r)) {
        if (skip.has(k) || v === null || v === undefined || v === '') continue;
        if (k === 'nilaiKajian' && typeof v === 'object') {
          for (const [mk, mv] of Object.entries(v)) {
            const nama = (mv && typeof mv === 'object') ? (mv.mapel || mk) : mk;
            const val = (mv && typeof mv === 'object') ? (mv.nilai ?? mv.capaian ?? '') : mv;
            if (val !== '' && val !== undefined) lines.push([`${nama}`, `${val}`]);
          }
        } else if ((k === 'ujianTahsin' || k === 'ujianTahfidz' || k === 'ujian') && typeof v === 'object') {
          const lbl = k === 'ujianTahsin' ? 'Ujian Tahsin' : (k === 'ujianTahfidz' ? 'Ujian Tahfidz' : 'Ujian');
          if (v.nilai) lines.push([lbl, v.nilai]);
          if (v.materi) lines.push([lbl + ' — materi', v.materi]);
          if (v.catatan) lines.push([lbl + ' — catatan', v.catatan]);
          if (v.kesalahan) lines.push([lbl + ' — kesalahan', v.kesalahan]);
        } else if (typeof v !== 'object') {
          lines.push([k.replace(/([a-z])([A-Z])/g, '$1 $2'), v]);
        }
      }
      return `
        <div class="raport-item">
          <div class="list-title">${esc(judul)}</div>
          ${lines.length ? lines.map(([k, v]) => `<div class="raport-row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('') : '<div class="list-meta">Belum ada nilai tersimpan pada raport ini.</div>'}
        </div>`;
    };
    content = summary + (rows.length ? rows.map(raportCard).join('') : renderEmpty('award', 'Belum ada raport tersimpan', 'Ringkasan nilai di atas dihitung otomatis dari seluruh setoran ananda.'));
  } else if (sub === 'catatan') {
    const rows = listByDate(data.catatan);
    content = rows.length ? rows.map((r) => `
      <div class="list-item">
        <div class="list-main">
          <div class="list-title">${esc(r.isi || '-')}</div>
          <div class="list-meta">${fmtDate(r.tanggal)}</div>
        </div>
      </div>`).join('') : renderEmpty('messageSquare', 'Belum ada catatan ustadz', 'Catatan perkembangan dari pembimbing akan tampil di sini.');
  } else if (sub === 'profil') {
    const s = data.santri || {};
    const field = (lbl, val) => val ? `<div class="profil-field"><span>${esc(lbl)}</span><strong>${esc(val)}</strong></div>` : '';
    const jk = s.jk === 'L' ? 'Laki-laki' : (s.jk === 'P' ? 'Perempuan' : s.jk);
    content = `
      <div class="profil-grid">
        ${field('Nama Santri', s.nama || ch.nama_santri)}
        ${field('NIS', s.nis || ch.nis)}
        ${field('Tingkat / Kelas', [s.tingkat, s.kelas].filter(Boolean).join(' · '))}
        ${field('Jenis Kelamin', jk)}
        ${field('Tanggal Lahir', s.tglLahir)}
        ${field('Status', s.status)}
        ${field('Program Kelas', programs.length ? programs.map((p) => (p === 'Ziyadah' ? 'Tahfidz (Ziyadah)' : p)).join(' · ') : '')}
        ${field('Level', s.level)}
        ${field('Halaqah', s.halaqah)}
        ${field('Alamat', s.alamat)}
        ${field('No. HP Santri', s.noHp)}
        ${field('Nama Wali', s.namaWali)}
        ${field('WA Wali', s.noHpWali)}
      </div>
      ${(data.halaqah || []).map((h) => `
        <div class="raport-item">
          <div class="list-title">${icon('layers', 15)} Halaqah: ${esc(h.nama || '-')}</div>
          <div class="list-meta">${esc([h.level, h.hari, h.jam, h.ruangan].filter(Boolean).join(' · '))}</div>
          <div class="list-meta">Ustadz pengampu: ${esc(h.ustadz || h.ustadzNames?.join(', ') || '-')}</div>
        </div>`).join('')}
      ${(data.ustadz || []).map((u) => `
        <div class="raport-item">
          <div class="list-title">${icon('graduationCap', 15)} ${esc(u.nama || '-')}</div>
          <div class="list-meta">${esc([u.halaqah ? `Halaqah ${u.halaqah}` : '', u.noHp ? `WA ${u.noHp}` : ''].filter(Boolean).join(' · ') || 'Ustadz pengampu')}</div>
        </div>`).join('')}
      ${!(data.santri) && !(data.halaqah || []).length && !(data.ustadz || []).length ? renderEmpty('user', 'Profil belum tersedia', '') : ''}`;
  }

  const showStatHafalan = tahfidzSubEnabled('tahsin') || tahfidzSubEnabled('blok') || tahfidzSubEnabled('ziyadah') || tahfidzSubEnabled('mutqin');
  const showStatHalaqah = featureOn('tahfidz_profil');
  const showStatKehadiran = featureOn('tahfidz_kehadiran');
  return `
    <div class="card card-tahfidz">
      <div class="grid-3">
        ${showStatHafalan ? (tahsinOnly ? `
        <div class="stat-box stat-sage">
          <div class="stat-label">Setoran Tahsin</div>
          <div class="stat-value">${sum.totalTahsin}x</div>
          <div class="stat-sub">${sum.lastTahsin ? `Terakhir ${fmtDate(sum.lastTahsin.tanggal)} · Hal ${esc(sum.lastTahsin.halAwal)}–${esc(sum.lastTahsin.halAkhir)}` : 'Belum ada setoran'}</div>
        </div>` : `
        <div class="stat-box stat-emerald">
          <div class="stat-label">Hafalan Penuh</div>
          <div class="stat-value">${sum.pages} hal</div>
          <div class="stat-sub">${esc(sum.juzText)} (${sum.pctMushaf}%)</div>
          <div class="progress-track"><div class="progress-fill" style="width:${sum.pctMushaf}%"></div></div>
        </div>`) : ''}
        ${showStatHalaqah ? `<div class="stat-box stat-sky">
          <div class="stat-label">Halaqah</div>
          <div class="stat-value" style="font-size:14px">${esc(data.santri?.halaqah || sum.halaqahNames.join(', ') || '-')}</div>
          <div class="stat-sub">${esc(sum.ustadzNames.join(', ') || '-')}</div>
        </div>` : ''}
        ${showStatKehadiran ? `<div class="stat-box stat-sage">
          <div class="stat-label">Kehadiran</div>
          <div class="stat-value">${sum.pctHadir}%</div>
          <div class="stat-sub">${sum.hadirCount}/${sum.hadirTotal} sesi</div>
        </div>` : ''}
      </div>
    </div>

    ${showTahfidzDetail ? `
    <div class="card">
      <div class="detail-head">
        <button type="button" class="btn btn-sm btn-outline" onclick="closeTahfidzSub()" aria-label="Kembali ke Menu Tahfidz">${icon('arrowLeft', 15)}<span>Menu Tahfidz</span></button>
        ${programs.length ? `<span class="badge badge-info">${flatIcon('graduationCap', 15)}<span>Kelas ${esc(tahfidzProgramLabel(programs))}</span></span>` : ''}
      </div>
      <h2 class="card-title detail-title" style="margin-bottom:10px"><span class="card-ico tone-${TAHFIDZ_TONE[sub] || 'emerald'}">${flatIcon((SUBS.find((s) => s[0] === sub) || [])[2] || 'book', 22)}</span><span>${esc(TAHFIDZ_PLAIN[sub] || sub)}</span></h2>
      ${content}
      <button type="button" class="btn btn-outline btn-back-full" style="margin-top:14px" onclick="closeTahfidzSub()">${icon('arrowLeft', 15)}<span>Kembali ke Menu Tahfidz</span></button>
    </div>` : `
    <div class="card">
      <div class="card-header">
        <h2 class="card-title"><span class="card-ico card-ico-emerald">${flatIcon('bookOpen', 22)}</span><span>Menu Tahfidz</span></h2>
        ${programs.length
          ? `<span class="badge badge-info">${flatIcon('graduationCap', 15)}<span>Kelas ${esc(tahfidzProgramLabel(programs))}</span></span>`
          : `<span class="muted" style="font-size:12px">Ketuk untuk membuka</span>`}
      </div>
      <div class="menu-grid">
        ${SUBS.map(([k, _lbl, ico]) => menuTileHtml(`setTahfidzSub('${k}')`, ico, TAHFIDZ_PLAIN[k] || _lbl, TAHFIDZ_SUBCOUNT[k](sum, data), TAHFIDZ_TONE[k] || 'emerald', sub === k)).join('')}
      </div>
    </div>`}
  `;
}

const TAHFIDZ_PLAIN = {
  blok: 'Blok Hafalan', ziyadah: 'Ziyadah Hafalan', bacaan: 'Ziyadah Bacaan', tahsin: 'Tahsin',
  mutqin: "Tasmi' 1 Juz", murojaah: 'Murojaah Harian', kehadiran: 'Kehadiran', talim: 'Jurnal Talim',
  raport: 'Raport', catatan: 'Catatan Ustadz', profil: 'Profil Santri',
};
const TAHFIDZ_TONE = {
  blok: 'emerald', ziyadah: 'emerald', bacaan: 'sky', tahsin: 'sage', mutqin: 'amber',
  murojaah: 'violet', kehadiran: 'sky', talim: 'indigo', raport: 'amber', catatan: 'rose', profil: 'sky',
};
const TAHFIDZ_SUBCOUNT = {
  blok: (s) => `${s.pages} hal`,
  ziyadah: (s) => `${s.totalZiyadah}x setor`,
  bacaan: (s) => `${s.totalBacaan}x setor`,
  tahsin: (s) => `${s.totalTahsin}x setor`,
  mutqin: (s) => `${s.totalMutqin}x tasmi'`,
  murojaah: (s) => `${s.totalMurojaah}x setor`,
  kehadiran: (s) => `${s.hadirCount}/${s.hadirTotal} sesi`,
  talim: (s) => `${s.totalTalim}x kajian`,
  raport: (s) => (s.totalRaport ? `${s.totalRaport} raport` : 'Lihat nilai'),
  catatan: (_s, d) => `${(d.catatan || []).length} catatan`,
  profil: (s) => s.halaqahNames[0] || 'Detail anak',
};

function pernyataanSuratHTML(d, isi) {
  const p = d.profil || {}, s = d.santri || {};
  const nama   = (isi && isi.nama)   || '';
  const alamat = (isi && isi.alamat) || '';
  const ttd    = (isi && isi.ttd)    || '';
  const belum  = (d.tagihan || []).filter((r) => Number(r.sisa || 0) > 0);
  let total = 0;
  const baris = belum.map((r, i) => {
    const sisa = Number(r.sisa) || 0;
    total += sisa;
    const per  = r.per_angsur || [];
    const vol  = per.length;
    const noms = per.map((x) => Number(x.nominal) || 0).filter((n) => n > 0);
    const seragam = noms.length > 0 && noms.every((n) => Math.abs(n - noms[0]) < 1);
    const ket = r.rencana ? 'Bayar tunggal' : vol ? 'Angsur ' + vol + '\u00d7' : 'Belum ada rencana';
    return `
            <tr>
              <td class="num">${i + 1}</td>
              <td>${esc(r.label)}</td>
              <td class="num">Rp ${angkaKw(sisa)}</td>
              <td class="num">${vol || ''}</td>
              <td class="num">${vol ? (seragam ? 'Rp ' + angkaKw(noms[0]) : 'beragam') : ''}</td>
              <td class="num">${r.rencana ? 'Rp ' + angkaKw(sisa) : ''}</td>
              <td class="num">${r.rencana ? esc(tglLabel(r.rencana)) : ''}</td>
              <td class="ket">${esc(ket)}</td>
            </tr>`;
  }).join('');

  return `
    <article class="surat pn-surat" id="pn-body">
      <header class="surat-kop">
        <div class="surat-kop-logo">${p.logo ? `<img src="${esc(kartuImgSrc(p.logo))}" alt="Logo">` : esc((p.logo_teks || 'PP').toUpperCase().slice(0, 3))}</div>
        <div class="surat-kop-txt">
          <h2>${esc(p.nama_pesantren || 'Pesantren')}</h2>
          <p class="surat-lembaga">${esc(p.nama_lembaga || 'LEMBAGA SOSIAL, PENDIDIKAN DAN DAKWAH')}</p>
          <p>${p.alamat ? 'Sekretariat: ' + esc(p.alamat) : ''}</p>
          <p>${[p.web ? 'Web: ' + esc(p.web) : '', p.telp ? 'Telp/Hp: ' + esc(p.telp) : ''].filter(Boolean).join('. ')}</p>
        </div>
        <div class="surat-kop-spasi" aria-hidden="true"></div>
      </header>

      <p class="pn-judul">Surat Pernyataan Kesanggupan<br>Menyelesaikan Biaya Pendidikan</p>
      <p class="pn-bismillah">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</p>

      <div class="surat-isi">
        <p>Yang Bertanda tangan di bawah ini:</p>
        <div class="pn-baris"><span class="pn-k">Nama</span><span class="pn-c">:</span><span class="pn-v">${esc(nama)}</span></div>
        <div class="pn-baris"><span class="pn-k">Alamat</span><span class="pn-c">:</span><span class="pn-v">${esc(alamat)}</span></div>

        <p style="margin-top:16px">Orang Tua/ Wali dari Santri:</p>
        <div class="pn-baris"><span class="pn-k">Nama</span><span class="pn-c">:</span><span class="pn-v">${esc(s.nama || '')}</span></div>
        <div class="pn-baris"><span class="pn-k">NISN</span><span class="pn-c">:</span><span class="pn-v">${esc(s.nis || '')}</span></div>

        <p style="margin-top:16px">Dengan ini menyatakan sanggup untuk menyelesaikan seluruh biaya pendidikan di ${esc(p.nama_pesantren || 'pondok pesantren ini')} sebesar <strong>Rp ${angkaKw(total)}</strong> sesuai rincian pembayaran berikut:</p>

        ${baris ? `
        <table class="surat-tbl">
          <thead>
            <tr>
              <th rowspan="2">No</th>
              <th rowspan="2">Jenis Pembayaran</th>
              <th rowspan="2">Jumlah</th>
              <th colspan="2">Angsur setiap bulan</th>
              <th colspan="2">Kontan</th>
              <th rowspan="2">Keterangan</th>
            </tr>
            <tr>
              <th>Vol</th><th>@ Nominal</th><th>Jumlah</th><th>Tanggal</th>
            </tr>
          </thead>
          <tbody>${baris}</tbody>
          <tfoot>
            <tr>
              <td colspan="2" class="tot-label">Total</td>
              <td class="num tot-nilai">Rp ${angkaKw(total)}</td>
              <td colspan="5"></td>
            </tr>
          </tfoot>
        </table>` : `<p class="surat-kosong">Tidak ada tagihan yang belum lunas untuk santri ini.</p>`}

        <p>Demikian Surat Pernyataan Kesediaan ini saya buat dalam keadaan sadar tanpa tekanan dari pihak manapun.</p>
      </div>

      <footer class="pn-ttd">
        <div class="pn-ttd-kiri">
          <div class="pn-mengetahui">Mengetahui</div>
          <div class="pn-kol2">
            <div class="pn-kol">
              <div class="st-jab">Mudir</div>
              <div class="st-ttd-ruang st-ttd-cap">${p.cap ? `<img class="st-cap" src="${esc(kartuImgSrc(p.cap))}" alt="Cap Pesantren">` : ''}${p.ttd_mudir ? `<img src="${esc(kartuImgSrc(p.ttd_mudir))}" alt="TTD Mudir">` : ''}</div>
              <div class="st-nama">${esc(p.mudir || '-')}</div>
            </div>
            <div class="pn-kol">
              <div class="st-jab">Bendahara</div>
              <div class="st-ttd-ruang">${p.ttd_bendahara ? `<img src="${esc(kartuImgSrc(p.ttd_bendahara))}" alt="TTD Bendahara">` : ''}</div>
              <div class="st-nama">${esc(p.bendahara || '-')}</div>
            </div>
          </div>
        </div>
        <div class="pn-ttd-kanan">
          <div class="st-tgl">${esc(p.kota || 'Ngawen')}, ${esc(tglPanjang(d.hari_ini))}</div>
          <div class="st-kecil">yang membuat Pernyataan</div>
          <div class="st-ttd-ruang">${ttd ? `<img src="${esc(ttd)}" alt="Tanda Tangan">` : ''}</div>
          <div class="st-nama">${esc(nama)}</div>
        </div>
      </footer>
    </article>`;
}

let pnDraf = { sid: '', nama: '', alamat: '', ttd: '' };
let pnNow = { sid: '', nama: '', alamat: '', ttd: '' };

function barisKepulangan(r, kunci) {
  const id = esc(r.id);
  const tanpaAksi = !r.id;
  const tanpaTombol = tanpaAksi || !!kunci;
  const ada = !!(r.rencana || (r.angsur || []).length);
  const plan = r.rencana
    ? `<span class="chip">📅 Rencana ${esc(tglLabel(r.rencana))}</span>`
    : (r.angsur || []).length
      ? `<span class="chip">✂ Angsur ${r.angsur.length}×: ${(r.angsur || []).map((t) => esc(tglLabel(t))).join(' · ')}</span>${r.angsur_lewat ? ' <span class="badge badge-warn">⏱ Lewat batas</span>' : ''}`
      : tanpaAksi ? `<span class="chip">💳 Utang saldo Tagihan Lain</span>`
      : `<span class="chip">Belum ada rencana</span>`;
  const entri = (r.per_angsur && r.per_angsur.length) ? r.per_angsur
    : (r.angsur || []).map((t) => ({ tanggal: t, nominal: 0 }));
  const nE = entri.length;
  const sisaE = Number(r.sisa) || 0;
  const perE = nE ? Math.floor(sisaE / nE) : 0;
  const nilaiE = (i, nm) => (nm > 0 ? nm : (nE ? (i === nE - 1 ? Math.round(sisaE - perE * (nE - 1)) : perE) : ''));
  return `
    <div class="wali-kk-baris">
      <div class="wali-kk-info">
        <strong>${esc(r.label)}</strong>
        <span class="muted">${esc(fmtPeriode(r.periode))} · ${esc(r.jenis || '')} · sisa ${rp(sisaTampil(r))}</span>
        <span class="muted">Nominal ${rp(r.nominal)} · Dibayar ${rp(r.dibayar)}</span>
        <div class="wali-kk-plan">${plan}</div>
        <div class="kk-form" id="kk-f-rencana-${id}" hidden>
          <input class="input" type="date" data-inp-rencana="${id}" value="${esc(r.rencana || '')}">
          <span class="hint">Pilih tanggal, lalu simpan lewat tombol di bawah ↓</span>
        </div>
        ${r.angsur_able ? `
        <div class="kk-form kk-form-angsur" id="kk-f-angsur-${id}" hidden>
          <div class="flex" style="gap:6px;align-items:center;flex-wrap:wrap">
            <span class="muted" style="font-size:12px">Jumlah cicilan</span>
            <input class="input" type="number" min="1" max="36" value="${nE || 3}" data-jml="${id}" style="width:64px">
            <button type="button" class="btn btn-sm btn-outline" data-buat-tgl="${id}">Buat Tanggal</button>
          </div>
          <div class="kk-tgl-list" data-tgl-list="${id}">
            ${entri.map((a, i) => `
            <div class="kk-angsur-baris">
              <input class="input" type="date" data-atgl value="${esc(a.tanggal || '')}">
              <input class="input" type="number" min="1" step="any" data-anom value="${nilaiE(i, Number(a.nominal) || 0)}" placeholder="Nominal">
            </div>`).join('')}
          </div>
          <div class="kk-angsur-total muted" data-total="${id}"></div>
          <span class="hint" style="width:100%">Lengkapi tanggal + nominal (total = sisa), lalu simpan lewat tombol di bawah ↓</span>
        </div>` : ''}
      </div>
      <div class="wali-kk-aksi">
        ${tanpaTombol ? '' : `
        <button type="button" class="btn btn-sm btn-outline" data-toggle-rencana="${id}">📅 Rencana</button>
        ${r.angsur_able ? `<button type="button" class="btn btn-sm btn-outline" data-toggle-angsur="${id}">✂ Angsur</button>` : ''}
        ${ada ? `<button type="button" class="btn btn-sm btn-danger" data-hapus-plan="${id}">✕ Hapus</button>` : ''}`}
      </div>
    </div>`;
}

function pnBlokHtml(d) {
  const sid = String((d.santri || {}).id || '');
  const pakaiDraf = pnDraf.sid === sid;
  pnNow = {
    sid,
    nama: pakaiDraf ? pnDraf.nama : ((d.pernyataan && d.pernyataan.nama) || ''),
    alamat: pakaiDraf ? pnDraf.alamat : ((d.pernyataan && d.pernyataan.alamat) || ''),
    ttd: pakaiDraf ? pnDraf.ttd : '',
  };
  return `
        <div class="pn-blok">
          <div class="pn-blok-judul"><h3>✍️ Surat Pernyataan Kesanggupan</h3>
            <span class="muted">Tanda tangan Mudir, Bendahara &amp; stempel tercetak otomatis — surat dikirim ke WhatsApp wali</span></div>
          <div class="form-grid">
            <div class="field full"><label for="pn-nama">Nama Pembuat Pernyataan</label>
              <input class="input" id="pn-nama" maxlength="120" placeholder="Nama orang tua / wali" value="${escAttr(pnNow.nama)}"></div>
            <div class="field full"><label for="pn-alamat">Alamat Pembuat Pernyataan</label>
              <textarea class="input" id="pn-alamat" rows="2" maxlength="200" placeholder="Alamat lengkap">${esc(pnNow.alamat)}</textarea></div>
            <div class="field full"><label>Tanda Tangan</label>
              <div class="tt-box"><canvas id="pn-cv"></canvas></div>
              <div class="flex" style="gap:8px;margin-top:6px;align-items:center;flex-wrap:wrap">
                <button type="button" class="btn btn-sm btn-outline" id="pn-hapus">🗑 Hapus</button>
                <span class="hint">Gambar tanda tangan dengan jari atau mouse di kotak putih.</span>
              </div></div>
          </div>

          <button type="button" class="btn btn-block" id="pn-simpan" style="margin-top:12px">💾 Simpan Semua Rencana Bayar</button>
          <p class="hint" style="margin-top:6px">Satu tombol menyimpan rencana bayar seluruh tagihan di atas.</p>

          <div id="pn-preview" class="pn-gulir" style="margin-top:14px"></div>

          <button type="button" class="btn btn-block" id="pn-kirim" style="margin-top:12px">📄 Buat Surat &amp; Kirim ke WhatsApp</button>
          <p class="hint" style="margin-top:8px">${d.pernyataan
            ? `✅ Surat terakhir dibuat ${esc(tglLabel(String(d.pernyataan.dibuat || '').slice(0, 10)))} — <a href="${escAttr(d.pernyataan.gambar_url ? kartuImgSrc(d.pernyataan.gambar_url) : '')}" target="_blank" rel="noopener">lihat gambar surat</a>`
            : `Surat akan dikirim ke nomor WhatsApp wali${d.santri && d.santri.no_wa ? ' ' + esc(d.santri.no_wa) : ''}.`}</p>
        </div>`;
}

function suratKesanggupanHtml(data) {
  const pn = data.pernyataan && typeof data.pernyataan === 'object' ? data.pernyataan : null;
  const kes = data.kesanggupan && typeof data.kesanggupan === 'object' ? data.kesanggupan : null;
  const belumLunas = Number(data.sisa_total || 0) > 0 || Number(data.jumlah_belum || 0) > 0;
  let pnHtml = '';
  if (pn) {
    const wa = pn.wa && typeof pn.wa === 'object' ? pn.wa : null;
    const st = wa ? String(wa.status || '') : '';
    const stTxt = st === 'terkirim' ? 'Terkirim ke WhatsApp wali'
      : st === 'gagal' ? 'Gagal terkirim'
      : (st === 'antre' || st === 'proses') ? 'Dalam antrean kirim' : '';
    const stCls = st === 'terkirim' ? 'badge-ok' : st === 'gagal' ? 'badge-bad' : 'badge-warn';
    const pnUrl = pn.gambar_url ? kartuImgSrc(pn.gambar_url) : '';
    pnHtml = `
        <div class="surat-card">
          <div class="surat-head">
            ${icon('fileText', 16)}
            <strong>Surat Pernyataan Kesanggupan</strong>
            ${stTxt ? `<span class="badge ${stCls}">${esc(stTxt)}</span>` : ''}
          </div>
          <div class="surat-meta">
            ${pn.nama ? `Pembuat: <strong>${esc(pn.nama)}</strong>` : ''}
            ${pn.dibuat ? `${pn.nama ? ' &middot; ' : ''}dibuat <strong>${esc(tglPanjang(String(pn.dibuat).slice(0, 10)))}</strong>` : ''}
            ${pn.no_hp ? `<br>Nomor WhatsApp wali: ${esc(pn.no_hp)}` : ''}
          </div>
          ${pnUrl ? `
          <div class="surat-gambar">
            <img src="${escAttr(pnUrl)}" alt="Surat Pernyataan Kesanggupan" loading="lazy" onerror="this.parentElement.classList.add('gagal')">
            <p class="surat-gagal">Gambar surat gagal dimuat.</p>
            <a class="surat-buka" href="${escAttr(pnUrl)}" target="_blank" rel="noopener">${icon('eye', 14)}<span>Buka surat ukuran penuh</span></a>
          </div>` : `<div class="surat-meta">Gambar surat belum tersedia.</div>`}
        </div>`;
  } else if (belumLunas) {
    pnHtml = `
        <div class="alert alert-warn" style="margin:10px 0">${icon('fileText', 15)}<span><strong>Surat Pernyataan Kesanggupan belum dibuat</strong><br>Tagihan masih belum lunas — terbitkan suratnya dari Kartu Kepulangan agar bisa ditandatangani.</span></div>`;
  }
  const kesHtml = kes ? `
        <div class="alert alert-ok" style="margin:10px 0">${icon('shieldCheck', 15)}<span><strong>Surat kesanggupan</strong>${kes.batas ? ` &mdash; batas <strong>${esc(tglPanjang(kes.batas))}</strong>` : ''}${kes.dibuat ? ` &middot; diisi ${esc(tglPanjang(String(kes.dibuat).slice(0, 10)))}` : ''}${kes.catatan ? `<br>${esc(kes.catatan)}` : ''}</span></div>` : '';
  return pnHtml + kesHtml;
}

/* Rekening resmi pondok untuk transfer pembayaran (data statis).
   Logo diambil dari file SVG resmi masing-masing bank di assets/img/. */
const BANK_REKENING = [
  { kode: 'BSI', nama: 'Bank Syariah Indonesia', logo: 'assets/img/bank-bsi.svg', no: '7173210064', atasNama: 'PONDOK PESANTREN ASH SHIDDIQ' },
  { kode: 'BRI', nama: 'Bank Rakyat Indonesia', logo: 'assets/img/bank-bri.svg', no: '698001021890539', atasNama: 'PONDOK PESANTREN ASH SHIDDIQ' },
];

function rekeningBodyHtml() {
  return `
    <div class="card card-keuangan">
      <div class="card-header">
        <h2 class="card-title"><span class="card-ico card-ico-amber">${flatIcon('creditCard', 22)}</span><span>No. Rekening</span></h2>
      </div>
      <div class="alert alert-ok" style="margin-bottom:12px">
        ${icon('check', 16)}<span>Transfer pembayaran ke salah satu rekening resmi pondok di bawah ini, lalu serahkan bukti transfer kepada bendahara.</span>
      </div>
      <div class="rek-list">
        ${BANK_REKENING.map((b) => `
          <div class="rek-card">
            <div class="rek-head">
              <img class="rek-logo" src="${b.logo}" alt="Logo ${escAttr(b.kode)}" onerror="this.remove()" />
              <div class="rek-bank">
                <div class="rek-bank-name">${esc(b.nama)}</div>
                <span class="badge badge-info">${esc(b.kode)}</span>
              </div>
            </div>
            <div class="rek-body">
              <div class="rek-label">No. Rekening</div>
              <div class="rek-no">${esc(b.no)}</div>
              <div class="rek-an">A.n : ${esc(b.atasNama)}</div>
            </div>
            <button type="button" class="btn btn-sm btn-outline rek-copy" onclick="copyRekening('${escAttr(b.no)}', this)">
              ${icon('copy', 15)}<span>Salin No. Rekening</span>
            </button>
          </div>`).join('')}
      </div>
    </div>`;
}

function renderWaliKeuangan() {
  const ch = activeChild();
  if (!ch) return '';
  if (!featureOn('keuangan')) return `<div class="card">${renderEmpty('wallet', 'Menu Keuangan tidak aktif', 'Menu Keuangan sedang dinonaktifkan admin pondok. Silakan hubungi admin bila membutuhkan data ini.')}</div>`;
  if (!keuanganSubEnabled(state.keuSub)) return `
    <div class="card">${renderEmpty('wallet', 'Menu ini tidak aktif', 'Menu ini sedang dinonaktifkan admin pondok.')}</div>
    <button type="button" class="btn btn-outline btn-back-full" style="margin-bottom:14px" onclick="closeKeuSub()">${icon('arrowLeft', 15)}<span>Kembali ke Menu Keuangan</span></button>`;
  const sub = state.keuSub;
  const cacheKey = sub === 'mutasi' ? `mutasi:${state.keuAkun}` : (sub === 'riwayat' ? 'tagihan' : sub);
  const data = state.keuData[cacheKey];
  const errMsg = state.keuData[`err:${sub}`];

  const yearSelect = sub === 'rekening' ? '' : keuanganYearSelectHtml();

  let bodyHtml = '';
  if (sub === 'rekening') {
    bodyHtml = rekeningBodyHtml();
  } else if (errMsg) {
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
                <div style="font-weight:700;font-size:14px">${rp(sisaTampil(r))}</div>
                <span class="badge ${badgeCls}">${esc(r.status)}</span>
              </div>
            </div>`;
        }).join('') : renderEmpty('fileText', 'Belum ada tagihan', 'Tagihan aktif pada tahun ini akan tampil di sini.')}
      </div>`;
  } else if (sub === 'mutasi') {
    const rows = data.list || [];
    const akunLabel = { 'uang-saku': 'Uang Saku', 'tabungan': 'Tabungan', 'tagihan-lain': 'Tagihan Lain' }[state.keuAkun] || 'Mutasi Kas';
    bodyHtml = `
      <div class="card card-keuangan">
        <div class="card-header" style="margin-bottom:10px">
          <h2 class="card-title"><span class="card-ico card-ico-amber">${icon('wallet', 16)}</span><span>Mutasi ${esc(akunLabel)}</span></h2>
          <span class="badge badge-info">${esc(data.akun || akunLabel)}</span>
        </div>
        <div class="grid-3">
          <div class="stat-box stat-sky"><div class="stat-label">Saldo Awal</div><div class="stat-value ${Number(data.saldo_awal || 0) < 0 ? 'neg' : ''}">${rp(data.saldo_awal)}</div></div>
          <div class="stat-box stat-indigo"><div class="stat-label">Masuk / Keluar</div><div class="stat-value" style="font-size:14px"><span style="color:var(--success);font-weight:800">+${rp(data.total_masuk)}</span><br/><span class="neg">-${rp(data.total_keluar)}</span></div></div>
          <div class="stat-box stat-emerald"><div class="stat-label">Saldo Akhir</div><div class="stat-value ${Number(data.saldo_akhir || 0) < 0 ? 'neg' : ''}">${rp(data.saldo_akhir)}</div></div>
        </div>
      </div>
      <div class="card">
        ${rows.length ? `
        <div class="table-wrap">
          <table class="mutasi-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>No BKK</th>
                <th>Keterangan Transaksi</th>
                <th class="num">Masuk</th>
                <th class="num">Keluar</th>
                <th class="num">Saldo</th>
              </tr>
            </thead>
            <tbody>
              <tr class="mutasi-open">
                <td data-label="Tanggal">&mdash;</td>
                <td data-label="No BKK">&mdash;</td>
                <td data-label="Keterangan Transaksi">Saldo Awal</td>
                <td data-label="Masuk" class="num"><span class="muted">&mdash;</span></td>
                <td data-label="Keluar" class="num"><span class="muted">&mdash;</span></td>
                <td data-label="Saldo" class="num">${rp(data.saldo_awal)}</td>
              </tr>
              ${rows.map((r) => `
                <tr>
                  <td data-label="Tanggal">${fmtDate(r.tanggal)}</td>
                  <td data-label="No BKK">${esc(r.no_bkk || r.no_bkm || '-')}</td>
                  <td data-label="Keterangan Transaksi">${esc(r.keterangan || r.label_tagihan || r.akun || '-')}</td>
                  <td data-label="Masuk" class="num">${r.arah === 'masuk' ? `<span style="color:var(--success);font-weight:700">${rp(r.nominal)}</span>` : '<span class="muted">&mdash;</span>'}</td>
                  <td data-label="Keluar" class="num">${r.arah === 'keluar' ? `<span style="color:var(--danger);font-weight:700">${rp(r.nominal)}</span>` : '<span class="muted">&mdash;</span>'}</td>
                  <td data-label="Saldo" class="num">${rp(r.saldo)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : renderEmpty('wallet', 'Belum ada mutasi', 'Transaksi keluar atau masuk pada akun ini akan tampil di sini.')}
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
              <div style="font-weight:700;color:var(--success)">${rp(p.jumlah ?? p.nominal)}</div>
            </div>
          </div>`).join('') : renderEmpty('check', 'Belum ada riwayat pembayaran', 'Pembayaran yang telah diverifikasi bendahara akan tampil di sini.')}
      </div>`;
  } else if (sub === 'kepulangan') {
    const rows = data.tagihan || data.rows || [];
    const sKep = data.santri || {};
    const belum = rows.filter((r) => Number(r.sisa || 0) > 0);
    bodyHtml = `
      <div class="card card-kepulangan">
        <div class="kep-id">
          <span class="avatar-mono avatar-hero" aria-hidden="true">${esc(initials(sKep.nama || ch.nama_santri))}</span>
          <div style="min-width:0">
            <div class="card-title">${esc(sKep.nama || ch.nama_santri)}</div>
            <div class="muted" style="font-size:12px">NIS ${esc(sKep.nis || ch.nis || '-')} &middot; ${esc([sKep.kelas, sKep.asrama && sKep.asrama !== '-' ? 'Asrama ' + sKep.asrama : ''].filter(Boolean).join(' · ') || '-')}</div>
            <div class="muted" style="font-size:12px">${esc(data.profil?.nama_pesantren || '')}${data.profil?.tahun_ajaran ? ` &middot; TA ${esc(data.profil.tahun_ajaran)}` : ''} &middot; <span class="num">Batas kepulangan: ${esc(data.tanggal_kepulangan || 'Belum diatur')}</span></div>
          </div>
          <span class="badge ${data.boleh_unduh ? 'badge-ok' : (data.terkunci ? 'badge-bad' : 'badge-warn')} kep-badge">
            ${icon(data.lunas ? 'shieldCheck' : 'ticket', 13)}<span>${data.lunas ? 'LUNAS' : (data.boleh_unduh ? 'SIAP' : (data.terkunci ? 'TERKUNCI' : 'BELUM LENGKAP'))}</span>
          </span>
        </div>
        <div class="alert ${data.boleh_unduh ? 'alert-ok' : 'alert-warn'}" style="margin-bottom:12px">
          ${icon(data.boleh_unduh ? 'check' : 'alert', 16)}<span>${esc(data.alasan || '')}</span>
        </div>
        <div class="grid-3" style="margin-bottom:6px">
          <div class="stat-box stat-indigo"><div class="stat-label">Total Kewajiban</div><div class="stat-value">${rp(data.nominal_total || 0)}</div><div class="stat-sub">${data.jumlah_tagihan ?? rows.length} tagihan</div></div>
          <div class="stat-box stat-emerald"><div class="stat-label">Sudah Dibayar</div><div class="stat-value">${rp(data.dibayar_total || 0)}</div></div>
          <div class="stat-box ${(data.sisa_total || 0) > 0 ? 'stat-rose' : 'stat-emerald'}"><div class="stat-label">Sisa Pelunasan</div><div class="stat-value">${rp(data.sisa_total || 0)}</div><div class="stat-sub">${data.jumlah_belum ?? belum.length} tagihan belum lunas</div></div>
        </div>
        <div style="margin:12px 0 2px">
          ${data.boleh_unduh
            ? `<button type="button" class="btn" style="width:100%" onclick="openKartuModal()">${icon('download', 16)}<span>Lihat &amp; Unduh Kartu Kepulangan</span></button>`
            : `<button type="button" class="btn btn-outline" style="width:100%" disabled>${icon('lock', 15)}<span>Kartu dapat diunduh setelah rencana lengkap / lunas</span></button>`}
        </div>
        ${suratKesanggupanHtml(data)}
        ${belum.length ? `
        <div class="wali-rows">${belum.map((r) => barisKepulangan(r, data.terkunci)).join('')}</div>
        ${pnBlokHtml(data)}` : renderEmpty('shieldCheck', 'Semua tagihan lunas', 'Tidak ada sisa kewajiban untuk periode kepulangan ini.')}
        ${rows.length && !belum.length ? `<div class="muted" style="font-size:12px;text-align:center;margin-top:6px">Seluruh ${rows.length} tagihan tercatat lunas.</div>` : ''}
      </div>`;
  }

  // Sama seperti Tahfidz: klik tile -> isi submenu saja (grid hilang),
  // tombol kembali membawa ke grid menu lagi.
  const showKeuDetail = !!state.keuOpen;
  const keuCurrent = keuanganMenuItems().find(([msub, akun]) => sub === msub && (!akun || akun === state.keuAkun));
  const keuDetailTitle = keuCurrent ? keuCurrent[3] : 'Menu Keuangan';
  const keuDetailIco = keuCurrent ? keuCurrent[2] : 'wallet';
  const keuDetailTone = keuCurrent ? keuCurrent[5] : 'sky';

  return `
    ${showKeuDetail ? `
    <div class="card" style="padding:12px 16px">
      <div class="detail-head">
        <button type="button" class="btn btn-sm btn-outline" onclick="closeKeuSub()" aria-label="Kembali ke Menu Keuangan">${icon('arrowLeft', 15)}<span>Menu Keuangan</span></button>
        ${yearSelect}
      </div>
      <h2 class="card-title detail-title"><span class="card-ico tone-${keuDetailTone}">${flatIcon(keuDetailIco, 22)}</span><span>${esc(keuDetailTitle)}</span></h2>
    </div>
    ${bodyHtml}
    <button type="button" class="btn btn-outline btn-back-full" style="margin-bottom:14px" onclick="closeKeuSub()">${icon('arrowLeft', 15)}<span>Kembali ke Menu Keuangan</span></button>` : `
    ${keuanganMenuCardHtml()}`}
  `;
}

function escAttr(s) {
  return esc(s).replace(/"/g, '&quot;');
}

function renderWaliAkun() {
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const installSection = state.deferredPrompt
    ? `<button class="btn" style="width:100%;margin-bottom:14px" onclick="installPwa()">${icon('download', 16)}<span>Instal Aplikasi di HP</span></button>`
    : (isIos ? `<div class="alert alert-warn">${icon('download', 16)}<span>Untuk iPhone/iPad: ketuk tombol Bagikan (Share) di Safari lalu pilih <strong>Tambahkan ke Layar Utama</strong>.</span></div>` : '');

  const chAkun = activeChild();
  const kepAkun = state.keuData['kepulangan'] || null;
  const errAkun = state.keuData['err:kepulangan'];
  const suratAkun = !featureOn('keu_kepulangan') ? `<p class="muted" style="font-size:13px;margin:0">Surat kesanggupan sedang tidak aktif.</p>`
    : !chAkun ? ''
    : errAkun ? `<p class="muted" style="font-size:13px;margin:0">Surat kesanggupan gagal dimuat &mdash; buka tab Keuangan lalu muat ulang.</p>`
    : !kepAkun ? `<p class="muted" style="font-size:13px;margin:0">Memuat surat kesanggupan…</p>`
    : (suratKesanggupanHtml(kepAkun) || `<p class="muted" style="font-size:13px;margin:0">Belum ada surat kesanggupan untuk ${esc(chAkun.nama_santri)}.</p>`);

  return `
    ${renderNameAlert()}
    <div class="card card-akun">
      <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-sky">${icon('user', 16)}</span><span>Informasi Akun Wali</span></h2></div>
      <div class="list-item"><div class="list-main"><div class="muted" style="font-size:12px">Nama</div><div class="list-title">${esc(state.user.nama)}</div></div></div>
      <div class="list-item"><div class="list-main"><div class="muted" style="font-size:12px">Username / No. WA</div><div class="list-title num">${esc(state.user.username)}</div></div></div>
      <div class="list-item"><div class="list-main"><div class="muted" style="font-size:12px">Santri Terhubung (${state.children.length})</div>
        ${state.children.length ? state.children.map((c) => `<div class="list-title" style="margin-top:3px">${esc(c.nama_santri)} <span class="muted" style="font-weight:400;font-size:12px">· NIS ${esc(c.nis || '-')} · ${esc(c.kelas || '-')}</span></div>`).join('') : '<div class="list-title">-</div>'}
      </div></div>
      <button type="button" class="btn btn-outline" style="width:100%;margin-top:12px" onclick="openProfileModal()">${icon('pencil', 15)}<span>Edit Profil</span></button>
    </div>

    <div class="card">
      <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-amber">${icon('fileText', 16)}</span><span>Surat Kesanggupan</span></h2></div>
      ${suratAkun}
      ${chAkun && kepAkun ? `<button type="button" class="btn btn-outline" style="width:100%;margin-top:10px" onclick="goKeuanganSub('kepulangan')">${icon('ticket', 15)}<span>Buka Kartu Kepulangan</span></button>` : ''}
    </div>

    ${installSection}

    <div class="card">
      <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-amber">${icon('refresh', 16)}</span><span>Update Aplikasi</span></h2></div>
      ${state.updateReady ? `
      <div class="alert alert-warn" style="margin-bottom:12px">${icon('alert', 16)}<span><strong>Pembaruan tersedia.</strong> Ada perubahan pada aplikasi. Ketuk tombol Update untuk memuat versi terbaru (cache lama dibersihkan, sesi login tetap aman).</span></div>
      <button type="button" class="btn" style="width:100%" onclick="resetAppCache()">${icon('download', 16)}<span>Update Aplikasi</span></button>`
      : `<p class="muted" style="font-size:13px;margin:0 0 12px">Aplikasi sudah versi terbaru. Peringatan <strong>Update</strong> akan muncul otomatis di halaman ini setiap ada perubahan aplikasi.</p>
      <button type="button" class="btn btn-outline" style="width:100%" onclick="checkAppUpdate()">${icon('refresh', 16)}<span>Periksa Pembaruan</span></button>`}
    </div>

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

/* Panel toggle fitur frontend wali: perubahan langsung tersimpan per
   sakelar (PUT admin_settings {features:{...}}) dan langsung berlaku —
   wali melihatnya setelah memuat ulang aplikasi (tombol refresh di topbar
   juga menyegarkan daftar fitur), pratinjau admin pun mengikuti aturan
   yang sama. Sakelar anak dimatikan (disabled) bila modul induknya mati;
   nilai anaknya sendiri tidak berubah, jadi saat induk dihidupkan lagi
   anak kembali seperti sebelumnya. */
function renderSettingsFeaturesCard() {
  const groups = ['Modul Utama', 'Beranda', 'Menu Tahfidz', 'Menu Keuangan', 'Menu Monitoring'];
  const groupHtml = groups.map((g) => {
    const rows = WALI_FEATURES.filter((f) => f.group === g).map((f) => {
      const parentOff = f.parent ? !featureRawOn(f.parent) : false;
      const checked = featureRawOn(f.k);
      return `
        <div class="feat-row ${parentOff ? 'feat-row-off' : ''}">
          <div class="feat-txt">
            <strong>${esc(f.label)}</strong>
            ${f.desc ? `<span>${esc(f.desc)}</span>` : ''}
            ${parentOff ? `<span class="feat-parent-note">Ikut ${esc(WALI_FEATURE_LABEL[f.parent] || 'modul induk')} yang sedang nonaktif</span>` : ''}
          </div>
          <label class="switch">
            <input type="checkbox" data-feat="${escAttr(f.k)}" aria-label="${escAttr(f.label)}" ${checked ? 'checked' : ''} ${parentOff ? 'disabled' : ''} onchange="toggleWaliFeature('${escAttr(f.k)}', this.checked, this)" />
            <span class="switch-track" aria-hidden="true"></span>
          </label>
        </div>`;
    }).join('');
    return `<div class="feat-group"><h3 class="feat-group-title">${esc(g)}</h3>${rows}</div>`;
  }).join('');
  return `
    <div class="card card-akun">
      <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-emerald">${icon('layers', 16)}</span><span>Fitur yang Tampil di Frontend Wali</span></h2></div>
      <p class="muted" style="font-size:13px;margin:0 0 6px">Aktifkan atau nonaktifkan menu &amp; seksi yang dilihat wali. Perubahan langsung tersimpan dan berlaku begitu wali memuat ulang aplikasi. Fitur yang dimatikan juga <strong>ditolak servernya</strong> untuk akun wali — bukan sekadar disembunyikan. Tab <strong>Beranda</strong> dan <strong>Akun</strong> selalu tampil agar wali tidak terkunci dari aplikasi.</p>
      ${groupHtml}
    </div>`;
}

window.toggleWaliFeature = async (key, on, input) => {
  if (!on && (key === 'tahfidz' || key === 'keuangan')) {
    if (!confirm(`Nonaktifkan seluruh modul ${WALI_FEATURE_LABEL[key]} di frontend wali? Semua menu turunannya ikut hilang dan API-nya ditolak untuk wali.`)) {
      if (input) input.checked = true;
      return;
    }
  }
  try {
    const res = await apiFetch('admin_settings', { method: 'PUT', body: { features: { [key]: on } } });
    syncFeaturesFrom(res);
    toast(on ? `${WALI_FEATURE_LABEL[key]} diaktifkan di frontend wali.` : `${WALI_FEATURE_LABEL[key]} dinonaktifkan di frontend wali.`, 'ok');
    render();
  } catch (err) {
    toast(err.message, 'bad');
    if (input) input.checked = !on;
  }
};

/* Panel navigasi admin: menu dikelompokkan per urusan, bukan satu baris pil
   yang maknanya mirip-mirip. Di HP panel ini menjadi strip horizontal. */
const ADMIN_NAV_GROUPS = [
  { label: 'Kelola Santri', items: [
    ['sync', 'sync', 'Sinkronisasi Santri', 'Samakan data Tahfidzku & Keuangan'],
    ['wali', 'users', 'Akun Wali', 'Login wali & anak terhubung'],
  ] },
  { label: 'Program & Pantauan', items: [
    ['monitoring', 'target', 'Monitoring Santri', 'Program, tugas, dashboard & grafik'],
  ] },
  { label: 'Sistem', items: [
    ['settings', 'settings', 'Pengaturan', 'Fitur wali, tampilan & keamanan'],
  ] },
];
const ADMIN_PAGE_META = {
  sync: ['Sinkronisasi Santri', 'Cocokkan santri dari Tahfidzku & Keuangan berdasarkan NIS, lalu buat akun wali dari santri yang tercentang.'],
  wali: ['Akun Wali', 'Kelola login wali, kata sandi, dan anak yang terhubung ke tiap akun. Tombol Lihat membuka pratinjau tampilan wali untuk anak itu.'],
  monitoring: ['Monitoring Santri', 'Kelola program & master tugas. Pantau isian santri lewat dashboard, grafik, dan rekap di dalam detail program.'],
  settings: ['Pengaturan', 'Atur per seksi: fitur yang tampil untuk wali, tampilan portal, sertifikat, dan keamanan admin.'],
};
function adminNavBadge(id) {
  if (id === 'sync' && state.adminSync) {
    const n = (state.adminSync.matches || []).filter((r) => !r.already_linked).length;
    return n > 0 ? `<span class="badge badge-warn admin-nav-badge" title="Santri belum terhubung">${n}</span>` : '';
  }
  if (id === 'wali') return state.adminWaliList.length ? `<span class="badge badge-info admin-nav-badge">${state.adminWaliList.length}</span>` : '';
  if (id === 'monitoring') return state.mon?.programs?.length ? `<span class="badge badge-info admin-nav-badge">${state.mon.programs.length}</span>` : '';
  if (id === 'settings') return state.updateReady ? `<span class="badge badge-warn admin-nav-badge">Update</span>` : '';
  return '';
}
function renderAdminPanel() {
  return `
  <div class="admin-panel-title">${icon('layoutGrid', 17)}<span>Panel Admin</span></div>
  <div class="admin-panel-sub">Pilih urusan di bawah. Isinya satu halaman penuh di kanan.</div>
  ${ADMIN_NAV_GROUPS.map((g) => `
    <div class="admin-nav-group">
      <div class="admin-nav-group-label">${esc(g.label)}</div>
      ${g.items.map(([id, ico, label, desc]) => `
        <button type="button" class="admin-nav-item ${state.tab === id ? 'active' : ''}" aria-current="${state.tab === id ? 'page' : 'false'}" onclick="switchAdminTab('${id}')">
          <span class="admin-nav-ico">${icon(ico, 18)}</span>
          <span class="admin-nav-txt"><span class="admin-nav-label">${esc(label)}</span><span class="admin-nav-desc">${esc(desc)}</span></span>
          ${adminNavBadge(id)}
        </button>`).join('')}
    </div>`).join('')}
  ${state.updateReady ? `<div class="admin-panel-foot"><button type="button" class="btn btn-sm btn-block" onclick="resetAppCache()">${icon('download', 14)}<span>Update Aplikasi</span></button></div>` : ''}`;
}

function renderAdmin() {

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
  if (state.tab === 'monitoring') {
    body = typeof renderAdminMonitoring === 'function' ? renderAdminMonitoring() : '';
  } else if (state.tab === 'sync') {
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
          <div class="search-row">
            <div class="search-box">${icon('search', 16)}<input class="input" id="syncSearch" type="search" placeholder="Cari santri: nama, NIS, kelas, no. WA wali…" aria-label="Cari santri" oninput="filterAdminRows('sync', this.value)" /></div>
            <span class="muted" id="syncCount" style="font-size:12px;white-space:nowrap">${rows.length} santri</span>
          </div>
          <div class="filter-chips" role="tablist" aria-label="Filter status sinkronisasi">
            ${[
              ['semua', 'Semua', rows.length, ''],
              ['belum', 'Belum Terhubung', rows.filter((r) => !r.already_linked).length, 'warn'],
              ['terhubung', 'Sudah Terhubung', rows.filter((r) => r.already_linked).length, ''],
              ['belum-cocok', 'Belum Cocok di Keuangan', rows.filter((r) => !r.keuangan_santri_id).length, 'warn'],
              ['belum-wa', 'Belum Ada No. WA', rows.filter((r) => !r.no_wa_wali).length, 'warn'],
            ].map(([k, lbl, n, cls]) => `<button type="button" role="tab" aria-selected="${state.syncFilter === k}" data-sf="${k}" class="filter-chip ${cls} ${state.syncFilter === k ? 'active' : ''}" onclick="setSyncFilter('${k}')"><span>${lbl}</span><span class="fc-n">${n}</span></button>`).join('')}
          </div>
          <div class="table-wrap table-responsive">
            <table id="syncTable">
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
                  <tr data-hay="${escAttr(`${r.nis || ''} ${r.nama_santri || ''} ${r.kelas || ''} ${r.keuangan_nama || ''} ${r.no_wa_wali || ''}`.toLowerCase())}" data-linked="${r.already_linked ? '1' : '0'}" data-matched="${r.keuangan_santri_id ? '1' : '0'}" data-haswa="${r.no_wa_wali ? '1' : '0'}">
                    <td data-label="Pilih"><input type="checkbox" class="sync-cb" data-idx="${idx}" aria-label="Pilih ${esc(r.nama_santri)}" ${r.no_wa_wali ? 'checked' : ''} /></td>
                    <td data-label="NIS" class="num">${esc(r.nis || '-')}</td>
                    <td data-label="Santri"><div><strong>${esc(r.nama_santri)}</strong><div class="muted" style="font-size:11px">${esc(r.kelas)}</div></div></td>
                    <td data-label="Keuangan">${r.keuangan_santri_id ? `<span class="badge badge-ok">${esc(r.match_by.toUpperCase())}</span> ${esc(r.keuangan_nama)}` : '<span class="badge badge-warn">Belum cocok</span>'}</td>
                    <td data-label="No. WA"><input class="input sync-wa" data-idx="${idx}" style="min-height:34px;padding:5px 8px;font-size:12px;min-width:130px" value="${esc(r.no_wa_wali)}" placeholder="628..." /></td>
                    <td data-label="Status">${r.already_linked ? ((r.keuangan_linked ?? !!r.keuangan_santri_id) ? '<span class="badge badge-info">Terhubung</span>' : '<span class="badge badge-warn">Belum ke Keuangan</span>') : '<span class="badge badge-warn">Baru</span>'}</td>
                  </tr>`).join('') || '<tr><td colspan="6" class="empty">Tidak ada data santri.</td></tr>'}
                  <tr class="row-empty-msg" style="display:none"><td colspan="6" class="empty">Tidak ada santri yang cocok dengan pencarian.</td></tr>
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
        <div class="search-row">
          <div class="search-box">${icon('search', 16)}<input class="input" id="waliSearch" type="search" placeholder="Cari wali/santri: nama, NIS, username, no. WA…" aria-label="Cari akun wali" oninput="filterAdminRows('wali', this.value)" /></div>
          <span class="muted" id="waliCount" style="font-size:12px;white-space:nowrap">${state.adminWaliList.length} akun</span>
        </div>
        <div class="table-wrap table-responsive">
          <table id="waliTable">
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
                <tr data-hay="${escAttr(`${w.nama} ${w.username} ${w.no_wa || ''} ${(w.children || []).map((c) => `${c.nama_santri} ${c.nis || ''} ${c.kelas || ''}`).join(' ')}`.toLowerCase())}">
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
                <tr class="row-empty-msg" style="display:none"><td colspan="4" class="empty">Tidak ada akun wali yang cocok dengan pencarian.</td></tr>
            </tbody>
          </table>
        </div>
      </div>`;
  } else if (state.tab === 'settings') {
    const logoKustomAktif = String(state.settings.logo || '').trim() !== '';
    const sv = state.settingsView || 'fitur';
    const setTabs = `<div class="subtabs admin-subtabs" role="tablist" aria-label="Seksi pengaturan">
      ${[['fitur', 'layers', 'Fitur Wali'], ['tampilan', 'building', 'Tampilan Portal'], ['sertifikat', 'fileText', 'Sertifikat'], ['keamanan', 'lock', 'Keamanan & Update']].map(([k, ico, lbl]) => `<button type="button" role="tab" aria-selected="${sv === k}" class="subtab ${sv === k ? 'active' : ''}" onclick="switchSettingsView('${k}')">${icon(ico, 15)}<span>${lbl}</span></button>`).join('')}
    </div>`;
    body = setTabs + `
      <div ${sv === 'tampilan' ? '' : 'hidden'}>
      <div class="card card-akun">
        <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-sky">${icon('building', 16)}</span><span>Identitas Portal</span></h2></div>
        <form id="settings-form">
          <div class="field"><label for="set-nama">Nama Pesantren</label><input class="input" id="set-nama" value="${esc(state.settings.nama_pesantren)}" required /></div>
          <div class="field"><label for="set-sub">Subjudul</label><input class="input" id="set-sub" value="${esc(state.settings.subjudul)}" /></div>
          <button class="btn" type="submit">Simpan Pengaturan</button>
        </form>
      </div>
      </div>
      <div ${sv === 'sertifikat' ? '' : 'hidden'}>
      <div class="card card-akun">
        <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-emerald">${icon('fileText', 16)}</span><span>Sertifikat Monitoring</span></h2></div>
        <p class="muted" style="font-size:13px;margin:0 0 10px">Atur sertifikat penyelesaian program Monitoring: ambang capaian minimum, izin wali mengunduh sertifikat anaknya sendiri, dan penandatangan yang tampil pada sertifikat.</p>
        <form id="cert-settings-form">
          <div class="field"><label for="set-cert-min">Ambang Sertifikat (%)</label><input class="input" id="set-cert-min" type="number" min="0" max="100" step="1" value="${esc(state.settings.mon_cert_min_persen ?? '75')}" /><p class="muted" style="font-size:12px;margin:4px 0 0">Dihitung dari total seluruh tugas wajib harian selama program penuh (tanggal mulai s/d selesai), bukan hanya tugas sampai hari ini — jadi sertifikat tidak bisa lolos di awal program.</p></div>
          <div class="field"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="set-cert-wali" ${String(state.settings.mon_cert_wali_unduh ?? '1') !== '0' ? 'checked' : ''} /> Wali boleh mengunduh sertifikat anaknya sendiri</label><p class="muted" style="font-size:12px;margin:4px 0 0">Bila dimatikan, sertifikat hanya diterbitkan admin dari rekap Monitoring.</p></div>
          <div class="grid-2">
            <div class="field"><label for="set-cert-ttd-nama">Penandatangan (nama)</label><input class="input" id="set-cert-ttd-nama" maxlength="150" value="${esc(state.settings.mon_cert_penandatangan_nama)}" placeholder="Kosongkan bila tanpa tanda tangan" /></div>
            <div class="field"><label for="set-cert-ttd-jabatan">Jabatan Penandatangan</label><input class="input" id="set-cert-ttd-jabatan" maxlength="100" value="${esc(state.settings.mon_cert_penandatangan_jabatan)}" placeholder="Contoh: Pengasuh" /></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" type="submit">Simpan Setting Sertifikat</button>
            <button class="btn btn-outline" type="button" id="cert-preview-btn">${icon('fileText', 15)}<span>Pratinjau Sertifikat</span></button>
          </div>
          <p class="muted" style="font-size:12px;margin:8px 0 0">Pratinjau memakai isian form saat ini (boleh sebelum disimpan) dengan data contoh — nama santri, program, dan capaian di pratinjau bukan data asli.</p>
        </form>
      </div>
      </div>
      <div ${sv === 'fitur' ? '' : 'hidden'}>
      ${renderSettingsFeaturesCard()}
      </div>
      <div ${sv === 'tampilan' ? '' : 'hidden'}>
      <div class="card card-akun">
        <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-sky">${icon('image', 16)}</span><span>Logo &amp; Ikon Aplikasi</span></h2></div>
        <div class="logo-row">
          <figure class="logo-kind">
            <img class="logo-preview" src="${esc(logoUrl())}" alt="Logo login dan topbar" onerror="this.closest('figure').style.display='none'" />
            <figcaption>Logo login &amp; topbar</figcaption>
          </figure>
          <figure class="logo-kind">
            <img class="appicon-preview" src="${esc(appIconUrl(192))}" alt="Ikon aplikasi" onerror="this.closest('figure').style.display='none'" />
            <figcaption>Ikon aplikasi, favicon &amp; notifikasi</figcaption>
          </figure>
          <div class="logo-status">
            ${logoKustomAktif ? `<span class="badge badge-ok">${icon('check', 13)}<span>Logo kustom aktif</span></span>` : `<span class="badge badge-neutral">Memakai logo bawaan</span>`}
          </div>
        </div>
        <form id="logo-form">
          <div class="field">
            <label for="logo-file">File Logo (PNG, JPG, atau WebP — maks. 2 MB)</label>
            <input class="input" id="logo-file" type="file" accept="image/png,image/jpeg,image/webp" required />
          </div>
          <p class="muted" style="font-size:12px;margin:0 0 12px">Logo ini tampil di halaman <strong>login</strong> dan <strong>topbar aplikasi</strong>, menjadi <strong>favicon</strong> browser, serta <strong>ikon aplikasi</strong> saat Portal dipasang di HP (ikon yang sama dipakai Android untuk notifikasi bila kelak notifikasi diaktifkan). Untuk ikon aplikasi, logo <strong>persegi (kotak)</strong> paling baik hasilnya; logo melebar tetap bisa dipakai dan akan dimuat utuh di tengah ikon.</p>
          <div class="row-between" style="justify-content:flex-start">
            <button class="btn" type="submit" id="logo-submit">${icon('upload', 15)}<span>Upload &amp; Pakai Logo</span></button>
            ${logoKustomAktif ? `<button type="button" class="btn btn-outline" onclick="resetLogo()">${icon('refresh', 15)}<span>Pakai Logo Bawaan</span></button>` : ''}
          </div>
        </form>
      </div>
      </div>
      <div ${sv === 'keamanan' ? '' : 'hidden'}>
      <div class="card card-keuangan">
        <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-amber">${icon('lock', 16)}</span><span>Ganti Kata Sandi Admin</span></h2></div>
        <form id="pwd-form">
          ${passwordField('pwd-old', 'Kata Sandi Lama', 'required')}
          ${passwordField('pwd-new', 'Kata Sandi Baru (min. 6 karakter)', 'minlength="6" required')}
          <button class="btn" type="submit">Simpan Kata Sandi</button>
        </form>
      </div>
      <div class="card">
        <div class="card-header"><h2 class="card-title"><span class="card-ico card-ico-amber">${icon('refresh', 16)}</span><span>Update Aplikasi</span></h2></div>
        ${state.updateReady ? `
        <div class="alert alert-warn" style="margin-bottom:12px">${icon('alert', 16)}<span><strong>Pembaruan tersedia.</strong> Ada perubahan pada aplikasi. Ketuk Update untuk memuat versi terbaru (cache lama dibersihkan, sesi login tetap aman).</span></div>
        <button type="button" class="btn" onclick="resetAppCache()">${icon('download', 15)}<span>Update Aplikasi</span></button>`
        : `<p class="muted" style="font-size:13px;margin:0 0 12px">Aplikasi sudah versi terbaru. Peringatan <strong>Update</strong> akan muncul otomatis setiap ada perubahan aplikasi (rilis baru).</p>
        <button type="button" class="btn btn-outline" onclick="checkAppUpdate()">${icon('refresh', 15)}<span>Periksa Pembaruan</span></button>`}
      </div>
      </div>`;
  }

  const meta = ADMIN_PAGE_META[state.tab];
  const pageHead = meta ? `<div class="admin-page-head"><h2>${esc(meta[0])}</h2><p>${esc(meta[1])}</p></div>` : '';
  return warnBanner + `<div class="admin-layout">
    <aside class="admin-panel" aria-label="Menu admin">${renderAdminPanel()}</aside>
    <section class="admin-main">${pageHead}${body}</section>
  </div>`;
}

function renderBottomNav() {
  if (state.user?.role !== 'wali') return '';
  const items = [
    ['beranda', 'home', 'Beranda'],
    ['tahfidz', 'book', 'Tahfidz'],
    ['keuangan', 'landmark', 'Keuangan'],
    ['monitoring', 'target', 'Monitoring'],
    ['akun', 'user', 'Akun'],
  ].filter(([id]) => id === 'tahfidz' ? featureOn('tahfidz') : id === 'keuangan' ? featureOn('keuangan') : id === 'monitoring' ? featureOn('monitoring') : true);
  return `
    <nav class="bottom-nav" aria-label="Navigasi utama">
      ${items.map(([id, icoName, lbl]) => `
        <button class="nav-btn ${state.tab === id ? 'active' : ''}" onclick="switchWaliTab('${id}')">
          ${flatIcon(icoName, 24)}
          <span>${lbl}</span>
        </button>`).join('')}
    </nav>`;
}

function render() {
  applyAppIcons();
  document.body.classList.toggle('tab-keuangan', state.tab === 'keuangan' && state.user?.role === 'wali');
  const app = document.getElementById('app');
  if (!state.token || !state.user) {
    app.innerHTML = renderLogin();
    bindLoginEvents();
    return;
  }

  const isAdmin = state.user.role === 'admin';
  document.body.classList.toggle('is-admin', isAdmin);
  let main = '';
  if (isAdmin) {
    main = renderAdmin();
  } else {
    if (state.tab !== 'beranda') main = renderChildBar();
    if (state.tab === 'beranda') main += renderWaliBeranda();
    else if (state.tab === 'tahfidz') main += renderWaliTahfidz();
    else if (state.tab === 'keuangan') main += renderWaliKeuangan();
    else if (state.tab === 'monitoring') main += (typeof renderWaliMonitoring === 'function' ? renderWaliMonitoring() : '');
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

window.openProfileModal = () => {
  const { modal, close } = openDialog({
    title: 'Edit Profil Wali',
    small: true,
    bodyHtml: `
      <form id="profile-form">
        <div class="field">
          <label for="pf-nama">Nama Bapak / Ibu Wali</label>
          <input class="input" id="pf-nama" value="${escAttr(state.user.nama || '')}" maxlength="80" required autocomplete="name" />
        </div>
        <div class="field">
          <label for="pf-wa">Nomor HP / WhatsApp (username login)</label>
          <input class="input" id="pf-wa" value="${escAttr(state.user.no_wa || state.user.username || '')}" inputmode="tel" placeholder="Contoh: 081234567890" autocomplete="tel" />
        </div>
        ${passwordField('pf-pass', 'Kata Sandi Saat Ini (wajib bila mengganti nomor HP)', 'autocomplete="current-password"')}
        <p class="muted" style="font-size:12px;margin:0 0 14px">Nama &amp; nomor ini berlaku untuk <strong>semua anak</strong> yang terhubung ke akun Anda — cukup edit sekali. Data anak (nama, NIS, kelas) tidak berubah. <strong>Catatan:</strong> notifikasi WA otomatis dari server Tahfidz/Keuangan masih mengikuti nomor yang tercatat di sana sampai admin menyamakannya; nomor di sini adalah untuk login Portal.</p>
        <div class="row-between">
          <button type="button" class="btn btn-outline" id="pf-cancel">${icon('x', 15)}<span>Batal</span></button>
          <button type="submit" class="btn">${icon('check', 16)}<span>Simpan Profil</span></button>
        </div>
      </form>`,
  });
  modal.querySelector('#pf-cancel').onclick = close;
  modal.querySelector('#profile-form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = modal.querySelector('#profile-form button[type="submit"]');
    btn.disabled = true;
    try {
      const res = await apiFetch('profile', {
        body: {
          nama: modal.querySelector('#pf-nama').value.trim(),
          no_wa: modal.querySelector('#pf-wa').value.trim(),
          password: modal.querySelector('#pf-pass').value,
        },
      });
      if (res.user) state.user = { ...state.user, ...res.user };
      close();
      toast('Profil berhasil diperbarui.', 'ok');
      render();
    } catch (err) {
      toast(err.message, 'bad');
      btn.disabled = false;
    }
  };
};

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
        state.features = res.features || state.features;
        toast('Pengaturan disimpan.', 'ok');
        render();
      } catch (err) {
        toast(err.message, 'bad');
      }
    };
  }

  const certForm = document.getElementById('cert-settings-form');
  if (certForm) {
    certForm.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('admin_settings', {
          method: 'PUT',
          body: {
            mon_cert_min_persen: document.getElementById('set-cert-min').value,
            mon_cert_wali_unduh: document.getElementById('set-cert-wali').checked ? '1' : '0',
            mon_cert_penandatangan_nama: document.getElementById('set-cert-ttd-nama').value,
            mon_cert_penandatangan_jabatan: document.getElementById('set-cert-ttd-jabatan').value,
          },
        });
        state.settings = res.settings;
        toast('Setting sertifikat disimpan.', 'ok');
        render();
      } catch (err) {
        toast(err.message, 'bad');
      }
    };
  }

  /* Pratinjau sertifikat dari kartu setting: dialog yang sama dengan rekap (monCertDialog
     di monitoring.js), diisi data contoh + nilai form saat ini (termasuk yang belum disimpan). */
  const certPreviewBtn = document.getElementById('cert-preview-btn');
  if (certPreviewBtn) {
    certPreviewBtn.onclick = () => {
      if (typeof monCertDialog !== 'function') { toast('Modul Monitoring belum termuat. Muat ulang halaman lalu coba lagi.', 'bad'); return; }
      const val = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
      const ambangRaw = parseFloat(val('set-cert-min'));
      const ambang = Number.isNaN(ambangRaw) ? 75 : Math.max(0, Math.min(100, Math.round(ambangRaw)));
      monCertDialog({
        eligible: true,
        threshold: ambang,
        persen: 88,
        wajib_selesai: 26,
        wajib_diharapkan: 30,
        dari: '2026-02-18',
        sampai: '2026-03-19',
        program: { nama: 'Monitoring Ramadhan' },
        santri: { nama_santri: 'Muhammad Contoh', kelas: '7A', nis: '2026001' },
        nama_pesantren: val('set-nama') || state.settings.nama_pesantren || '',
        nomor: 'CERT/CONTOH/2026',
        tanggal_terbit: new Date().toISOString().slice(0, 10),
        penandatangan: { nama: val('set-cert-ttd-nama'), jabatan: val('set-cert-ttd-jabatan') },
      });
    };
  }

  const logoForm = document.getElementById('logo-form');
  if (logoForm) {
    logoForm.onsubmit = async (e) => {
      e.preventDefault();
      const input = document.getElementById('logo-file');
      const file = input && input.files && input.files[0];
      if (!file) return toast('Pilih file logo dulu.', 'bad');
      const btn = document.getElementById('logo-submit');
      const semula = btn ? btn.innerHTML : '';
      if (btn) { btn.disabled = true; btn.innerHTML = `<span>Mengunggah…</span>`; }
      try {
        const fd = new FormData();
        fd.append('logo', file);
        const res = await fetch(`${API_BASE}?action=admin_logo`, {
          method: 'POST',
          headers: state.token ? { Authorization: 'Bearer ' + state.token } : {},
          body: fd,
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 && data.code === 'session_expired') { logout(true); throw new Error(data.error || 'Sesi berakhir'); }
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        if (data.settings) state.settings = { ...state.settings, ...data.settings };
        applyAppIcons();
        toast(data.warning || 'Logo berhasil diperbarui di login, topbar, favicon & ikon aplikasi.');
        render();
      } catch (err) {
        toast(err.message, 'bad');
      } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = semula; }
      }
    };
  }

  bindKepulanganPn();
}

function bindKepulanganPn() {
  const kirimBtn = document.getElementById('pn-kirim');
  const d = state.keuData['kepulangan'];
  if (!kirimBtn || !d) return;
  const belum = (d.tagihan || d.rows || []).filter((r) => Number(r.sisa || 0) > 0);
  const ch = activeChild();

  const post = async (body) => {
    if (!ch) throw new Error('Santri belum terpilih');
    const res = await apiFetch('keuangan_kepulangan', {
      params: { child_id: ch.id, tahun: state.keuTahun },
      body,
    });
    state.keuData['kepulangan'] = res.kepulangan;
    return res.kepulangan;
  };

  const pnBox = document.getElementById('pn-preview');
  const simpanDraf = () => { pnDraf = { ...pnNow }; };
  const pnRender = () => {
    if (!pnBox) return;
    const nisn = ch ? String(ch.nis || '').trim() : '';
    pnBox.innerHTML = pernyataanSuratHTML(
      nisn ? { ...d, santri: { ...(d.santri || {}), nis: nisn } } : d,
      pnNow
    );
  };
  if (pnBox) pnRender();

  const pnNama = document.getElementById('pn-nama');
  const pnAlamat = document.getElementById('pn-alamat');
  if (pnNama) pnNama.oninput = () => { pnNow.nama = pnNama.value; simpanDraf(); pnRender(); };
  if (pnAlamat) pnAlamat.oninput = () => { pnNow.alamat = pnAlamat.value; simpanDraf(); pnRender(); };

  const pnCv = document.getElementById('pn-cv');
  if (pnCv) {
    const W = 560, H = 170, dpr = window.devicePixelRatio || 1;
    pnCv.width = W * dpr; pnCv.height = H * dpr;
    pnCv.style.width = '100%'; pnCv.style.height = 'auto'; pnCv.style.touchAction = 'none';
    const g = pnCv.getContext('2d');
    g.scale(dpr, dpr);
    g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#0f172a';
    if (pnNow.ttd) {
      const im = new Image();
      im.onload = () => { try { g.drawImage(im, 0, 0, W, H); } catch (e) {} };
      im.src = pnNow.ttd;
    }
    let menggambar = false, last = null;
    const posisi = (e) => {
      const r = pnCv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
    };
    const adaGoresan = () => {
      try {
        const dd = g.getImageData(0, 0, pnCv.width, pnCv.height).data;
        for (let i = 3; i < dd.length; i += 4) { if (dd[i] > 0) return true; }
      } catch (e) { return true; }
      return false;
    };
    const pnSimpanTtd = () => { pnNow.ttd = adaGoresan() ? pnCv.toDataURL('image/png') : ''; simpanDraf(); pnRender(); };
    pnCv.addEventListener('pointerdown', (e) => { menggambar = true; last = posisi(e); pnCv.setPointerCapture(e.pointerId); e.preventDefault(); });
    pnCv.addEventListener('pointermove', (e) => {
      if (!menggambar) return;
      const p = posisi(e);
      g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(p.x, p.y); g.stroke();
      last = p; e.preventDefault();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => pnCv.addEventListener(ev, () => {
      if (!menggambar) return;
      menggambar = false;
      pnSimpanTtd();
    }));
    const pnHapus = document.getElementById('pn-hapus');
    if (pnHapus) pnHapus.onclick = () => { g.clearRect(0, 0, W, H); pnSimpanTtd(); };
  }

  kirimBtn.onclick = async () => {
    const nama = String(pnNow.nama || '').trim();
    const alamat = String(pnNow.alamat || '').trim();
    if (!nama) return toast('Isi nama pembuat pernyataan', 'bad');
    if (!alamat) return toast('Isi alamat pembuat pernyataan', 'bad');
    if (!pnNow.ttd) return toast('Gambar tanda tangan dulu di kotak putih', 'bad');
    const semula = kirimBtn.innerHTML;
    kirimBtn.disabled = true;
    kirimBtn.innerHTML = `${icon('refresh', 16)}<span>Membuat surat…</span>`;
    try {
      pnRender();
      const jpg = await pnJpg();
      await post({ act: 'pernyataan', nama, alamat, ttd: pnNow.ttd, gambar: jpg });
      toast('Surat pernyataan dikirim ke WhatsApp wali', 'ok');
      render();
    } catch (err) {
      toast(err.message, 'bad');
      kirimBtn.disabled = false;
      kirimBtn.innerHTML = semula;
    }
  };

  const pnSimpan = document.getElementById('pn-simpan');
  if (pnSimpan) pnSimpan.onclick = async () => {
    const rencana = [], angsur = [], lewat = [];
    belum.forEach((r) => {
      const id = r.id;
      if (!id) return;
      const fr = document.getElementById(`kk-f-rencana-${id}`);
      if (fr && !fr.hidden) {
        const inp = document.querySelector(`[data-inp-rencana="${id}"]`);
        if (inp && inp.value) rencana.push({ id, tanggal: inp.value });
        return;
      }
      const fa = document.getElementById(`kk-f-angsur-${id}`);
      if (!fa || fa.hidden) return;
      const baris = barisAngsur(id).filter((x) => x.tanggal);
      if (!baris.length) return;
      const total = baris.reduce((a, x) => a + (Number(x.nominal) || 0), 0);
      const sisaR = Number(r.sisa) || 0;
      if (baris.some((x) => !(Number(x.nominal) > 0)) || Math.abs(total - sisaR) > 0.5) {
        lewat.push(r.label); return;
      }
      angsur.push({ id, angsur: baris });
    });
    if (lewat.length) return toast('Lengkapi dulu tanggal & nominal (total = sisa): ' + lewat.join(', '), 'bad');
    if (!rencana.length && !angsur.length) return toast('Belum ada tanggal rencana bayar yang diisi', 'bad');
    pnSimpan.disabled = true;
    try {
      await post({ act: 'rencana-semua', rencana, angsur });
      toast(`Rencana bayar ${rencana.length + angsur.length} tagihan tersimpan`, 'ok');
      render();
    } catch (err) {
      toast(err.message, 'bad');
      pnSimpan.disabled = false;
    }
  };

  const barisAngsur = (id) => [...document.querySelectorAll(`[data-tgl-list="${id}"] .kk-angsur-baris`)].map((row) => ({
    tanggal: (row.querySelector('[data-atgl]') || {}).value || '',
    nominal: Number((row.querySelector('[data-anom]') || {}).value || 0),
  }));
  const updTotalAngsur = (id) => {
    const box = document.querySelector(`[data-total="${id}"]`);
    if (!box) return;
    const r = belum.find((x) => String(x.id) === String(id));
    const sisaR = r ? Number(r.sisa) || 0 : 0;
    const baris = barisAngsur(id);
    if (!baris.length) { box.textContent = ''; return; }
    const total = baris.reduce((a, x) => a + (x.nominal > 0 ? x.nominal : 0), 0);
    const pas = Math.abs(total - sisaR) <= 0.5;
    box.innerHTML = `Total <strong>${rp(total)}</strong> / sisa ${rp(sisaR)} ${pas ? '&#10004;' : '&mdash; nominal harus pas dengan sisa'}`;
    box.classList.toggle('neg', !pas);
  };
  const pasangInputAngsur = (id) => {
    document.querySelectorAll(`[data-tgl-list="${id}"] input`).forEach((inp) => { inp.oninput = () => updTotalAngsur(id); });
  };

  document.querySelectorAll('[data-toggle-rencana]').forEach((b) => {
    b.onclick = () => {
      const id = b.getAttribute('data-toggle-rencana');
      const f = document.getElementById('kk-f-rencana-' + id);
      const fa = document.getElementById('kk-f-angsur-' + id);
      if (fa) fa.hidden = true;
      if (f) f.hidden = !f.hidden;
    };
  });
  document.querySelectorAll('[data-toggle-angsur]').forEach((b) => {
    b.onclick = () => {
      const id = b.getAttribute('data-toggle-angsur');
      const f = document.getElementById('kk-f-angsur-' + id);
      const fr = document.getElementById('kk-f-rencana-' + id);
      if (fr) fr.hidden = true;
      if (!f) return;
      f.hidden = !f.hidden;
      if (!f.hidden) { pasangInputAngsur(id); updTotalAngsur(id); }
    };
  });
  document.querySelectorAll('[data-buat-tgl]').forEach((b) => {
    b.onclick = () => {
      const id = b.getAttribute('data-buat-tgl');
      const n = Math.min(36, Math.max(1, Number((document.querySelector(`[data-jml="${id}"]`) || {}).value) || 3));
      const r = belum.find((x) => String(x.id) === String(id));
      const sisaR = r ? Number(r.sisa) || 0 : 0;
      const per = Math.floor(sisaR / n);
      const list = document.querySelector(`[data-tgl-list="${id}"]`);
      if (!list) return;
      list.innerHTML = Array.from({ length: n }, (_, i) => {
        const nm = i === n - 1 ? Math.round(sisaR - per * (n - 1)) : per;
        return `<div class="kk-angsur-baris"><input class="input" type="date" data-atgl>` +
          `<input class="input" type="number" min="1" step="any" data-anom value="${nm > 0 ? nm : ''}" placeholder="Nominal"></div>`;
      }).join('');
      pasangInputAngsur(id);
      updTotalAngsur(id);
    };
  });
  document.querySelectorAll('[data-hapus-plan]').forEach((b) => {
    b.onclick = () => hapusPlanKepulangan(b.getAttribute('data-hapus-plan'));
  });
}

async function pnJpg() {
  const el = document.getElementById('pn-body');
  if (!el) throw new Error('Pratinjau surat belum ada');
  if (typeof html2canvas !== 'function') throw new Error('Renderer gambar belum siap — muat ulang aplikasi lalu coba lagi');
  await Promise.all([...el.querySelectorAll('img')].map((img) => (img.complete && img.naturalWidth) ? Promise.resolve() : new Promise((res) => {
    img.addEventListener('load', res, { once: true });
    img.addEventListener('error', res, { once: true });
    setTimeout(res, 4000);
  })));
  const canvas = await html2canvas(el, { backgroundColor: '#ffffff', scale: 2, useCORS: true, logging: false });
  return canvas.toDataURL('image/jpeg', 0.9);
}

window.resetLogo = async () => {
  if (!confirm('Kembalikan ke logo bawaan? Logo kustom akan dihapus dari login, topbar, favicon & ikon aplikasi.')) return;
  try {
    const res = await apiFetch('admin_logo_reset', { body: {} });
    if (res.settings) state.settings = { ...state.settings, ...res.settings };
    applyAppIcons();
    toast('Logo bawaan dipakai lagi.', 'ok');
    render();
  } catch (err) {
    toast(err.message, 'bad');
  }
};

window.switchWaliTab = (tab) => {
  if (state.user?.role === 'admin' && state.previewChild) return;
  if (tab === 'tahfidz' && !featureOn('tahfidz')) return featureOffToast('tahfidz');
  if (tab === 'keuangan' && !featureOn('keuangan')) return featureOffToast('keuangan');
  if (tab === 'monitoring' && !featureOn('monitoring')) return featureOffToast('monitoring');
  state.tab = tab;
  // Menu Tahfidz/Keuangan di navigasi bawah adalah tombol ke daftar submenu:
  // selalu mendarat di grid submenu (bukan isi submenu yang terakhir dibuka).
  // Tile di grid itulah yang membuka isi submenu; pintasan langsung dari
  // Beranda (goTahfidzSub/goKeuanganSub) tidak lewat sini, jadi tetap
  // bisa langsung masuk ke isi submenu yang dimaksud.
  if (tab === 'tahfidz') state.tahfidzOpen = false;
  if (tab === 'keuangan') state.keuOpen = false;
  render();
  if (tab === 'beranda' && !state.overviewData) loadOverview();
  if (tab === 'tahfidz' && !state.tahfidzData) loadTahfidz();
  if (tab === 'keuangan' && !state.keuData[state.keuSub === 'mutasi' ? `mutasi:${state.keuAkun}` : (state.keuSub === 'riwayat' ? 'tagihan' : state.keuSub)]) {
    loadKeuangan();
  }
  if (tab === 'akun' && !state.keuData['kepulangan']) loadKeuangan('kepulangan');
  if (tab === 'monitoring' && typeof loadMonMy === 'function') loadMonMy();
};

window.setTahfidzSub = (sub) => {
  if (!tahfidzSubEnabled(sub)) return featureOffToast(TAHFIDZ_PORTAL_FEAT[sub] || 'tahfidz');
  state.tahfidzSub = sub;
  state.tahfidzOpen = true; // klik tile -> masuk ke isinya, grid submenu hilang
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.closeTahfidzSub = () => {
  state.tahfidzOpen = false; // kembali ke grid Menu Tahfidz
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.goTahfidzSub = (sub) => {
  if (!tahfidzSubEnabled(sub)) return featureOffToast(TAHFIDZ_PORTAL_FEAT[sub] || 'tahfidz');
  state.tahfidzSub = sub;
  state.tahfidzOpen = true;
  if (state.user?.role === 'admin' && state.previewChild) { render(); return; }
  state.tab = 'tahfidz';
  render();
  if (!state.tahfidzData) loadTahfidz();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.closeKeuSub = () => {
  state.keuOpen = false; // kembali ke grid Menu Keuangan
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.goKeuanganSub = (sub, akun = '') => {
  if (!keuanganSubEnabled(sub, akun || undefined)) {
    const keyBySub = { tagihan: 'keu_tagihan', riwayat: 'keu_riwayat', rekening: 'keu_rekening', kepulangan: 'keu_kepulangan', mutasi: ({ 'uang-saku': 'keu_mutasi_uang_saku', 'tabungan': 'keu_mutasi_tabungan', 'tagihan-lain': 'keu_mutasi_tagihan_lain' })[akun || state.keuAkun] || 'keu_mutasi_uang_saku' };
    return featureOffToast(keyBySub[sub] || 'keuangan');
  }
  state.keuSub = sub;
  state.keuOpen = true; // klik tile -> masuk ke isinya, grid submenu hilang
  if (akun) state.keuAkun = akun;
  const inPreview = state.user?.role === 'admin' && state.previewChild;
  if (!inPreview) state.tab = 'keuangan';
  render();
  loadKeuangan(sub);
  if (!inPreview) window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.toggleSaldo = () => {
  state.saldoVisible = !state.saldoVisible;
  render();
};

/* Salin nomor rekening ke clipboard (navigator.clipboard, fallback textarea). */
window.copyRekening = async (no, btn) => {
  const teks = String(no || '').trim();
  if (!teks) return;
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(teks);
      ok = true;
    }
  } catch (e) { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = teks;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { ok = false; }
  }
  if (ok) {
    if (btn) {
      const asli = btn.innerHTML;
      btn.innerHTML = `${icon('check', 15)}<span>Tersalin!</span>`;
      setTimeout(() => { if (btn.isConnected) btn.innerHTML = asli; }, 1600);
    }
    toast(`Nomor rekening ${teks} berhasil disalin.`, 'ok');
  } else {
    toast(`Gagal menyalin. Silakan salin manual: ${teks}`, 'bad');
  }
};

/* Bersihkan Cache Storage + service worker lama, lalu muat ulang dengan
   parameter versi baru. Token sesi (localStorage) sengaja TIDAK dihapus. */
window.resetAppCache = async () => {
  // Peringatan sebelum cache dibersihkan & aplikasi dimuat ulang.
  if (!confirm('Update aplikasi akan membersihkan cache lama lalu memuat ulang halaman. Sesi login Anda tetap aman. Lanjutkan?')) return;
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (e) {}
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch (e) {}
  toast('Pembaruan diterapkan — memuat ulang aplikasi…', 'ok');
  const u = new URL(location.href);
  u.searchParams.set('_v', String(Date.now()));
  setTimeout(() => location.replace(u.toString()), 350);
};

/* Periksa pembaruan manual dari kartu Update (tab Akun / panel Admin). */
window.checkAppUpdate = async () => {
  const reg = state.swReg;
  if (!reg || !('serviceWorker' in navigator)) {
    toast('Pemeriksaan pembaruan tidak tersedia di peramban ini.', 'bad');
    return;
  }
  try {
    await reg.update();
    if (state.updateReady) toast('Pembaruan tersedia — ketuk tombol Update.', 'ok');
    else toast('Aplikasi sudah versi terbaru.', 'ok');
  } catch (e) {
    toast('Gagal memeriksa pembaruan. Coba lagi nanti.', 'bad');
  }
};
window.setKeuSub = (sub) => {
  if (!keuanganSubEnabled(sub)) return featureOffToast({ tagihan: 'keu_tagihan', riwayat: 'keu_riwayat', rekening: 'keu_rekening', kepulangan: 'keu_kepulangan' }[sub] || 'keuangan');
  state.keuSub = sub; state.keuOpen = true; render(); loadKeuangan(sub);
};
window.setKeuAkun = (akun) => {
  if (!keuanganSubEnabled('mutasi', akun)) return featureOffToast(({ 'uang-saku': 'keu_mutasi_uang_saku', 'tabungan': 'keu_mutasi_tabungan', 'tagihan-lain': 'keu_mutasi_tagihan_lain' })[akun] || 'keu_mutasi_uang_saku');
  state.keuAkun = akun; state.keuOpen = true; render(); loadKeuangan('mutasi');
};
window.changeKeuYear = (yr) => { state.keuTahun = yr; state.keuData = {}; loadKeuangan(); };
window.selectChild = selectChild;

window.refreshCurrent = () => {
  if (state.user?.role === 'admin') {
    if (state.tab === 'sync') loadAdminSync();
    else if (state.tab === 'wali') loadAdminWali();
    else if (state.tab === 'preview') { loadOverview(); loadTahfidz(); loadKeuangan(); }
    return;
  }
  // Segarkan dulu daftar fitur dari server: toggle admin yang baru diubah
  // langsung berlaku lewat tombol refresh ini, tanpa harus login ulang.
  const muatUlang = () => {
    state.overviewData = null;
    state.tahfidzData = null;
    state.keuData = {};
    render();
    if (state.tab === 'beranda') loadOverview();
    else if (state.tab === 'tahfidz') loadTahfidz();
    else if (state.tab === 'keuangan') loadKeuangan();
    else if (state.tab === 'monitoring' && typeof loadMonMy === 'function') loadMonMy();
    else if (state.tab === 'akun') loadKeuangan('kepulangan');
  };
  apiFetch('me').then((me) => {
    state.user = me.user;
    state.settings = me.settings || state.settings;
    state.features = me.features || state.features;
    if (state.tab === 'tahfidz' && !featureOn('tahfidz')) state.tab = 'beranda';
    if (state.tab === 'keuangan' && !featureOn('keuangan')) state.tab = 'beranda';
    if (state.tab === 'monitoring' && !featureOn('monitoring')) state.tab = 'beranda';
    muatUlang();
  }).catch(muatUlang);
};

window.switchAdminTab = (t) => {
  state.tab = t;
  state.previewChild = null;
  render();
  window.scrollTo({ top: 0 });
  if (t === 'sync' && !state.adminSync) loadAdminSync();
  if (t === 'wali') loadAdminWali();
  if (t === 'monitoring' && typeof loadAdminMon === 'function') loadAdminMon();
};

window.switchSettingsView = (v) => { state.settingsView = v; render(); };

window.previewChildPortal = async (childObj) => {
  state.previewChild = childObj;
  state.tab = 'preview';
  state.tahfidzOpen = false;
  state.keuOpen = false;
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

/* Pencarian admin: saring baris tabel langsung di DOM (tanpa render ulang,
   fokus ketik tetap) berdasarkan data-hay tiap baris. Untuk Sinkronisasi,
   hasil pencarian digabung dengan filter status (chip). */
window.filterAdminRows = (kind, q) => {
  if (kind === 'sync') { applySyncFilter(); return; }
  const tbl = document.querySelector('#waliTable');
  if (!tbl) return;
  const query = String(q || '').trim().toLowerCase();
  let visible = 0;
  let total = 0;
  tbl.querySelectorAll('tbody tr[data-hay]').forEach((tr) => {
    total++;
    const show = !query || (tr.dataset.hay || '').includes(query);
    tr.style.display = show ? '' : 'none';
    if (show) visible++;
  });
  const msg = tbl.querySelector('tbody tr.row-empty-msg');
  if (msg) msg.style.display = (query && visible === 0 && total > 0) ? '' : 'none';
  const cnt = document.getElementById('waliCount');
  if (cnt) cnt.textContent = query ? `${visible} dari ${total} tampil` : `${total} akun`;
};

window.setSyncFilter = (f) => {
  state.syncFilter = f;
  document.querySelectorAll('.filter-chip').forEach((chip) => {
    const on = chip.dataset.sf === f;
    chip.classList.toggle('active', on);
    chip.setAttribute('aria-selected', String(on));
  });
  applySyncFilter();
};

function applySyncFilter() {
  const tbl = document.querySelector('#syncTable');
  if (!tbl) return;
  const query = String(document.getElementById('syncSearch')?.value || '').trim().toLowerCase();
  const f = state.syncFilter || 'semua';
  const passStatus = (tr) => {
    if (f === 'belum') return tr.dataset.linked !== '1';
    if (f === 'terhubung') return tr.dataset.linked === '1';
    if (f === 'belum-cocok') return tr.dataset.matched !== '1';
    if (f === 'belum-wa') return tr.dataset.haswa !== '1';
    return true;
  };
  let visible = 0;
  let total = 0;
  tbl.querySelectorAll('tbody tr[data-hay]').forEach((tr) => {
    total++;
    const show = (!query || (tr.dataset.hay || '').includes(query)) && passStatus(tr);
    tr.style.display = show ? '' : 'none';
    if (show) visible++;
  });
  const msg = tbl.querySelector('tbody tr.row-empty-msg');
  const anyFilter = query !== '' || f !== 'semua';
  if (msg) msg.style.display = (anyFilter && visible === 0 && total > 0) ? '' : 'none';
  const cnt = document.getElementById('syncCount');
  if (cnt) cnt.textContent = anyFilter ? `${visible} dari ${total} tampil` : `${total} santri`;
}

function rowVisible(el) {
  const tr = el.closest('tr');
  return !tr || tr.style.display !== 'none';
}

window.toggleAllSync = (checked) => {
  document.querySelectorAll('.sync-cb').forEach((cb) => { if (rowVisible(cb)) cb.checked = checked; });
};

window.runAutoSync = async () => {
  const matches = state.adminSync?.matches || [];
  const items = [];
  document.querySelectorAll('.sync-cb:checked').forEach((cb) => {
    if (!rowVisible(cb)) return;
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

window.hapusPlanKepulangan = async (tagihanId) => {
  const kep = state.keuData['kepulangan'];
  const row = ((kep?.tagihan || kep?.rows) || []).find((r) => String(r.id) === String(tagihanId));
  const ch = activeChild();
  if (!row || !ch) return;
  const act = row.rencana ? 'hapus-rencana' : 'hapus-angsur';
  if (!confirm(`Hapus ${row.rencana ? 'rencana bayar' : 'angsuran'} untuk tagihan "${row.label}"?`)) return;
  try {
    const res = await apiFetch('keuangan_kepulangan', {
      params: { child_id: ch.id, tahun: state.keuTahun },
      body: { act, tagihan_id: tagihanId },
    });
    state.keuData['kepulangan'] = res.kepulangan;
    toast('Rencana/angsuran dihapus.', 'ok');
    render();
  } catch (err) {
    toast(err.message, 'bad');
  }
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
