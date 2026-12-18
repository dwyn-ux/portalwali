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
// Uji verifikasi laporan (mon_verify) + daftar log (mon_logs)
$today = date('Y-m-d');
$end = date('Y-m-d', strtotime('+7 days'));
[$c, $d] = req('POST', 'login', [], ['username' => 'tadmin', 'password' => 'AdminUji-1']);
$adm = $d['token'] ?? '';
[$c, $d] = req('POST', 'login', [], ['username' => 'tw1', 'password' => 'WaliUji-1']);
$w1 = $d['token'] ?? '';
check('login admin', $adm !== '');
[$c, $d] = req('POST', 'mon_programs', [], ['nama' => 'Program Verif', 'tanggal_mulai' => $today, 'tanggal_selesai' => $end, 'status' => 'aktif'], $adm);
$pid = $d['id'] ?? '';
[$c, $d] = req('POST', 'mon_masters', [], ['nama' => 'Tugas Verif', 'kategori' => 'ibadah_wajib', 'jenis_input' => 'checkbox'], $adm);
$m = $d['id'] ?? '';
[$c, $d] = req('POST', 'mon_program_tasks', [], ['program_id' => $pid, 'task_master_id' => $m, 'perlu_verifikasi' => true], $adm);
$pt = $d['id'] ?? '';
[$c, $d] = req('POST', 'mon_enroll', [], ['program_id' => $pid, 'mode' => 'ids', 'child_ids' => ['chd_t1']], $adm);
check('daftarkan santri', ($d['ditambahkan'] ?? -1) === 1, json_encode($d));
[$c, $d] = req('POST', 'mon_submit', ['child_id' => 'chd_t1'], ['program_task_id' => $pt, 'tanggal' => $today, 'nilai' => true], $w1);
check('submit dengan perlu_verifikasi -> status menunggu_verifikasi', $c === 200 && ($d['status'] ?? '') === 'menunggu_verifikasi', "code=$c " . json_encode($d));
$logId = $d['id'] ?? '';
[$c] = req('POST', 'mon_verify', [], ['log_id' => $logId, 'status' => 'nonsense'], $adm);
check('verifikasi status invalid -> 400', $c === 400, "code=$c");
[$c] = req('POST', 'mon_verify', [], ['log_id' => $logId], $w1);
check('verifikasi oleh wali -> 403', $c === 403, "code=$c");
[$c] = req('POST', 'mon_verify', [], ['log_id' => 'log_nope', 'status' => 'terverifikasi'], $adm);
check('verifikasi log tidak ada -> 404', $c === 404, "code=$c");
[$c, $d] = req('POST', 'mon_verify', [], ['log_id' => $logId, 'status' => 'terverifikasi', 'catatan' => 'Sudah sesuai'], $adm);
check('verifikasi log menunggu -> 200', $c === 200, "code=$c " . json_encode($d));
[$c] = req('POST', 'mon_verify', [], ['log_id' => $logId, 'status' => 'perlu_perbaikan'], $adm);
check('verifikasi ulang setelah terverifikasi -> 409', $c === 409, "code=$c");
[$c, $d] = req('GET', 'mon_logs', ['program_id' => $pid], null, $adm);
check('mon_logs daftar logs', $c === 200 && count($d['list'] ?? []) >= 1, json_encode($d));
$found = null;
foreach (($d['list'] ?? []) as $r) { if (($r['id'] ?? '') === $logId) $found = $r; }
check('mon_logs: log terverifikasi punya verifikasi_status', ($found['verifikasi_status'] ?? null) === 'terverifikasi', json_encode($found));
[$c] = req('GET', 'mon_logs', ['program_id' => $pid], null, $w1);
check('mon_logs oleh wali -> 403', $c === 403, "code=$c");
[$c] = req('GET', 'mon_logs', [], null, $adm);
check('mon_logs tanpa program_id -> 400', $c === 400, "code=$c");

// Dashboard: menunggu verifikasi kini 0
[$c, $d] = req('GET', 'mon_dashboard', ['program_id' => $pid], null, $adm);
check('dashboard: menunggu verifikasi = 0', $c === 200 && ($d['ringkasan']['menunggu_verifikasi'] ?? -1) === 0, json_encode($d['ringkasan'] ?? null));

