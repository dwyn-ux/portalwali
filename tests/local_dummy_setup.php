<?php
/**
 * Siapkan salinan sementara aplikasi dengan DB dummy untuk uji manual di browser.
 * Pakai: php tests/local_dummy_setup.php [folder-tujuan]
 * Tidak menyentuh data/portalwali.sqlite asli maupun api/.env asli.
 */
$src = dirname(__DIR__);
$dst = $argv[1] ?? (sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'portalwali-dummy');
if (is_dir($dst)) {
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dst, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($it as $f) { $f->isDir() ? @rmdir($f->getPathname()) : @unlink($f->getPathname()); }
}
@mkdir($dst, 0777, true);

function copyTree(string $from, string $to, array $skip = []): void {
    @mkdir($to, 0777, true);
    foreach (scandir($from) as $n) {
        if ($n === '.' || $n === '..' || in_array($n, $skip, true)) continue;
        $a = $from . DIRECTORY_SEPARATOR . $n;
        $b = $to . DIRECTORY_SEPARATOR . $n;
        is_dir($a) ? copyTree($a, $b, $skip) : copy($a, $b);
    }
}
copyTree($src . '/api', $dst . '/api', ['.env', 'error.log', '.secret']);
copyTree($src . '/assets', $dst . '/assets');
foreach (['index.html', 'sw.js', 'manifest.json'] as $f) copy($src . '/' . $f, $dst . '/' . $f);
@mkdir($dst . '/data', 0777, true);

file_put_contents($dst . '/api/.env', implode("\n", [
    'TAHFIDZ_API_URL=http://127.0.0.1:9/api/index.php',
    'KEUANGAN_API_URL=http://127.0.0.1:9/api.php',
    'PORTAL_WALI_KEY=dummy-key-lokal',
    'APP_SECRET=' . bin2hex(random_bytes(32)),
    'APP_TIMEZONE=Asia/Jakarta',
    'ADMIN_USERNAME=admin',
    'ADMIN_PASSWORD=admin123',
    'DEFAULT_WALI_PASSWORD=12345678',
    '',
]));

// Buat skema + migration lewat kode aplikasi sendiri (pada salinan).
require $dst . '/api/config.php';
require $dst . '/api/db.php';
$pdo = db();
$now = date('c');
$mkUser = function (string $id, string $user, string $role, string $nama, string $pass) use ($pdo, $now) {
    $pdo->prepare('INSERT INTO users (id,username,role,nama,no_wa,password_hash,password_changed,aktif,created_at,updated_at) VALUES (?,?,?,?,?,?,1,1,?,?)')
        ->execute([$id, $user, $role, $nama, '', password_hash($pass, PASSWORD_DEFAULT), $now, $now]);
};
$mkChild = function (string $id, string $wali, string $nis, string $nama, string $kelas, string $tid) use ($pdo, $now) {
    $pdo->prepare('INSERT INTO wali_children (id,wali_id,nis,nama_santri,kelas,tahfidz_santri_id,keuangan_santri_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
        ->execute([$id, $wali, $nis, $nama, $kelas, $tid, '', $now, $now]);
};
$pdo->exec("DELETE FROM users WHERE username IN ('dadmin','dwali1','dwali2')");
$mkUser('usr_dadmin', 'dadmin', 'admin', 'Admin Dummy', 'admin123');
$mkUser('wal_d1', 'dwali1', 'wali', 'Wali Dummy Satu', 'wali123');
$mkUser('wal_d2', 'dwali2', 'wali', 'Wali Dummy Dua', 'wali123');
$mkChild('chd_d1', 'wal_d1', 'D001', 'Ahmad Dummy', '7A', 'th_d1');
$mkChild('chd_d2', 'wal_d1', 'D002', 'Aisyah Dummy', '8B', 'th_d2');
$mkChild('chd_d3', 'wal_d2', 'D003', 'Umar Dummy', '7A', 'th_d3');

echo "Salinan dummy siap di: $dst\n";
echo "Jalankan: php -S 127.0.0.1:8090 -t \"$dst\"\n";
