<?php
/**
 * Uji HTTP end-to-end modul Monitoring pada SALINAN sementara aplikasi.
 * Pakai: php tests/monitoring_http_test.php <folder-salinan>
 * Folder salinan berisi api/ dan data/ (DB dari backup). Data asli tidak dipakai.
 */
date_default_timezone_set('Asia/Jakarta');
$dir = $argv[1] ?? '';
if ($dir === '' || !is_file($dir . '/data/portalwali.sqlite')) { fwrite(STDERR, "Usage: php tests/monitoring_http_test.php <dir>\n"); exit(1); }
$port = 8099;
$base = "http://127.0.0.1:$port/api/index.php";

$pdo = new PDO('sqlite:' . $dir . '/data/portalwali.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$pdo->exec('PRAGMA foreign_keys=ON');
$now = date('c');
$mkUser = function (string $id, string $user, string $role, string $pass) use ($pdo, $now) {
    $pdo->prepare('INSERT INTO users (id,username,role,nama,no_wa,password_hash,password_changed,aktif,created_at,updated_at) VALUES (?,?,?,?,?,?,1,1,?,?)')
        ->execute([$id, $user, $role, 'Uji ' . $user, '', password_hash($pass, PASSWORD_DEFAULT), $now, $now]);
};
$mkUser('usr_tadmin', 'tadmin', 'admin', 'AdminUji-1');
$mkUser('wal_t1', 'tw1', 'wali', 'WaliUji-1');
$mkUser('wal_t2', 'tw2', 'wali', 'WaliUji-2');
$mkChild = function (string $id, string $wali, string $nama, string $tid) use ($pdo, $now) {
    $pdo->prepare('INSERT INTO wali_children (id,wali_id,nis,nama_santri,kelas,tahfidz_santri_id,keuangan_santri_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
        ->execute([$id, $wali, 'T' . $id, $nama, '7A', $tid, '', $now, $now]);
};
$mkChild('chd_t1', 'wal_t1', 'Santri Satu', 'th_t1');
$mkChild('chd_t2', 'wal_t2', 'Santri Dua', 'th_t2');
$pdo = null;

$proc = proc_open([PHP_BINARY, '-S', "127.0.0.1:$port", '-t', $dir], [0 => ['pipe', 'r'], 1 => ['file', $dir . '/out.log', 'w'], 2 => ['file', $dir . '/err.log', 'w']], $pipes);
register_shutdown_function(function () use ($proc) { if (is_resource($proc)) proc_terminate($proc); });
for ($i = 0; $i < 40; $i++) { $s = @fsockopen('127.0.0.1', $port, $en, $es, 0.2); if ($s) { fclose($s); break; } usleep(150000); }

function req(string $method, string $action, array $q = [], ?array $body = null, string $token = ''): array {
    global $base;
    $url = $base . '?' . http_build_query(array_merge(['action' => $action], $q));
    $h = "Accept: application/json\r\n";
    if ($token !== '') $h .= "Authorization: Bearer $token\r\n";
    $opts = ['method' => $method, 'ignore_errors' => true, 'timeout' => 20, 'header' => $h];
    if ($body !== null) { $opts['content'] = json_encode($body); $opts['header'] .= "Content-Type: application/json\r\n"; }
    $raw = @file_get_contents($url, false, stream_context_create(['http' => $opts]));
    $code = 0;
    if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) $code = (int)$m[1];
    return [$code, json_decode((string)$raw, true) ?: [], (string)$raw];
}

function reqFile(string $action, array $q, string $log_id, string $file_b64, string $filename, string $mime, string $token = ''): array {
    global $base;
    $url = $base . '?' . http_build_query(array_merge(['action' => $action], $q));
    $h = "Accept: application/json\r\n";
    if ($token !== '') $h .= "Authorization: Bearer $token\r\n";
    $boundary = 'XX';
    $data = base64_decode($file_b64);
    $body = "--$boundary\r\nContent-Disposition: form-data; name=\"log_id\"\r\n\r\n$log_id\r\n--$boundary\r\nContent-Disposition: form-data; name=\"bukti\"; filename=\"$filename\"\r\nContent-Type: $mime\r\n\r\n" . $data . "\r\n--$boundary--\r\n";
    $opts = ['method' => 'POST', 'ignore_errors' => true, 'timeout' => 20, 'header' => $h . "Content-Type: multipart/form-data; boundary=$boundary\r\n", 'content' => $body];
    $raw = @file_get_contents($url, false, stream_context_create(['http' => $opts]));
    $code = 0;
    if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) $code = (int)$m[1];
    return [$code, json_decode((string)$raw, true) ?: [], (string)$raw];
}
$ok = 0; $fail = 0;
function check(string $n, bool $c, string $extra = ''): void { global $ok, $fail; if ($c) { $ok++; echo "  OK    $n\n"; } else { $fail++; echo "  GAGAL $n $extra\n"; } }

[$c, $d] = req('POST', 'login', [], ['username' => 'tadmin', 'password' => 'AdminUji-1']);
$adm = $d['token'] ?? '';
[$c, $d] = req('POST', 'login', [], ['username' => 'tw1', 'password' => 'WaliUji-1']);
$w1 = $d['token'] ?? '';
[$c, $d] = req('POST', 'login', [], ['username' => 'tw2', 'password' => 'WaliUji-2']);
$w2 = $d['token'] ?? '';
check('login admin & 2 wali', $adm && $w1 && $w2);

$today = date('Y-m-d');
$end = date('Y-m-d', strtotime('+30 days'));

[$c] = req('GET', 'mon_programs');
check('tanpa token -> 401', $c === 401);
[$c] = req('GET', 'mon_programs', [], null, $w1);
check('wali akses admin mon_programs -> 403', $c === 403);
[$c] = req('POST', 'mon_programs', [], ['nama' => 'X', 'tanggal_mulai' => $today, 'tanggal_selesai' => $end], $adm);
check('nama program terlalu pendek -> 400', $c === 400);
[$c] = req('POST', 'mon_programs', [], ['nama' => 'Program Uji', 'tanggal_mulai' => $end, 'tanggal_selesai' => $today], $adm);
check('tanggal selesai < mulai -> 400', $c === 400);
[$c, $d] = req('POST', 'mon_programs', [], ['nama' => 'Liburan Uji', 'tanggal_mulai' => $today, 'tanggal_selesai' => $end, 'status' => 'aktif'], $adm);
$pid = $d['id'] ?? '';
check('buat program', $c === 200 && $pid !== '');

[$c, $d] = req('POST', 'mon_masters', [], ['nama' => 'Salat Subuh', 'kategori' => 'ibadah_wajib', 'jenis_input' => 'checkbox'], $adm);
$m1 = $d['id'] ?? '';
check('buat master checkbox', $c === 200 && $m1 !== '');
[$c, $d] = req('POST', 'mon_masters', [], ['nama' => 'Murajaah', 'kategori' => 'tahfidz', 'jenis_input' => 'number', 'satuan' => 'halaman'], $adm);
$m2 = $d['id'] ?? '';
[$c, $d] = req('POST', 'mon_masters', [], ['nama' => 'Catatan', 'kategori' => 'akhlak', 'jenis_input' => 'text'], $adm);
$m3 = $d['id'] ?? '';
[$c] = req('POST', 'mon_masters', [], ['nama' => 'Pilihan', 'kategori' => 'akhlak', 'jenis_input' => 'select', 'opsi' => ['satu']], $adm);
check('select dengan 1 opsi -> 400', $c === 400);
[$c] = req('POST', 'mon_masters', [], ['nama' => 'Aneh', 'kategori' => 'ngawur', 'jenis_input' => 'checkbox'], $adm);
check('kategori tidak valid -> 400', $c === 400);

// Toggle massal per kategori: satu master ibadah_wajib nonaktif, sisanya aktif default
[$c, $d] = req('POST', 'mon_masters', [], ['nama' => 'Puasa Uji', 'kategori' => 'ibadah_wajib', 'jenis_input' => 'checkbox', 'aktif' => false], $adm);
$m1b = $d['id'] ?? '';
check('buat master ibadah_wajib nonaktif', $c === 200 && $m1b !== '');
[$c] = req('POST', 'mon_masters_bulk_kategori', [], ['kategori' => 'ibadah_wajib', 'aktif' => true]);
check('bulk kategori tanpa token -> 401', $c === 401);
[$c] = req('POST', 'mon_masters_bulk_kategori', [], ['kategori' => 'ibadah_wajib', 'aktif' => true], $w1);
check('bulk kategori oleh wali -> 403', $c === 403);
[$c] = req('GET', 'mon_masters_bulk_kategori', [], null, $adm);
check('bulk kategori GET -> 405', $c === 405);
[$c] = req('POST', 'mon_masters_bulk_kategori', [], ['kategori' => 'ngawur', 'aktif' => true], $adm);
check('bulk kategori tidak valid -> 400', $c === 400);
[$c] = req('POST', 'mon_masters_bulk_kategori', [], ['kategori' => 'ibadah_wajib'], $adm);
check('bulk tanpa status aktif -> 400', $c === 400);
[$c, $d] = req('POST', 'mon_masters_bulk_kategori', [], ['kategori' => 'ibadah_wajib', 'aktif' => true], $adm);
check('bulk enable ibadah_wajib', $c === 200 && ($d['ok'] ?? null) === true && ($d['kategori'] ?? '') === 'ibadah_wajib' && ($d['aktif'] ?? -1) === 1 && ($d['jumlah'] ?? 0) >= 1, "code=$c " . json_encode($d));
[$c, $d] = req('GET', 'mon_masters', [], null, $adm);
$byId = [];
foreach (($d['list'] ?? []) as $r) $byId[$r['id']] = (int)($r['aktif'] ?? -1);
check('bulk enable: kedua master ibadah_wajib aktif', ($byId[$m1] ?? -1) === 1 && ($byId[$m1b] ?? -1) === 1 && ($byId[$m2] ?? -1) === 1);
[$c, $d] = req('POST', 'mon_masters_bulk_kategori', [], ['kategori' => 'ibadah_wajib', 'aktif' => false], $adm);
check('bulk disable ibadah_wajib', $c === 200 && ($d['aktif'] ?? -1) === 0 && ($d['jumlah'] ?? 0) >= 1, "code=$c " . json_encode($d));
[$c, $d] = req('GET', 'mon_masters', [], null, $adm);
$byId = [];
foreach (($d['list'] ?? []) as $r) $byId[$r['id']] = (int)($r['aktif'] ?? -1);
check('bulk disable: ibadah_wajib nonaktif, tahfidz tidak terpengaruh', ($byId[$m1] ?? -1) === 0 && ($byId[$m1b] ?? -1) === 0 && ($byId[$m2] ?? -1) === 1);
[$c, $d] = req('POST', 'mon_masters_bulk_kategori', [], ['kategori' => 'ibadah_wajib', 'aktif' => true], $adm);
check('bulk enable ulang ibadah_wajib (untuk uji berikutnya)', $c === 200);

// Kategori Ramadhan: master baru valid, bulk toggle-nya menyalakan seed Puasa + Tarawih
[$c, $d] = req('POST', 'mon_masters', [], ['nama' => 'Tadarus Uji', 'kategori' => 'ramadhan', 'jenis_input' => 'number', 'satuan' => 'halaman', 'aktif' => false], $adm);
$mRam = $d['id'] ?? '';
check('buat master kategori ramadhan', $c === 200 && $mRam !== '', "code=$c " . json_encode($d));
[$c, $d] = req('POST', 'mon_masters_bulk_kategori', [], ['kategori' => 'ramadhan', 'aktif' => true], $adm);
check('bulk enable ramadhan', $c === 200 && ($d['aktif'] ?? -1) === 1 && ($d['jumlah'] ?? 0) >= 1, "code=$c " . json_encode($d));
[$c, $d] = req('GET', 'mon_masters', [], null, $adm);
$byId = []; $katById = [];
foreach (($d['list'] ?? []) as $r) { $byId[$r['id']] = (int)($r['aktif'] ?? -1); $katById[$r['id']] = $r['kategori'] ?? ''; }
check('bulk enable ramadhan: master uji + seed Puasa (tsk_seed_06) + Tarawih (tsk_seed_34) aktif', ($byId[$mRam] ?? -1) === 1 && ($byId['tsk_seed_06'] ?? -1) === 1 && ($byId['tsk_seed_34'] ?? -1) === 1);
check('seed Puasa Ramadan penuh berkategori ramadhan', ($katById['tsk_seed_06'] ?? '') === 'ramadhan' && ($katById['tsk_seed_34'] ?? '') === 'ramadhan');
[$c, $d] = req('POST', 'mon_masters_bulk_kategori', [], ['kategori' => 'ramadhan', 'aktif' => false], $adm);
check('bulk disable ramadhan', $c === 200 && ($d['aktif'] ?? -1) === 0);
[$c, $d] = req('GET', 'mon_masters', [], null, $adm);
$byId = [];
foreach (($d['list'] ?? []) as $r) $byId[$r['id']] = (int)($r['aktif'] ?? -1);
check('bulk disable ramadhan: semua nonaktif, ibadah_wajib tidak terpengaruh', ($byId[$mRam] ?? -1) === 0 && ($byId['tsk_seed_06'] ?? -1) === 0 && ($byId['tsk_seed_34'] ?? -1) === 0 && ($byId[$m1] ?? -1) === 1);

[$c, $d] = req('POST', 'mon_program_tasks', [], ['program_id' => $pid, 'task_master_id' => $m1], $adm);
$pt1 = $d['id'] ?? '';
check('assign tugas checkbox', $c === 200 && !empty($d['versi_baru']));
[$c, $d] = req('POST', 'mon_program_tasks', [], ['program_id' => $pid, 'task_master_id' => $m1], $adm);
check('assign ulang identik -> tanpa versi baru', $c === 200 && empty($d['versi_baru']));
[$c, $d] = req('POST', 'mon_program_tasks', [], ['program_id' => $pid, 'task_master_id' => $m2, 'target' => 5, 'satuan' => 'halaman'], $adm);
$pt2 = $d['id'] ?? '';
[$c, $d] = req('POST', 'mon_program_tasks', [], ['program_id' => $pid, 'task_master_id' => $m3, 'multi_entry' => true], $adm);
$pt3 = $d['id'] ?? '';
[$c] = req('POST', 'mon_program_tasks', [], ['program_id' => $pid, 'task_master_id' => $m1, 'berlaku_mulai' => date('Y-m-d', strtotime('-3 days'))], $adm);
check('konfigurasi berlaku mundur ditolak -> 400', $c === 400);

[$c, $d] = req('POST', 'mon_enroll', [], ['program_id' => $pid, 'mode' => 'ids', 'child_ids' => ['chd_t1']], $adm);
check('daftarkan santri 1', $c === 200 && ($d['ditambahkan'] ?? 0) === 1);

[$c, $d] = req('GET', 'mon_my', ['child_id' => 'chd_t1'], null, $w1);
$tugas = $d['programs'][0]['tugas'] ?? [];
check('wali lihat mutabaah anaknya (1 program, 3 tugas)', $c === 200 && count($d['programs'] ?? []) === 1 && count($tugas) === 3, "code=$c");
[$c] = req('GET', 'mon_my', ['child_id' => 'chd_t1'], null, $w2);
check('wali lain membaca anak orang -> 403', $c === 403);

[$c, $d] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt1, 'tanggal' => $today, 'nilai' => true], $w1);
check('kirim checkbox', $c === 200 && ($d['status'] ?? '') === 'dikirim', "code=$c");
[$c, $d] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt1, 'tanggal' => $today, 'nilai' => false], $w1);
check('kirim ulang tugas sama = update, bukan ganda', $c === 200);
// Alasan hanya untuk jawaban Tidak: tersimpan saat Tidak, terhapus saat Ya.
[$c, $d] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt1, 'tanggal' => $today, 'nilai' => false, 'alasan' => 'Sedang sakit'], $w1);
check('kirim Tidak dengan alasan', $c === 200, "code=$c");
[$c, $d] = req('GET', 'mon_my', ['child_id' => 'chd_t1'], null, $w1);
$logCb = $d['programs'][0]['tugas'][0]['logs'][0] ?? [];
check('alasan tampil di mon_my', ($logCb['alasan'] ?? '') === 'Sedang sakit', json_encode($logCb));
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt1, 'tanggal' => $today, 'nilai' => true, 'alasan' => 'harus dibuang'], $w1);
check('kirim ulang Ya (alasan ikut dikirim)', $c === 200);
[$c, $d] = req('GET', 'mon_my', ['child_id' => 'chd_t1'], null, $w1);
$logCb = $d['programs'][0]['tugas'][0]['logs'][0] ?? [];
check('jawaban Ya: alasan dibuang backend', empty($logCb['alasan']) && (int)($logCb['nilai_bool'] ?? -1) === 1, json_encode($logCb));
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt1, 'tanggal' => $today, 'nilai' => false, 'alasan' => '<script>alert(1)</script>Banjir'], $w1);
[$c, $d] = req('GET', 'mon_my', ['child_id' => 'chd_t1'], null, $w1);
$logCb = $d['programs'][0]['tugas'][0]['logs'][0] ?? [];
check('XSS: tag script dibuang dari alasan', strpos((string)($logCb['alasan'] ?? ''), '<script') === false && strpos((string)($logCb['alasan'] ?? ''), 'Banjir') !== false, json_encode($logCb));
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt1, 'tanggal' => $today, 'nilai' => false], $w1);
check('kirim Tidak tanpa alasan tetap diterima', $c === 200);
// Kembalikan ke Tidak (perilaku suite berikutnya tidak bergantung nilai bool, hanya ada log).
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt1, 'tanggal' => $today, 'nilai' => true], $w2);
check('wali lain kirim atas anak orang -> 403', $c === 403);
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t2'], ['program_task_id' => $pt1, 'tanggal' => $today, 'nilai' => true], $w2);
check('anak belum terdaftar program -> 403', $c === 403);
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt1, 'tanggal' => date('Y-m-d', strtotime('+1 day')), 'nilai' => true], $w1);
check('tanggal masa depan -> 400', $c === 400);
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt1, 'tanggal' => date('Y-m-d', strtotime('-10 days')), 'nilai' => true], $w1);
check('mundur > 7 hari -> 400', $c === 400);
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt2, 'tanggal' => $today, 'nilai' => -5], $w1);
check('angka negatif -> 400', $c === 400);
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt2, 'tanggal' => $today, 'nilai' => 'abc'], $w1);
check('angka non-numerik -> 400', $c === 400);
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt2, 'tanggal' => $today, 'nilai' => 4], $w1);
check('kirim angka valid', $c === 200);
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt3, 'tanggal' => $today, 'nilai' => '<script>alert(1)</script>Membantu ibu'], $w1);
[$c2] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt3, 'tanggal' => $today, 'nilai' => 'Entri kedua'], $w1);
check('multi-entry: dua entri diterima', $c === 200 && $c2 === 200);

// Tugas photo tanpa nilai (submit sukses, log dibuat) lalu upload bukti via mon_evidence
$pngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
[$c, $d] = req('POST', 'mon_programs', [], ['nama' => 'Program Foto', 'tanggal_mulai' => $today, 'tanggal_selesai' => $end, 'status' => 'aktif'], $adm);
$pidFoto = $d['id'] ?? '';
[$c, $d] = req('POST', 'mon_masters', [], ['nama' => 'Foto Bukti', 'kategori' => 'kemandirian', 'jenis_input' => 'photo'], $adm);
$mFoto = $d['id'] ?? '';
[$c, $d] = req('POST', 'mon_program_tasks', [], ['program_id' => $pidFoto, 'task_master_id' => $mFoto], $adm);
$ptFoto = $d['id'] ?? '';
[$c, $d] = req('POST', 'mon_enroll', [], ['program_id' => $pidFoto, 'mode' => 'ids', 'child_ids' => ['chd_t1']], $adm);
check('daftarkan santri program foto', ($d['ditambahkan'] ?? -1) === 1, json_encode($d));
[$c, $d] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $ptFoto, 'tanggal' => $today], $w1);
check('submit foto tanpa nilai -> 200 (bukan 501)', $c === 200, "code=$c " . json_encode($d));
$logFoto = $d['id'] ?? '';
[$c, $d] = reqFile('mon_evidence', [], $logFoto, $pngB64, 'bukti.png', 'image/png', $w1);
check('upload bukti png oleh wali pemilik -> 200', $c === 200, "code=$c " . json_encode($d));
$evFiles = glob($dir . '/data/monitoring_evidence/*.png');
check('file tersimpan di data/monitoring_evidence', !empty($evFiles), json_encode($evFiles ?: []));
[$c, $d] = reqFile('mon_evidence', [], $logFoto, $pngB64, 'bukti2.png', 'image/png', $w2);
check('upload bukti oleh wali lain -> 403', $c === 403, "code=$c " . json_encode($d));
[$c, $d] = reqFile('mon_evidence', [], 'log_nope', $pngB64, 'x.png', 'image/png', $adm);
check('upload bukti log tidak ada -> 404', $c === 404, "code=$c " . json_encode($d));

// Dashboard admin harian (hanya baca)
[$c] = req('GET', 'mon_dashboard', ['program_id' => $pid]);
check('dashboard tanpa token -> 401', $c === 401);
[$c] = req('GET', 'mon_dashboard', ['program_id' => $pid], null, $w1);
check('dashboard oleh wali -> 403', $c === 403);
[$c] = req('GET', 'mon_dashboard', [], null, $adm);
check('dashboard tanpa program_id -> 400', $c === 400);
[$c] = req('GET', 'mon_dashboard', ['program_id' => 'prg_tidak_ada'], null, $adm);
check('dashboard program tidak ada -> 404', $c === 404);
[$c] = req('GET', 'mon_dashboard', ['program_id' => $pid, 'tanggal' => '2026-13-45'], null, $adm);
check('dashboard tanggal tidak valid -> 400', $c === 400);
[$c] = req('POST', 'mon_dashboard', ['program_id' => $pid], [], $adm);
check('dashboard POST -> 405', $c === 405);
[$c, $d] = req('GET', 'mon_dashboard', ['program_id' => $pid], null, $adm);
check('dashboard: 1 peserta, sudah mengisi 1, belum 0', $c === 200 && ($d['ringkasan']['peserta_total'] ?? -1) === 1 && ($d['ringkasan']['sudah_mengisi'] ?? -1) === 1 && ($d['ringkasan']['belum_mengisi'] ?? -1) === 0, json_encode($d['ringkasan'] ?? null));
check('dashboard: 3 tugas, masing-masing 100%', count($d['tugas'] ?? []) === 3 && min(array_column($d['tugas'] ?? [], 'persen') ?: [0]) === 100);
check('dashboard: santri 3/3 wajib selesai', ($d['santri'][0]['wajib_total'] ?? 0) === 3 && ($d['santri'][0]['wajib_selesai'] ?? 0) === 3 && ($d['santri'][0]['persen'] ?? 0) === 100);
check('dashboard: menunggu verifikasi = 0', ($d['ringkasan']['menunggu_verifikasi'] ?? -1) === 0);
[$c, $d] = req('POST', 'mon_enroll', [], ['program_id' => $pid, 'mode' => 'ids', 'child_ids' => ['chd_t2']], $adm);
[$c, $d] = req('GET', 'mon_dashboard', ['program_id' => $pid], null, $adm);
check('dashboard: peserta baru belum mengisi terhitung belum', ($d['ringkasan']['peserta_total'] ?? 0) === 2 && ($d['ringkasan']['belum_mengisi'] ?? 0) === 1, json_encode($d['ringkasan'] ?? null));
[$c, $d] = req('GET', 'mon_dashboard', ['program_id' => $pid, 'tanggal' => date('Y-m-d', strtotime('-1 day'))], null, $adm);
check('dashboard: hari tanpa log -> 0 sudah mengisi', $c === 200 && ($d['ringkasan']['sudah_mengisi'] ?? -1) === 0, json_encode($d['ringkasan'] ?? null));

// Rekap periode admin (hanya baca; hanya tugas wajib harian)
[$c] = req('GET', 'mon_rekap', ['program_id' => $pid]);
check('rekap tanpa token -> 401', $c === 401);
[$c] = req('GET', 'mon_rekap', ['program_id' => $pid], null, $w1);
check('rekap oleh wali -> 403', $c === 403);
[$c] = req('GET', 'mon_rekap', [], null, $adm);
check('rekap tanpa program_id -> 400', $c === 400);
[$c] = req('GET', 'mon_rekap', ['program_id' => 'prg_tidak_ada'], null, $adm);
check('rekap program tidak ada -> 404', $c === 404);
[$c] = req('GET', 'mon_rekap', ['program_id' => $pid, 'dari' => '2026-13-45'], null, $adm);
check('rekap tanggal tidak valid -> 400', $c === 400);
[$c] = req('GET', 'mon_rekap', ['program_id' => $pid, 'dari' => $today, 'sampai' => date('Y-m-d', strtotime('-1 day'))], null, $adm);
check('rekap sampai < dari -> 400', $c === 400);
[$c] = req('GET', 'mon_rekap', ['program_id' => $pid, 'dari' => date('Y-m-d', strtotime('-100 days')), 'sampai' => $today], null, $adm);
check('rekap rentang > 92 hari -> 400', $c === 400);
[$c] = req('POST', 'mon_rekap', ['program_id' => $pid], [], $adm);
check('rekap POST -> 405', $c === 405);
[$c, $d] = req('GET', 'mon_rekap', ['program_id' => $pid], null, $adm);
$rekapByName = [];
foreach (($d['santri'] ?? []) as $s) $rekapByName[$s['nama_santri']] = $s;
check('rekap default: periode hari ini, 1 hari berlaku, 2 santri', $c === 200 && ($d['dari'] ?? '') === $today && ($d['sampai'] ?? '') === $today && ($d['jumlah_hari'] ?? -1) === 1 && ($d['hari_berlaku'] ?? -1) === 1 && count($d['santri'] ?? []) === 2, json_encode([$d['dari'] ?? null, $d['sampai'] ?? null, $d['jumlah_hari'] ?? null, $d['hari_berlaku'] ?? null]));
check('rekap: santri yang mengisi 3/3 wajib (100%), 1 hari terisi', (($rekapByName['Santri Satu']['wajib_diharapkan'] ?? -1) === 3 && ($rekapByName['Santri Satu']['wajib_selesai'] ?? -1) === 3 && ($rekapByName['Santri Satu']['persen'] ?? -1) === 100 && ($rekapByName['Santri Satu']['hari_terisi'] ?? -1) === 1), json_encode($rekapByName['Santri Satu'] ?? null));
check('rekap: santri belum mengisi 0/3 (0%)', (($rekapByName['Santri Dua']['wajib_selesai'] ?? -1) === 0 && ($rekapByName['Santri Dua']['persen'] ?? -1) === 0 && ($rekapByName['Santri Dua']['hari_terisi'] ?? -1) === 0), json_encode($rekapByName['Santri Dua'] ?? null));
check('rekap: cert_* dari total seluruh program (3/93=3%, belum eligible)', (($rekapByName['Santri Satu']['cert_wajib_diharapkan'] ?? -1) === 93 && ($rekapByName['Santri Satu']['cert_wajib_selesai'] ?? -1) === 3 && ($rekapByName['Santri Satu']['cert_persen'] ?? -1) === 3 && ($rekapByName['Santri Satu']['cert_eligible'] ?? null) === false && ($d['cert_dari'] ?? '') === $today && ($d['cert_sampai'] ?? '') === $end), json_encode($rekapByName['Santri Satu'] ?? null) . ' cert_sampai=' . ($d['cert_sampai'] ?? ''));
[$c, $d] = req('GET', 'mon_rekap', ['program_id' => $pid, 'dari' => $today, 'sampai' => $today], null, $adm);
check('rekap rentang eksplisit satu hari tetap sama', $c === 200 && count($d['santri'] ?? []) === 2);

// Grafik perkembangan: admin agregat (harian/kelas/santri/tugas), wali hanya anak sendiri
[$c] = req('GET', 'mon_grafik', ['program_id' => $pid]);
check('grafik tanpa token -> 401', $c === 401);
[$c] = req('GET', 'mon_grafik', [], null, $adm);
check('grafik admin tanpa program_id -> 400', $c === 400);
[$c] = req('GET', 'mon_grafik', ['program_id' => 'prg_tidak_ada'], null, $adm);
check('grafik program tidak ada -> 404', $c === 404);
[$c] = req('GET', 'mon_grafik', ['program_id' => $pid, 'dari' => '2026-13-45'], null, $adm);
check('grafik tanggal tidak valid -> 400', $c === 400);
[$c] = req('GET', 'mon_grafik', ['program_id' => $pid, 'dari' => $today, 'sampai' => date('Y-m-d', strtotime('-1 day'))], null, $adm);
check('grafik sampai < dari -> 400', $c === 400);
[$c] = req('GET', 'mon_grafik', ['program_id' => $pid, 'dari' => date('Y-m-d', strtotime('-100 days')), 'sampai' => $today], null, $adm);
check('grafik rentang > 92 hari -> 400', $c === 400);
[$c] = req('POST', 'mon_grafik', ['program_id' => $pid], [], $adm);
check('grafik POST -> 405', $c === 405);
[$c, $d] = req('GET', 'mon_grafik', ['program_id' => $pid], null, $adm);
check('grafik admin default: scope admin, hari ini, ringkasan 3/6 (50%)', $c === 200 && ($d['scope'] ?? '') === 'admin' && ($d['dari'] ?? '') === $today && ($d['sampai'] ?? '') === $today && ($d['ringkasan']['diharapkan'] ?? -1) === 6 && ($d['ringkasan']['selesai'] ?? -1) === 3 && ($d['ringkasan']['persen'] ?? -1) === 50 && ($d['ringkasan']['peserta_total'] ?? -1) === 2 && ($d['ringkasan']['hari_berlaku'] ?? -1) === 1, "code=$c " . json_encode($d['ringkasan'] ?? null));
check('grafik harian: 1 hari, 3/6, kumulatif 50%', count($d['harian'] ?? []) === 1 && ($d['harian'][0]['selesai'] ?? -1) === 3 && ($d['harian'][0]['diharapkan'] ?? -1) === 6 && ($d['harian'][0]['persen'] ?? -1) === 50 && ($d['harian'][0]['kumulatif_persen'] ?? -1) === 50, json_encode($d['harian'] ?? null));
check('grafik per kelas: 7A 2 santri 3/6 (50%)', count($d['per_kelas'] ?? []) === 1 && ($d['per_kelas'][0]['kelas'] ?? '') === '7A' && ($d['per_kelas'][0]['santri'] ?? -1) === 2 && ($d['per_kelas'][0]['persen'] ?? -1) === 50, json_encode($d['per_kelas'] ?? null));
$gByName = [];
foreach (($d['per_santri'] ?? []) as $s) $gByName[$s['nama_santri']] = $s;
check('grafik per santri: urutan teratas Santri Satu 100%', (($d['per_santri'][0]['nama_santri'] ?? '') === 'Santri Satu' && ($d['per_santri'][0]['persen'] ?? -1) === 100 && ($gByName['Santri Dua']['persen'] ?? -1) === 0), json_encode($d['per_santri'] ?? null));
check('grafik per tugas: 3 tugas masing-masing 1/2 (50%)', count($d['per_tugas'] ?? []) === 3 && ($d['per_tugas'][0]['diharapkan'] ?? -1) === 2 && ($d['per_tugas'][0]['selesai'] ?? -1) === 1 && ($d['per_tugas'][0]['persen'] ?? -1) === 50, json_encode($d['per_tugas'] ?? null));
[$c, $d] = req('GET', 'mon_grafik', ['program_id' => $pid, 'child_id' => 'chd_t1'], null, $w1);
check('grafik wali pemilik: scope wali, hanya 1 peserta, 3/3 (100%)', $c === 200 && ($d['scope'] ?? '') === 'wali' && ($d['ringkasan']['peserta_total'] ?? -1) === 1 && ($d['ringkasan']['persen'] ?? -1) === 100 && count($d['per_santri'] ?? []) === 1 && ($d['per_santri'][0]['nama_santri'] ?? '') === 'Santri Satu', "code=$c " . json_encode($d['ringkasan'] ?? null));
[$c] = req('GET', 'mon_grafik', ['program_id' => $pid, 'child_id' => 'chd_t2'], null, $w1);
check('grafik wali atas anak orang -> 403', $c === 403);
[$c] = req('GET', 'mon_grafik', ['program_id' => $pidFoto, 'child_id' => 'chd_t2'], null, $w2);
check('grafik wali pemilik anak tapi anak belum terdaftar program -> 403', $c === 403);
// Toggle fitur grafik untuk wali: mati -> API wali ditolak, admin tetap lolos; nyalakan lagi
req('PUT', 'admin_settings', [], ['features' => ['monitoring_grafik' => false]], $adm);
[$c] = req('GET', 'mon_grafik', ['program_id' => $pid, 'child_id' => 'chd_t1'], null, $w1);
check('grafik wali saat feat monitoring_grafik mati -> 403', $c === 403);
[$c] = req('GET', 'mon_grafik', ['program_id' => $pid], null, $adm);
check('grafik admin tetap lolos saat feat wali mati', $c === 200);
req('PUT', 'admin_settings', [], ['features' => ['monitoring_grafik' => true]], $adm);
[$c] = req('GET', 'mon_grafik', ['program_id' => $pid, 'child_id' => 'chd_t1'], null, $w1);
check('grafik wali bisa lagi setelah feat dinyalakan', $c === 200);

// Sertifikat: >= 75% dari TOTAL seluruh tugas program (bukan sampai hari ini).
// Program utama berjalan hari ini s/d +30 hari (31 hari x 3 tugas = 93); santri
// yang sempurna hari pertama baru 3/93 = 3% dari total, jadi belum eligible.
[$c] = req('GET', 'mon_certificate', ['program_id' => $pid, 'santri_key' => 'th_t1']);
check('sertifikat tanpa token -> 401', $c === 401, "code=$c");
[$c] = req('GET', 'mon_certificate', ['program_id' => $pid, 'child_id' => 'chd_t1'], null, $w2);
check('sertifikat wali atas anak orang -> 403', $c === 403, "code=$c");
[$c, $d] = req('GET', 'mon_certificate', ['program_id' => $pid, 'santri_key' => 'th_t1'], null, $adm);
check('sertifikat admin: sempurna hari pertama tapi baru 3% dari total program -> tidak eligible', $c === 200 && ($d['eligible'] ?? null) === false && ($d['persen'] ?? -1) === 3 && ($d['wajib_selesai'] ?? -1) === 3 && ($d['wajib_diharapkan'] ?? -1) === 93 && ($d['threshold'] ?? -1) === 75 && ($d['sampai'] ?? '') === $end, "code=$c " . json_encode($d));
$certNomor = $d['nomor'] ?? '';
check('sertifikat: nomor terbit', is_string($certNomor) && strpos($certNomor, 'CERT/') === 0, (string)$certNomor);
[$c, $d] = req('GET', 'mon_certificate', ['program_id' => $pid, 'santri_key' => 'th_t1', 'dari' => $today, 'sampai' => $today], null, $adm);
check('sertifikat: parameter dari/sampai terpotong diabaikan server (tetap 3% dari total)', $c === 200 && ($d['eligible'] ?? null) === false && ($d['persen'] ?? -1) === 3 && ($d['wajib_diharapkan'] ?? -1) === 93 && ($d['sampai'] ?? '') === $end, "code=$c " . json_encode($d));
[$c, $d] = req('GET', 'mon_certificate', ['program_id' => $pid, 'santri_key' => 'th_t2'], null, $adm);
check('sertifikat admin: santri 0% -> tidak eligible', $c === 200 && ($d['eligible'] ?? null) === false && ($d['persen'] ?? -1) === 0, "code=$c " . json_encode($d));
[$c, $d] = req('GET', 'mon_certificate', ['program_id' => $pid, 'child_id' => 'chd_t1'], null, $w1);
check('sertifikat wali pemilik (program berjalan) -> 200 tidak eligible', $c === 200 && ($d['eligible'] ?? null) === false && ($d['persen'] ?? -1) === 3, "code=$c " . json_encode($d));
[$c] = req('GET', 'mon_certificate', ['program_id' => $pid], null, $adm);
check('sertifikat admin tanpa santri_key -> 400', $c === 400, "code=$c");
[$c] = req('GET', 'mon_certificate', ['program_id' => 'prg_tidak_ada', 'santri_key' => 'th_t1'], null, $adm);
check('sertifikat program tidak ada -> 404', $c === 404, "code=$c");
[$c] = req('POST', 'mon_certificate', ['program_id' => $pid, 'santri_key' => 'th_t1'], [], $adm);
check('sertifikat POST -> 405', $c === 405, "code=$c");

// Program satu hari yang tuntas hari itu juga: 100% dari total seluruh program -> eligible
[$c, $d] = req('POST', 'mon_programs', [], ['nama' => 'Program Sehari', 'tanggal_mulai' => $today, 'tanggal_selesai' => $today, 'status' => 'aktif'], $adm);
$pidSingkat = $d['id'] ?? '';
check('buat program sehari untuk sertifikat tuntas', $c === 200 && $pidSingkat !== '', "code=$c " . json_encode($d));
[$c, $d] = req('POST', 'mon_program_tasks', [], ['program_id' => $pidSingkat, 'task_master_id' => $m1], $adm);
$ptSingkat = $d['id'] ?? '';
[$c, $d] = req('POST', 'mon_enroll', [], ['program_id' => $pidSingkat, 'mode' => 'ids', 'child_ids' => ['chd_t1']], $adm);
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $ptSingkat, 'tanggal' => $today, 'nilai' => true], $w1);
check('wali kirim tugas program sehari', $c === 200, "code=$c");
[$c, $d] = req('GET', 'mon_certificate', ['program_id' => $pidSingkat, 'santri_key' => 'th_t1'], null, $adm);
check('sertifikat program tuntas 1/1=100% dari total -> eligible', $c === 200 && ($d['eligible'] ?? null) === true && ($d['persen'] ?? -1) === 100 && ($d['wajib_selesai'] ?? -1) === 1 && ($d['wajib_diharapkan'] ?? -1) === 1, "code=$c " . json_encode($d));

// Setting sertifikat: ambang % dari Pengaturan (admin_settings)
[$c] = req('PUT', 'admin_settings', [], ['mon_cert_min_persen' => '101'], $adm);
check('setting ambang sertifikat 101 -> 400', $c === 400);
[$c] = req('PUT', 'admin_settings', [], ['mon_cert_min_persen' => '-1'], $adm);
check('setting ambang sertifikat -1 -> 400', $c === 400);
[$c, $d] = req('PUT', 'admin_settings', [], ['mon_cert_min_persen' => '0', 'mon_cert_penandatangan_nama' => 'K.H. Uji', 'mon_cert_penandatangan_jabatan' => 'Pengasuh'], $adm);
check('simpan ambang 0 + penandatangan', $c === 200, "code=$c " . json_encode($d));
[$c, $d] = req('GET', 'mon_certificate', ['program_id' => $pid, 'santri_key' => 'th_t2'], null, $adm);
check('ambang 0%: santri 0% eligible, threshold 0, penandatangan ikut', $c === 200 && ($d['eligible'] ?? null) === true && ($d['threshold'] ?? -1) === 0 && (($d['penandatangan']['nama'] ?? '') === 'K.H. Uji') && (($d['penandatangan']['jabatan'] ?? '') === 'Pengasuh'), "code=$c " . json_encode($d));
[$c, $d] = req('GET', 'mon_rekap', ['program_id' => $pid], null, $adm);
check('rekap membawa threshold dari setting', $c === 200 && ($d['threshold'] ?? -1) === 0);

// Izin wali mengunduh sertifikat sendiri
req('PUT', 'admin_settings', [], ['mon_cert_wali_unduh' => '0'], $adm);
[$c] = req('GET', 'mon_certificate', ['program_id' => $pid, 'child_id' => 'chd_t1'], null, $w1);
check('wali unduh sertifikat saat setting mati -> 403', $c === 403);
[$c, $d] = req('GET', 'mon_certificate', ['program_id' => $pid, 'santri_key' => 'th_t1'], null, $adm);
check('admin tetap bisa terbitkan saat wali mati', $c === 200 && !empty($d['eligible']));
// Kembalikan default (ambang 75, wali boleh) agar sisa suite tidak terpengaruh
req('PUT', 'admin_settings', [], ['mon_cert_min_persen' => '75', 'mon_cert_wali_unduh' => '1'], $adm);
[$c, $d] = req('GET', 'mon_certificate', ['program_id' => $pid, 'child_id' => 'chd_t1'], null, $w1);
check('wali bisa lagi setelah setting dikembalikan (program berjalan tetap belum eligible)', $c === 200 && ($d['eligible'] ?? null) === false, "code=$c " . json_encode($d));

// Perubahan konfigurasi tidak boleh mengubah log lama
[$c, $d] = req('POST', 'mon_program_tasks', [], ['program_id' => $pid, 'task_master_id' => $m2, 'target' => 10, 'satuan' => 'halaman', 'berlaku_mulai' => date('Y-m-d', strtotime('+1 day'))], $adm);
check('ubah target berlaku besok -> versi baru', $c === 200 && !empty($d['versi_baru']));

// Arsipkan master: submit baru ditolak, riwayat tetap
[$c] = req('POST', 'mon_masters', [], ['id' => $m1, 'nama' => 'Salat Subuh', 'kategori' => 'ibadah_wajib', 'jenis_input' => 'checkbox', 'aktif' => false], $adm);
check('arsipkan master', $c === 200);
[$c] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt1, 'tanggal' => $today, 'nilai' => true], $w1);
check('submit ke tugas nonaktif -> 409', $c === 409);
[$c] = req('POST', 'mon_masters', [], ['id' => $m2, 'nama' => 'Murajaah', 'kategori' => 'tahfidz', 'jenis_input' => 'checkbox'], $adm);
check('ubah jenis input master yang terpakai -> 409', $c === 409);

// Verifikasi langsung di DB
$pdo = new PDO('sqlite:' . $dir . '/data/portalwali.sqlite');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$logsT1 = (int)$pdo->query("SELECT COUNT(*) FROM monitoring_logs WHERE program_task_id = '$pt1'")->fetchColumn();
check('tepat 1 log untuk tugas checkbox hari ini', $logsT1 === 1, "n=$logsT1");
$txt = (string)$pdo->query("SELECT nilai_teks FROM monitoring_logs WHERE program_task_id = '$pt3' AND entry_no = 1")->fetchColumn();
check('XSS: tag script dibuang dari catatan', strpos($txt, '<script') === false && $txt !== '', $txt);
$snap = $pdo->query("SELECT target_snapshot FROM monitoring_logs WHERE program_task_id = '$pt2'")->fetchColumn();
check('log lama menyimpan snapshot target 5 (bukan 10)', (float)$snap === 5.0, var_export($snap, true));
$aud = (int)$pdo->query('SELECT COUNT(*) FROM monitoring_audit_logs')->fetchColumn();
check('audit log tercatat', $aud >= 8, "n=$aud");
$mig = (int)$pdo->query("SELECT COUNT(*) FROM schema_migrations WHERE version='001_monitoring'")->fetchColumn();
check('migration tercatat sekali', $mig === 1);

echo "\nHasil: $ok lolos, $fail gagal\n";
if ($fail && is_file($dir . '/err.log')) echo "--- err.log ---\n" . substr((string)file_get_contents($dir . '/err.log'), -1500) . "\n";
proc_terminate($proc);
exit($fail ? 1 : 0);
