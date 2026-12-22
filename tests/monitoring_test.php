<?php
/**
 * Uji backend Monitoring pada SALINAN database sementara (bukan data asli).
 * Jalankan: php tests/monitoring_test.php
 */
$tmp = sys_get_temp_dir() . '/mon_e2e_' . getmypid();
mkdir($tmp);
$src = __DIR__ . '/../data/backup-20261218/portalwali.sqlite';
if (!is_file($src)) { fwrite(STDERR, "Backup tidak ditemukan\n"); exit(1); }
copy($src, $tmp . '/portalwali.sqlite');
foreach (['-wal', '-shm'] as $x) if (is_file($src . $x)) copy($src . $x, $tmp . '/portalwali.sqlite' . $x);

putenv('APP_TIMEZONE=Asia/Jakarta');
$_SERVER['REQUEST_METHOD'] = 'GET';
require __DIR__ . '/../api/config.php';
// Arahkan DB ke salinan: config mendefinisikan konstanta, jadi override lewat PDO manual.
require __DIR__ . '/../api/db.php';
require __DIR__ . '/../api/monitoring.php';

$ok = 0; $fail = 0;
function check(string $name, bool $cond): void {
    global $ok, $fail;
    if ($cond) { $ok++; echo "  OK   $name\n"; } else { $fail++; echo "  GAGAL $name\n"; }
}

$pdo = new PDO('sqlite:' . $tmp . '/portalwali.sqlite', null, null, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);
$pdo->exec('PRAGMA foreign_keys=ON');
runMigrations($pdo);

$now = date('c');
$today = date('Y-m-d');
$tables = $pdo->query("SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name LIKE 'monitoring_%'")->fetchColumn();
check('9 tabel monitoring ada', (int)$tables === 9);

check('kategori ramadhan terdaftar', in_array('ramadhan', MON_KATEGORI, true));
$seed06 = $pdo->query("SELECT nama, kategori FROM monitoring_task_masters WHERE id = 'tsk_seed_06'")->fetch();
check('migrasi 003: Puasa Ramadan penuh di kategori ramadhan', $seed06 && $seed06['nama'] === 'Puasa Ramadan penuh' && $seed06['kategori'] === 'ramadhan', json_encode($seed06));
$seed34 = $pdo->query("SELECT nama, kategori, aktif FROM monitoring_task_masters WHERE id = 'tsk_seed_34'")->fetch();
check('migrasi 003: Salat Tarawih seed ada di ramadhan (nonaktif)', $seed34 && $seed34['nama'] === 'Salat Tarawih' && $seed34['kategori'] === 'ramadhan' && (int)$seed34['aktif'] === 0, json_encode($seed34));

$admin = $pdo->query("SELECT id FROM users WHERE role='admin' LIMIT 1")->fetchColumn();
$child = $pdo->query('SELECT * FROM wali_children LIMIT 1')->fetch();
check('ada admin & anak di salinan', $admin && $child);

// Program + master + penugasan langsung via SQL (logika handler diuji di bawah lewat fungsi murni)
$pid = uid('prg'); $mid = uid('tsk'); $ptid = uid('ptk'); $sid = uid('sch');
$pdo->prepare('INSERT INTO monitoring_programs (id,nama,deskripsi,tanggal_mulai,tanggal_selesai,target_peserta,target_kelas,status,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    ->execute([$pid, 'Uji', '', $today, $today, 'semua', '[]', 'aktif', $admin, $now, $now]);
$pdo->prepare('INSERT INTO monitoring_task_masters (id,nama,kategori,deskripsi,jenis_input,target_default,satuan,opsi_json,aktif,archived_at,updated_at,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    ->execute([$mid, 'Salat Subuh', 'ibadah_wajib', '', 'checkbox', null, '', '[]', 1, null, $now, $admin, $now]);
$pdo->prepare('INSERT INTO monitoring_program_tasks (id,program_id,task_master_id,urutan,aktif,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
    ->execute([$ptid, $pid, $mid, 0, 1, $now, $now]);
$pdo->prepare('INSERT INTO monitoring_task_schedules (id,program_task_id,berlaku_mulai,berlaku_sampai,frekuensi,target,satuan,wajib,perlu_bukti,perlu_verifikasi,multi_entry,batas_waktu,tanggal_mulai,tanggal_selesai,aktif,created_by,created_at) VALUES (?,?,?,NULL,?,?,?,?,?,?,?,?,?,?,1,?,?)')
    ->execute([$sid, $ptid, $today, 'harian', null, '', 1, 0, 0, 0, null, null, null, $admin, $now]);

// Fungsi monEffectiveSchedule memakai db() global -> uji skema/unik langsung di salinan.
$ins = $pdo->prepare('INSERT INTO monitoring_logs (id,program_id,program_task_id,schedule_id,santri_key,tanggal,entry_no,nilai_bool,task_nama,kategori,jenis_input,status,submitted_by,submitted_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
$skey = monSantriKey($child);
$ins->execute([uid('log'), $pid, $ptid, $sid, $skey, $today, 1, 1, 'Salat Subuh', 'ibadah_wajib', 'checkbox', 'dikirim', $admin, $now, $now, $now]);
check('log pertama tersimpan', true);

$dup = false;
try { $ins->execute([uid('log'), $pid, $ptid, $sid, $skey, $today, 1, 1, 'Salat Subuh', 'ibadah_wajib', 'checkbox', 'dikirim', $admin, $now, $now, $now]); }
catch (Throwable $e) { $dup = true; }
check('laporan ganda (tugas+santri+tanggal) ditolak UNIQUE', $dup);

$fkBlocked = false;
try { $pdo->prepare('DELETE FROM monitoring_programs WHERE id = ?')->execute([$pid]); }
catch (Throwable $e) { $fkBlocked = true; }
check('program dengan riwayat tidak bisa dihapus fisik (FK)', $fkBlocked);

check('santri_key stabil (bukan wali_children.id)', $skey !== $child['id']);

$fkBad = false;
try { $pdo->prepare('INSERT INTO monitoring_program_tasks (id,program_id,task_master_id,urutan,aktif,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')->execute([uid('ptk'), 'tidak-ada', $mid, 0, 1, $now, $now]); }
catch (Throwable $e) { $fkBad = true; }
check('FK menolak program tak ada', $fkBad);

check('monDate valid', monDate('2026-12-18') && !monDate('2026-02-30') && !monDate('18-12-2026'));

echo "\nHasil: $ok lolos, $fail gagal\n";
exit($fail ? 1 : 0);
