/**
 * Uji render UI admin (panel + seksi Pengaturan/Monitoring + tab detail program)
 * tanpa browser: app.js & monitoring.js dimuat di VM dengan DOM stub.
 * Jalankan: node tests/admin_render_test.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function makeEl() {
  return {
    innerHTML: '', textContent: '', value: '', style: {}, dataset: {},
    classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    setAttribute() {}, getAttribute: () => null, addEventListener() {}, appendChild() {}, remove() {},
    querySelector: () => makeEl(), querySelectorAll: () => [],
    closest: () => null, focus() {}, click() {}, reset() {}, scrollIntoView() {},
  };
}
const appEl = makeEl();
const sandbox = {
  console, setTimeout, setInterval, clearTimeout, clearInterval, URL, URLSearchParams, Blob, FormData,
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  navigator: { userAgent: 'node-test' },
  location: { href: 'http://127.0.0.1/', search: '', pathname: '/' },
  document: {
    getElementById: (id) => (id === 'app' ? appEl : makeEl()),
    querySelector: () => makeEl(), querySelectorAll: () => [],
    addEventListener() {}, createElement: () => makeEl(),
    body: makeEl(), head: makeEl(), documentElement: makeEl(),
  },
  fetch: async () => { throw new Error('network disabled in test'); },
  alert() {}, confirm: () => true, prompt: () => null,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.__appEl = appEl;
sandbox.scrollTo = () => {};
sandbox.addEventListener = () => {};
vm.createContext(sandbox);

const jsDir = path.join(__dirname, '..', 'assets', 'js');
for (const f of ['app.js', 'monitoring.js']) {
  vm.runInContext(fs.readFileSync(path.join(jsDir, f), 'utf8'), sandbox, { filename: f });
}

const inner = `
let __ok = 0, __fail = 0;
function check(name, cond, extra) {
  if (cond) { __ok++; console.log('  OK   ' + name); }
  else { __fail++; console.log('  GAGAL ' + name + (extra ? ' :: ' + extra : '')); }
}
state.user = { id: 'adm1', role: 'admin', username: 'admin', nama: 'Admin' };
state.token = 'dummy';
state.adminWaliList = [];
state.adminSync = {
  tahfidz_status: { ok: true, count: 3 }, keuangan_status: { ok: true, count: 2 },
  matches: [{ nis: '1', nama_santri: 'Santri Uji', kelas: '7A', keuangan_santri_id: 'k1', keuangan_nama: 'Santri Uji', match_by: 'nis', no_wa_wali: '62812', already_linked: false }],
};
state.mon.programs = [{ id: 'prg1', nama: 'Program Uji', tanggal_mulai: '2026-01-01', tanggal_selesai: '2026-01-31', status: 'aktif', jumlah_tugas: 1, jumlah_santri: 2 }];
state.mon.masters = [{ id: 'msk1', nama: 'Salat Subuh', kategori: 'ibadah_wajib', jenis_input: 'checkbox', aktif: 1 }];
state.mon.tasks = [{ id: 'pt1', program_id: 'prg1', task_master_id: 'msk1', nama: 'Salat Subuh', kategori: 'ibadah_wajib', aktif: 1, jadwal: { frekuensi: 'harian', target: null, wajib: 1 } }];
state.mon.enroll = [
  { santri_key: 'k1', nis: '111', nama_santri: 'Santri Satu', kelas: '7A', kelompok: '', status: 'aktif', joined_at: '2026-01-01T00:00:00+07:00' },
  { santri_key: 'k2', nis: '222', nama_santri: 'Santri Dua', kelas: '7B', kelompok: 'Umar', status: 'aktif', joined_at: '2026-01-02T00:00:00+07:00' },
];

['sync', 'wali', 'monitoring', 'settings'].forEach(function (tab) {
  state.tab = tab;
  const html = renderAdmin();
  check('tab ' + tab + ': panel admin berkelompok tampil', html.includes('Panel Admin') && html.includes('Kelola Santri') && html.includes('Program &amp; Pantauan') && html.includes('Sistem'));
  check('tab ' + tab + ': item aktif + kepala halaman', html.includes('admin-nav-item active') && html.includes('admin-page-head'));
});

state.tab = 'settings';
state.settingsView = 'fitur';
let html = renderAdmin();
check('settings default: Fitur Wali tampil, seksi lain tersembunyi', html.includes('Fitur yang Tampil di Frontend Wali') && html.includes('<div hidden>'));
try {
  switchSettingsView('keamanan');
  check('switchSettingsView keamanan: render ulang jalan', __appEl.innerHTML.includes('Ganti Kata Sandi Admin'));
} catch (e) { check('switchSettingsView keamanan: render ulang jalan', false, e.message); }

state.tab = 'monitoring';
state.mon.progId = '';
state.mon.adminView = 'program';
html = renderAdmin();
check('monitoring: view program tampil, master tersembunyi', html.includes('Program Monitoring') && html.includes('<div hidden>'));
state.mon.adminView = 'master';
html = renderAdmin();
check('monitoring: view master ada', html.includes('Master Tugas'));

/* Detail program: 5 sub-tab, hanya seksi aktif yang ter-render */
state.mon.adminView = 'program';
state.mon.progId = 'prg1';
const expected = {
  tugas: ['Tugas program (1)', 'Tambah / Atur Tugas', 'monTasksTbody'],
  dashboard: ['Dashboard harian', 'Pilih tanggal'],
  grafik: ['Grafik Perkembangan', 'Grafik belum dimuat.'],
  rekap: ['Rekap periode', 'Rekap belum dimuat.'],
  peserta: ['monPesertaTable', 'Santri Satu', 'monPesertaSearch'],
};
Object.keys(expected).forEach(function (k) {
  state.mon.detailTab = k;
  html = renderAdmin();
  expected[k].forEach(function (needle) {
    check('detail tab ' + k + ': memuat ' + needle, html.includes(needle));
  });
});
state.mon.detailTab = 'tugas';
html = renderAdmin();
check('detail tab tugas: seksi lain tidak ikut ter-render', !html.includes('monPesertaTable') && !html.includes('Grafik belum dimuat.'));
check('detail: 5 subtab tampil dengan label Peserta (2)', html.includes('Peserta (2)') && html.includes('Grafik Perkembangan'));
try {
  monSetDetailTab('peserta');
  check('monSetDetailTab peserta: render ulang menampilkan tabel peserta', __appEl.innerHTML.includes('monPesertaTable') && __appEl.innerHTML.includes('Santri Dua'));
} catch (e) { check('monSetDetailTab peserta: render ulang menampilkan tabel peserta', false, e.message); }

console.log('\\nHasil: ' + __ok + ' lolos, ' + __fail + ' gagal');
if (__fail) { throw new Error(__fail + ' gagal'); }
`;
vm.runInContext(inner, sandbox, { filename: 'admin_render_test_inner.js' });
