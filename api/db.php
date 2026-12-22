<?php
/**
 * Portal Wali Gabungan — SQLite storage & ownership verification helpers.
 */

function db(): PDO {
    static $pdo = null;
    if ($pdo !== null) return $pdo;

    if (!is_dir(PORTAL_DATA_DIR)) {
        @mkdir(PORTAL_DATA_DIR, 0755, true);
    }

    $pdo = new PDO('sqlite:' . PORTAL_DB_PATH, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    initSchema($pdo);
    return $pdo;
}

function initSchema(PDO $pdo): void {
    $pdo->exec('
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT NOT NULL UNIQUE COLLATE NOCASE,
            role TEXT NOT NULL,
            nama TEXT NOT NULL,
            no_wa TEXT DEFAULT "",
            password_hash TEXT NOT NULL,
            password_changed INTEGER NOT NULL DEFAULT 0,
            aktif INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS wali_children (
            id TEXT PRIMARY KEY,
            wali_id TEXT NOT NULL,
            nis TEXT DEFAULT "",
            nama_santri TEXT NOT NULL,
            kelas TEXT DEFAULT "",
            tahfidz_santri_id TEXT DEFAULT "",
            keuangan_santri_id TEXT DEFAULT "",
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (wali_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_children_wali ON wali_children(wali_id);
        CREATE INDEX IF NOT EXISTS idx_children_nis ON wali_children(nis);

        CREATE TABLE IF NOT EXISTS rate_limits (
            k TEXT PRIMARY KEY,
            cnt INTEGER NOT NULL,
            reset_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_settings (
            k TEXT PRIMARY KEY,
            v TEXT NOT NULL
        );
    ');

    seedInitialData($pdo);
    runMigrations($pdo);
}

/* Migration bernomor: file api/migrations/NNN_nama.php mengembalikan array
   pernyataan SQL (portabel SQLite + MySQL). Tiap versi dijalankan sekali dan
   dicatat di schema_migrations. Hanya menambah tabel/kolom baru; data lama tidak diubah. */
function runMigrations(PDO $pdo): void {
    $driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    $pdo->exec('CREATE TABLE IF NOT EXISTS schema_migrations (version VARCHAR(100) NOT NULL PRIMARY KEY, applied_at VARCHAR(32) NOT NULL)');
    $done = $pdo->query('SELECT version FROM schema_migrations')->fetchAll(PDO::FETCH_COLUMN);
    $files = glob(__DIR__ . '/migrations/*.php') ?: [];
    sort($files);
    foreach ($files as $file) {
        $version = basename($file, '.php');
        if (in_array($version, $done, true)) continue;
        $statements = require $file;
        if (!is_array($statements)) continue;
        $tx = $driver === 'sqlite'; // DDL MySQL auto-commit, transaksi tidak berguna di sana
        if ($tx) $pdo->beginTransaction();
        try {
            foreach ($statements as $sql) $pdo->exec($sql);
            $pdo->prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')->execute([$version, date('c')]);
            if ($tx && $pdo->inTransaction()) $pdo->commit();
        } catch (Throwable $e) {
            if ($tx && $pdo->inTransaction()) $pdo->rollBack();
            error_log('[portalwali] migration ' . $version . ' gagal: ' . $e->getMessage());
            throw $e;
        }
    }
}

/* Katalog fitur frontend wali yang bisa diaktifkan/nonaktifkan admin
   (tab Pengaturan). Kunci dipakai apa adanya di frontend (state.features)
   dan di sini; tersimpan di app_settings sebagai feat_<kunci> = '1'/'0'.
   'parent' = fitur induk: fitur anak hanya efektif bila induknya aktif.
   Tab Beranda & Akun sengaja TIDAK ada di katalog — keduanya jalan keluar
   minimum agar wali tidak terkunci dari aplikasi saat semua fitur mati. */
function waliFeatureCatalog(): array {
    return [
        'tahfidz' => ['label' => 'Tab & Menu Tahfidz', 'group' => 'Modul Utama'],
        'keuangan' => ['label' => 'Tab & Menu Keuangan', 'group' => 'Modul Utama'],
        'monitoring' => ['label' => 'Tab & Menu Monitoring Santri', 'desc' => 'Mutabaah harian santri yang diisi wali', 'group' => 'Modul Utama'],
        'monitoring_grafik' => ['label' => 'Grafik Perkembangan Monitoring', 'desc' => 'Grafik harian & per tugas anak sendiri di sisi wali', 'group' => 'Menu Monitoring', 'parent' => 'monitoring'],
        'beranda_saldo' => ['label' => 'Saldo di Beranda', 'desc' => 'Hero total saldo + chip Uang Saku / Tabungan / Tagihan Lain', 'group' => 'Beranda', 'parent' => 'keuangan'],
        'beranda_tagihan' => ['label' => 'Tagihan Bulan Berjalan di Beranda', 'desc' => 'Kartu tagihan bulan ini, tunggakan & progress pembayaran', 'group' => 'Beranda', 'parent' => 'keuangan'],
        'beranda_ringkasan_tahfidz' => ['label' => 'Ringkasan Tahfidz di Beranda', 'group' => 'Beranda', 'parent' => 'tahfidz'],
        'tahfidz_blok' => ['label' => 'Blok Hafalan', 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'tahfidz_ziyadah' => ['label' => 'Ziyadah Hafalan', 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'tahfidz_bacaan' => ['label' => 'Ziyadah Bacaan', 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'tahfidz_tahsin' => ['label' => 'Tahsin', 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'tahfidz_mutqin' => ['label' => "Tasmi' 1 Juz (Mutqin)", 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'tahfidz_murojaah' => ['label' => 'Murojaah Harian', 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'tahfidz_kehadiran' => ['label' => 'Kehadiran', 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'tahfidz_talim' => ['label' => 'Jurnal Talim', 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'tahfidz_raport' => ['label' => 'Raport', 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'tahfidz_catatan' => ['label' => 'Catatan Ustadz', 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'tahfidz_profil' => ['label' => 'Profil Santri', 'desc' => 'Data diri santri, halaqah & ustadz pengampu di menu Tahfidz', 'group' => 'Menu Tahfidz', 'parent' => 'tahfidz'],
        'keu_tagihan' => ['label' => 'Biaya Tagihan', 'group' => 'Menu Keuangan', 'parent' => 'keuangan'],
        'keu_mutasi_uang_saku' => ['label' => 'Mutasi Uang Saku', 'group' => 'Menu Keuangan', 'parent' => 'keuangan'],
        'keu_mutasi_tabungan' => ['label' => 'Mutasi Tabungan', 'group' => 'Menu Keuangan', 'parent' => 'keuangan'],
        'keu_mutasi_tagihan_lain' => ['label' => 'Mutasi Tagihan Lain', 'group' => 'Menu Keuangan', 'parent' => 'keuangan'],
        'keu_riwayat' => ['label' => 'Riwayat Pembayaran', 'group' => 'Menu Keuangan', 'parent' => 'keuangan'],
        'keu_rekening' => ['label' => 'No. Rekening', 'desc' => 'Rekening resmi pondok untuk transfer + fitur salin nomor', 'group' => 'Menu Keuangan', 'parent' => 'keuangan'],
        'keu_kepulangan' => ['label' => 'Kartu Kepulangan', 'desc' => 'Termasuk rencana bayar & angsuran kepulangan', 'group' => 'Menu Keuangan', 'parent' => 'keuangan'],
    ];
}

/* Nilai mentah satu fitur: kunci belum ada di DB (instalasi lama) = aktif. */
function waliFeatureRawOn(array $settings, string $key): bool {
    $v = $settings['feat_' . $key] ?? null;
    return $v === null ? true : ((string)$v === '1');
}

/* Efektif: fitur aktif dan semua induknya aktif. */
function waliFeatureOn(array $settings, string $key): bool {
    $catalog = waliFeatureCatalog();
    $seen = [];
    $cur = $key;
    while ($cur !== null && isset($catalog[$cur]) && !isset($seen[$cur])) {
        $seen[$cur] = true;
        if (!waliFeatureRawOn($settings, $cur)) return false;
        $cur = $catalog[$cur]['parent'] ?? null;
    }
    return true;
}

/* Peta kunci => bool efektif, dikirim ke frontend sebagai settings.features. */
function waliFeatureMap(array $settings): array {
    $out = [];
    foreach (array_keys(waliFeatureCatalog()) as $k) $out[$k] = waliFeatureOn($settings, $k);
    return $out;
}

/* Tolak pemanggilan API oleh wali untuk fitur yang dinonaktifkan admin.
   Admin lolos agar pratinjau tetap bisa memuat data (tampilannya di
   frontend tetap mengikuti toggle, sama persis dengan yang dilihat wali).
   Kode 'feature_disabled' bukan session_expired: frontend tidak logout. */
function guardWaliFeature(array $user, string $key): void {
    if (($user['role'] ?? '') !== 'wali') return;
    if (waliFeatureOn(getAppSettings(), $key)) return;
    $catalog = waliFeatureCatalog();
    $label = $catalog[$key]['label'] ?? $key;
    err("Fitur {$label} sedang tidak aktif. Silakan hubungi admin pondok bila membutuhkan data ini.", 403, 'feature_disabled');
}

function seedInitialData(PDO $pdo): void {
    $adminCount = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn();
    if ($adminCount === 0) {
        $now = date('c');
        $adminUser = cfg('ADMIN_USERNAME', 'admin');
        $adminPass = cfg('ADMIN_PASSWORD', 'admin123');
        $stmt = $pdo->prepare('INSERT INTO users (id, username, role, nama, no_wa, password_hash, password_changed, aktif, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?)');
        $stmt->execute([
            uid('usr'),
            $adminUser,
            'admin',
            'Administrator Pondok',
            '',
            password_hash($adminPass, PASSWORD_DEFAULT),
            $now,
            $now,
        ]);
    }

    $defaults = [
        'nama_pesantren' => 'Pondok Pesantren Ash-Shiddiq',
        'subjudul' => 'Portal Wali Santri Terpadu',
        /* Setting sertifikat Monitoring (tab Pengaturan): ambang %, izin wali unduh sendiri, penandatangan. */
        'mon_cert_min_persen' => '75',
        'mon_cert_wali_unduh' => '1',
        'mon_cert_penandatangan_nama' => '',
        'mon_cert_penandatangan_jabatan' => '',
    ];
    // Semua fitur wali default aktif; INSERT OR IGNORE tidak menimpa pilihan admin.
    foreach (array_keys(waliFeatureCatalog()) as $featKey) {
        $defaults['feat_' . $featKey] = '1';
    }
    $stmt = $pdo->prepare('INSERT OR IGNORE INTO app_settings (k, v) VALUES (?, ?)');
    foreach ($defaults as $k => $v) {
        $stmt->execute([$k, $v]);
    }
}

function getAppSettings(): array {
    $rows = db()->query('SELECT k, v FROM app_settings')->fetchAll();
    $out = [];
    foreach ($rows as $r) $out[$r['k']] = $r['v'];
    return $out;
}

function saveAppSettings(array $pairs): void {
    $stmt = db()->prepare('INSERT INTO app_settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v');
    foreach ($pairs as $k => $v) {
        $stmt->execute([(string)$k, trim((string)$v)]);
    }
}

function rateCheck(string $key, int $max, int $windowSec): bool {
    $now = time();
    $pdo = db();
    $pdo->prepare('DELETE FROM rate_limits WHERE reset_at < ?')->execute([$now]);
    $stmt = $pdo->prepare('SELECT cnt, reset_at FROM rate_limits WHERE k = ?');
    $stmt->execute([$key]);
    $row = $stmt->fetch();
    if (!$row) return true;
    return ((int)$row['cnt'] < $max) || ((int)$row['reset_at'] <= $now);
}

function rateHit(string $key, int $windowSec): void {
    $now = time();
    $pdo = db();
    $stmt = $pdo->prepare('SELECT cnt, reset_at FROM rate_limits WHERE k = ?');
    $stmt->execute([$key]);
    $row = $stmt->fetch();
    if (!$row || (int)$row['reset_at'] <= $now) {
        $pdo->prepare('INSERT OR REPLACE INTO rate_limits (k, cnt, reset_at) VALUES (?, 1, ?)')
            ->execute([$key, $now + $windowSec]);
    } else {
        $pdo->prepare('UPDATE rate_limits SET cnt = cnt + 1 WHERE k = ?')
            ->execute([$key]);
    }
}

function findUserForLogin(string $loginInput): ?array {
    $clean = trim($loginInput);
    if ($clean === '') return null;
    $pdo = db();

    $stmt = $pdo->prepare('SELECT * FROM users WHERE username = ? LIMIT 1');
    $stmt->execute([$clean]);
    $row = $stmt->fetch();
    if ($row) return $row;

    $phone = normalizePhone($clean);
    if ($phone !== '' && strlen($phone) >= 8) {
        $stmt = $pdo->prepare("SELECT * FROM users WHERE role = 'wali' AND (no_wa = ? OR username = ?) LIMIT 1");
        $stmt->execute([$phone, $phone]);
        $row = $stmt->fetch();
        if ($row) return $row;
    }
    return null;
}

function requireAuth(): array {
    $tk = bearerToken();
    if ($tk === '') err('Sesi tidak ditemukan. Silakan login.', 401, 'session_expired');
    $payload = verifyToken($tk);
    if (!$payload) err('Sesi tidak valid atau kedaluwarsa. Silakan login kembali.', 401, 'session_expired');

    $stmt = db()->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$payload['uid']]);
    $user = $stmt->fetch();
    if (!$user || (int)$user['aktif'] !== 1) err('Akun tidak aktif atau tidak ditemukan.', 401, 'session_expired');
    return $user;
}

function requireAdmin(): array {
    $user = requireAuth();
    if ($user['role'] !== 'admin') err('Akses khusus admin.', 403);
    return $user;
}

function publicUser(array $u): array {
    return [
        'id' => $u['id'],
        'username' => $u['username'],
        'role' => $u['role'],
        'nama' => $u['nama'],
        'no_wa' => $u['no_wa'],
        'password_changed' => (bool)$u['password_changed'],
        'aktif' => (bool)$u['aktif'],
    ];
}

function getWaliChildren(string $waliId): array {
    $stmt = db()->prepare('SELECT * FROM wali_children WHERE wali_id = ? ORDER BY nama_santri ASC');
    $stmt->execute([$waliId]);
    return $stmt->fetchAll();
}

/**
 * Validasi isolasi data: wali HANYA boleh mengakses anak miliknya sendiri.
 * Admin diperbolehkan memanggil endpoint wali hanya saat pratinjau lewat child_id valid.
 */
function assertWaliOwnsChild(array $user, string $childId): array {
    $childId = trim($childId);
    if ($user['role'] === 'wali') {
        if ($childId === '') {
            $children = getWaliChildren($user['id']);
            if (!$children) err('Akun Anda belum terhubung ke data santri. Hubungi admin pondok.', 404);
            return $children[0];
        }
        $stmt = db()->prepare('SELECT * FROM wali_children WHERE id = ? AND wali_id = ? LIMIT 1');
        $stmt->execute([$childId, $user['id']]);
        $row = $stmt->fetch();
        if (!$row) err('Akses ditolak: santri tidak terdaftar pada akun wali ini.', 403);
        return $row;
    }

    if ($childId === '') err('Parameter child_id wajib diisi.', 400);
    $stmt = db()->prepare('SELECT * FROM wali_children WHERE id = ? LIMIT 1');
    $stmt->execute([$childId]);
    $row = $stmt->fetch();
    if (!$row) err('Data anak tidak ditemukan.', 404);
    return $row;
}
