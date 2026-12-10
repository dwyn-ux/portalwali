<?php
/**
 * Portal Wali Gabungan — REST API entry point.
 * Menggabungkan data Tahfidzku + Keuangan untuk wali santri dengan isolasi ketat per akun.
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/upstream.php';

/* URL gambar profil Keuangan (logo/ttd/cap) dikirim relatif terhadap origin
   server Keuangan — jadikan absolut supaya tampil dari origin Portal Wali. */
function absolutizeProfilImages($data) {
    if (!is_array($data)) return $data;
    $profil = $data['keuangan']['profil'] ?? ($data['kepulangan']['profil'] ?? ($data['profil'] ?? null));
    if (!is_array($profil)) return $data;
    $p = parse_url(KEUANGAN_API_URL);
    if (empty($p['scheme']) || empty($p['host'])) return $data;
    $origin = $p['scheme'] . '://' . $p['host'] . (isset($p['port']) ? ':' . $p['port'] : '');
    $abs = function ($v) use ($origin) {
        $v = trim((string)$v);
        if ($v === '' || preg_match('#^(https?:)?//#i', $v) || $v[0] === '/' || $v[0] === 'data:') return $v;
        return $origin . '/' . $v;
    };
    foreach (['logo', 'ttd_mudir', 'ttd_bendahara', 'cap'] as $k) {
        if (isset($profil[$k])) $profil[$k] = $abs($profil[$k]);
    }
    if (isset($data['keuangan']['profil'])) $data['keuangan']['profil'] = $profil;
    elseif (isset($data['kepulangan']['profil'])) $data['kepulangan']['profil'] = $profil;
    else $data['profil'] = $profil;
    return $data;
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    switch ($action) {

        /* ---------------- PUBLIC INFO ---------------- */
        case 'public':
            $settings = getAppSettings();
            send([
                'nama_pesantren' => $settings['nama_pesantren'] ?? 'Pondok Pesantren',
                'subjudul' => $settings['subjudul'] ?? 'Portal Wali Santri Terpadu',
            ]);
            break;

        /* ---------------- AUTH ---------------- */
        case 'login':
            if ($method !== 'POST') err('Method not allowed', 405);
            $b = body();
            $username = trim((string)($b['username'] ?? ''));
            $password = (string)($b['password'] ?? '');
            if ($username === '' || $password === '') err('Username / No. WA dan password wajib diisi.', 400);

            $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
            $rlKey = 'login_' . $ip . '|' . strtolower($username);
            if (!rateCheck($rlKey, 5, 300)) {
                err('Terlalu banyak percobaan login gagal. Coba lagi dalam 5 menit.', 429);
            }

            $u = findUserForLogin($username);
            if (!$u || (int)$u['aktif'] !== 1 || !password_verify($password, $u['password_hash'])) {
                rateHit($rlKey, 300);
                err('Username / No. WA atau password salah.', 401);
            }

            $children = $u['role'] === 'wali' ? getWaliChildren($u['id']) : [];
            send([
                'token' => makeToken($u),
                'user' => publicUser($u),
                'children' => $children,
                'settings' => getAppSettings(),
            ]);
            break;

        case 'me':
            $u = requireAuth();
            $children = $u['role'] === 'wali' ? getWaliChildren($u['id']) : [];
            $res = [
                'user' => publicUser($u),
                'children' => $children,
                'settings' => getAppSettings(),
            ];
            if ($u['role'] === 'admin') {
                $defaultAdminPass = cfg('ADMIN_PASSWORD', 'admin123');
                $res['is_default_admin_password'] = password_verify($defaultAdminPass, $u['password_hash']);
            }
            send($res);
            break;

        case 'password':
            if ($method !== 'POST') err('Method not allowed', 405);
            $u = requireAuth();
            $b = body();
            $old = (string)($b['old'] ?? '');
            $new = (string)($b['new'] ?? '');
            if (!password_verify($old, $u['password_hash'])) err('Password lama tidak sesuai.', 400);
            if (strlen($new) < 6) err('Password baru minimal 6 karakter.', 400);
            db()->prepare('UPDATE users SET password_hash = ?, password_changed = 1, updated_at = ? WHERE id = ?')
                ->execute([password_hash($new, PASSWORD_DEFAULT), date('c'), $u['id']]);
            send(['ok' => true]);
            break;

        /* Edit profil wali sendiri: nama bebas; ganti No. WA (= username login)
           wajib password saat ini + nomor belum dipakai akun lain. Field anak
           (nama santri/NIS/kelas/tautan upstream) TIDAK bisa diubah dari sini. */
        case 'profile':
            if ($method !== 'POST') err('Method not allowed', 405);
            $u = requireAuth();
            if ($u['role'] !== 'wali') err('Menu profil hanya untuk akun wali.', 403);
            $b = body();
            $nama = trim(strip_tags((string)($b['nama'] ?? $u['nama'])));
            if (strlen($nama) < 2 || strlen($nama) > 80) err('Nama wajib diisi (2–80 karakter).', 400);

            $rawWa = preg_replace('/\D+/', '', (string)($b['no_wa'] ?? ''));
            $newWa = '';
            if ($rawWa !== '') {
                if (strpos($rawWa, '0') === 0) $rawWa = '62' . substr($rawWa, 1);
                elseif (strpos($rawWa, '8') === 0) $rawWa = '62' . $rawWa;
                if (!preg_match('/^62\d{8,13}$/', $rawWa)) err('Nomor WA tidak valid. Gunakan format 08xx atau 628xx (8–13 digit setelah 62).', 400);
                $newWa = $rawWa;
            }
            $oldWa = normalizePhone((string)($u['no_wa'] ?? ''));
            $phoneChanged = $newWa !== '' && $newWa !== $oldWa;

            if ($phoneChanged) {
                if (!password_verify((string)($b['password'] ?? ''), $u['password_hash'])) {
                    err('Kata sandi saat ini wajib diisi benar untuk mengganti nomor HP.', 400);
                }
                $st = db()->prepare("SELECT id FROM users WHERE id <> ? AND (username = ? OR no_wa = ?) LIMIT 1");
                $st->execute([$u['id'], $newWa, $newWa]);
                if ($st->fetch()) err('Nomor tersebut sudah dipakai akun lain. Hubungi admin bila ini nomor Anda yang lama.', 409);
            }

            $usernameBaru = $u['username'];
            if ($phoneChanged) {
                $unameDigits = preg_replace('/\D+/', '', (string)$u['username']);
                // Username akun wali pada dasarnya nomor HP — ikut diganti bila memang berbasis nomor.
                if ($unameDigits !== '' && (strpos($unameDigits, '62') === 0 || strpos($unameDigits, '0') === 0 || strpos($unameDigits, '8') === 0)) {
                    $usernameBaru = $newWa;
                }
            }

            $pdo = db();
            $pdo->beginTransaction();
            try {
                $pdo->prepare('UPDATE users SET nama = ?, username = ?, no_wa = ?, updated_at = ? WHERE id = ? AND role = \'wali\'')
                    ->execute([$nama, $usernameBaru, $phoneChanged ? $newWa : $u['no_wa'], date('c'), $u['id']]);
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
            $st = $pdo->prepare('SELECT * FROM users WHERE id = ?');
            $st->execute([$u['id']]);
            send(['ok' => true, 'user' => publicUser($st->fetch())]);
            break;

        /* Proxy gambar profil server Keuangan (logo/ttd/cap) untuk keperluan
           render JPG kartu di browser: same-origin agar canvas tidak tercemar.
           Token sesi lewat query &tk= (elemen <img> tidak bisa mengirim header).
           Path dibatasi ketat ke assets/img/*.{png,jpg,jpeg,gif,webp,svg} —
           file-file yang memang publik statis di server Keuangan. */
        case 'keu_image':
            $tk = (string)($_GET['tk'] ?? '');
            if ($tk === '' || !verifyToken($tk)) err('Sesi tidak valid.', 401);
            $path = str_replace('\\', '/', trim((string)($_GET['path'] ?? '')));
            if (!preg_match('#^assets/img/[A-Za-z0-9._-]+$#', $path)
                || !preg_match('/\.(png|jpe?g|gif|webp|svg)$/i', $path)) {
                err('File tidak diizinkan.', 403);
            }
            $pU = parse_url(KEUANGAN_API_URL);
            if (empty($pU['scheme']) || empty($pU['host'])) err('Server gambar tidak terkonfigurasi.', 500);
            $origin = $pU['scheme'] . '://' . $pU['host'] . (isset($pU['port']) ? ':' . $pU['port'] : '');
            $ch = curl_init($origin . '/' . $path);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_CONNECTTIMEOUT => 4,
                CURLOPT_TIMEOUT => 12,
                CURLOPT_HTTPHEADER => ['Accept: image/*'],
            ]);
            $bodyImg = curl_exec($ch);
            $statusImg = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $ctypeImg = (string)curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
            if (PHP_VERSION_ID < 80000) curl_close($ch);
            if ($bodyImg === false || $statusImg !== 200) err('Gambar tidak ditemukan.', 404);
            if (!preg_match('#^image/#i', $ctypeImg)) $ctypeImg = 'application/octet-stream';
            header('Content-Type: ' . $ctypeImg);
            header('Cache-Control: private, max-age=3600');
            header('Content-Length: ' . strlen($bodyImg));
            echo $bodyImg;
            exit;

        /* ---------------- WALI: CHILDREN & UNIFIED DATA ---------------- */
        case 'children':
            $u = requireAuth();
            if ($u['role'] === 'wali') {
                send(['children' => getWaliChildren($u['id'])]);
            }
            $rows = db()->query('SELECT * FROM wali_children ORDER BY nama_santri ASC')->fetchAll();
            send(['children' => $rows]);
            break;

        case 'overview':
            $u = requireAuth();
            $child = assertWaliOwnsChild($u, (string)($_GET['child_id'] ?? ''));
            $tahfidzRes = fetchTahfidzWaliData($child);
            $tahun = trim((string)($_GET['tahun'] ?? ''));
            $keuRes = fetchKeuanganWali($child, 'ringkas', $tahun !== '' ? ['tahun' => $tahun] : []);
            send([
                'child' => $child,
                'tahfidz' => $tahfidzRes,
                'keuangan' => $keuRes,
            ]);
            break;

        case 'tahfidz':
            $u = requireAuth();
            $child = assertWaliOwnsChild($u, (string)($_GET['child_id'] ?? ''));
            $res = fetchTahfidzWaliData($child);
            if (!$res['ok']) err($res['error'] ?? 'Gagal memuat data tahfidz.', $res['status'] ?: 502);
            send([
                'child' => $child,
                'tahfidz' => $res['data'],
            ]);
            break;

        case 'keuangan':
            $u = requireAuth();
            $child = assertWaliOwnsChild($u, (string)($_GET['child_id'] ?? ''));
            $sub = (string)($_GET['sub'] ?? 'ringkas');
            $allowedSub = ['ringkas', 'tagihan', 'mutasi', 'kepulangan', 'tahun'];
            if (!in_array($sub, $allowedSub, true)) err('Sub-endpoint keuangan tidak dikenal.', 400);

            $query = [];
            foreach (['tahun', 'periode', 'status', 'akun', 'dari', 'sampai', 'arah'] as $k) {
                if (isset($_GET[$k]) && $_GET[$k] !== '') $query[$k] = (string)$_GET[$k];
            }
            $res = fetchKeuanganWali($child, $sub, $query);
            if (!$res['ok']) err($res['error'] ?? 'Gagal memuat data keuangan.', $res['status'] ?: 502);
            send(absolutizeProfilImages([
                'child' => $child,
                'keuangan' => $res['data'],
            ]));
            break;

        case 'keuangan_kepulangan':
            if ($method !== 'POST') err('Method not allowed', 405);
            $u = requireAuth();
            $child = assertWaliOwnsChild($u, (string)($_GET['child_id'] ?? ''));
            $b = body();
            $tahun = trim((string)($_GET['tahun'] ?? ''));
            $res = fetchKeuanganWali($child, 'kepulangan', $tahun !== '' ? ['tahun' => $tahun] : [], $b);
            if (!$res['ok']) err($res['error'] ?? 'Gagal menyimpan data kepulangan.', $res['status'] ?: 400);
            send(absolutizeProfilImages([
                'child' => $child,
                'kepulangan' => $res['data'],
            ]));
            break;

        /* ---------------- ADMIN: SYNC & WALI MANAGEMENT ---------------- */
        case 'admin_settings':
            requireAdmin();
            if ($method === 'GET') {
                send(['settings' => getAppSettings()]);
            }
            if ($method === 'PUT' || $method === 'POST') {
                $b = body();
                $allowed = [];
                if (isset($b['nama_pesantren'])) $allowed['nama_pesantren'] = (string)$b['nama_pesantren'];
                if (isset($b['subjudul'])) $allowed['subjudul'] = (string)$b['subjudul'];
                saveAppSettings($allowed);
                send(['ok' => true, 'settings' => getAppSettings()]);
            }
            err('Method not allowed', 405);
            break;

        case 'admin_sync_preview':
            requireAdmin();
            $tahfidzRes = fetchTahfidzSantriList();
            $keuanganRes = fetchKeuanganSantriList();
            $tList = ($tahfidzRes['ok'] && is_array($tahfidzRes['data']['santri'] ?? null)) ? $tahfidzRes['data']['santri'] : [];
            $kList = ($keuanganRes['ok'] && is_array($keuanganRes['data']['list'] ?? null)) ? $keuanganRes['data']['list'] : [];

            $existing = db()->query('SELECT * FROM wali_children')->fetchAll();
            $byTahfidz = [];
            $byKeuangan = [];
            foreach ($existing as $ex) {
                if ($ex['tahfidz_santri_id'] !== '') $byTahfidz[$ex['tahfidz_santri_id']] = $ex;
                if ($ex['keuangan_santri_id'] !== '') $byKeuangan[$ex['keuangan_santri_id']] = $ex;
            }

            $kByNis = [];
            $kByName = [];
            foreach ($kList as $k) {
                $nis = trim((string)($k['nis'] ?? ''));
                if ($nis !== '') $kByNis[strtolower($nis)] = $k;
                $nm = normalizeName((string)($k['nama'] ?? ''));
                if ($nm !== '') $kByName[$nm][] = $k;
            }

            $matches = [];
            $matchedKeuanganIds = [];
            foreach ($tList as $t) {
                $tNis = trim((string)($t['nis'] ?? ''));
                $tName = normalizeName((string)($t['nama'] ?? ''));
                $kMatch = null;
                $matchBy = 'unmatched';
                if ($tNis !== '' && isset($kByNis[strtolower($tNis)])) {
                    $kMatch = $kByNis[strtolower($tNis)];
                    $matchBy = 'nis';
                } elseif ($tName !== '' && isset($kByName[$tName]) && count($kByName[$tName]) === 1) {
                    $kMatch = $kByName[$tName][0];
                    $matchBy = 'nama';
                }
                if ($kMatch) $matchedKeuanganIds[(string)$kMatch['id']] = true;

                $noWa = normalizePhone((string)($t['noHpWali'] ?: ($kMatch['no_wa'] ?? '')));
                $linked = $byTahfidz[(string)$t['id']] ?? ($kMatch ? ($byKeuangan[(string)$kMatch['id']] ?? null) : null);

                $matches[] = [
                    'nis' => $tNis !== '' ? $tNis : trim((string)($kMatch['nis'] ?? '')),
                    'nama_santri' => (string)$t['nama'],
                    'kelas' => (string)($t['kelas'] ?: ($kMatch['kelas'] ?? '')),
                    'no_wa_wali' => $noWa,
                    'nama_wali' => (string)($t['namaWali'] ?? ''),
                    'tahfidz_santri_id' => (string)$t['id'],
                    'keuangan_santri_id' => $kMatch ? (string)$kMatch['id'] : '',
                    'keuangan_nama' => $kMatch ? (string)$kMatch['nama'] : '',
                    'match_by' => $matchBy,
                    'already_linked' => $linked !== null,
                    'linked_wali_id' => $linked['wali_id'] ?? '',
                ];
            }

            $keuanganOnly = [];
            foreach ($kList as $k) {
                if (isset($matchedKeuanganIds[(string)$k['id']])) continue;
                $linked = $byKeuangan[(string)$k['id']] ?? null;
                $keuanganOnly[] = [
                    'nis' => trim((string)($k['nis'] ?? '')),
                    'nama_santri' => (string)$k['nama'],
                    'kelas' => (string)($k['kelas'] ?? ''),
                    'no_wa_wali' => normalizePhone((string)($k['no_wa'] ?? '')),
                    'nama_wali' => '',
                    'tahfidz_santri_id' => '',
                    'keuangan_santri_id' => (string)$k['id'],
                    'keuangan_nama' => (string)$k['nama'],
                    'match_by' => 'keuangan_only',
                    'already_linked' => $linked !== null,
                    'linked_wali_id' => $linked['wali_id'] ?? '',
                ];
            }

            send([
                'tahfidz_status' => ['ok' => $tahfidzRes['ok'], 'count' => count($tList), 'error' => $tahfidzRes['error']],
                'keuangan_status' => ['ok' => $keuanganRes['ok'], 'count' => count($kList), 'error' => $keuanganRes['error']],
                'matches' => $matches,
                'keuangan_only' => $keuanganOnly,
            ]);
            break;

        case 'admin_auto_sync':
            if ($method !== 'POST') err('Method not allowed', 405);
            requireAdmin();
            $b = body();
            $items = is_array($b['items'] ?? null) ? $b['items'] : [];
            if (!$items) err('Daftar santri untuk disinkronkan kosong.', 400);

            $pdo = db();
            $now = date('c');
            $createdAccounts = 0;
            $linkedChildren = 0;
            $skippedNoPhone = 0;

            $pdo->beginTransaction();
            try {
                foreach ($items as $it) {
                    $noWa = normalizePhone((string)($it['no_wa_wali'] ?? ''));
                    $namaSantri = trim((string)($it['nama_santri'] ?? ''));
                    $tSid = trim((string)($it['tahfidz_santri_id'] ?? ''));
                    $kSid = trim((string)($it['keuangan_santri_id'] ?? ''));
                    $nis = trim((string)($it['nis'] ?? ''));
                    $kelas = trim((string)($it['kelas'] ?? ''));
                    if ($namaSantri === '' || ($tSid === '' && $kSid === '')) continue;

                    if ($noWa === '') {
                        $skippedNoPhone++;
                        continue;
                    }

                    /* PRIORITAS TAUTAN ANAK: bila santri ini sudah terhubung ke
                       seorang wali (berdasarkan ID upstream), tautan itu TIDAK
                       PERNAH dipindah oleh sinkronisasi — nomor/nama wali di
                       Portal yang sudah diedit wali sendiri selalu menang atas
                       nomor lama di upstream. Hanya field anak yang diperbarui. */
                    $linkedChild = null;
                    if ($tSid !== '') {
                        $stL = $pdo->prepare('SELECT * FROM wali_children WHERE tahfidz_santri_id = ? LIMIT 1');
                        $stL->execute([$tSid]);
                        $linkedChild = $stL->fetch();
                    }
                    if (!$linkedChild && $kSid !== '') {
                        $stL = $pdo->prepare('SELECT * FROM wali_children WHERE keuangan_santri_id = ? LIMIT 1');
                        $stL->execute([$kSid]);
                        $linkedChild = $stL->fetch();
                    }
                    if ($linkedChild) {
                        $stU = $pdo->prepare('SELECT id FROM users WHERE id = ? LIMIT 1');
                        $stU->execute([$linkedChild['wali_id']]);
                        if ($stU->fetch()) {
                            $pdo->prepare('UPDATE wali_children SET nis = ?, nama_santri = ?, kelas = ?, tahfidz_santri_id = ?, keuangan_santri_id = ?, updated_at = ? WHERE id = ?')
                                ->execute([
                                    $nis !== '' ? $nis : $linkedChild['nis'],
                                    $namaSantri,
                                    $kelas,
                                    $tSid !== '' ? $tSid : $linkedChild['tahfidz_santri_id'],
                                    $kSid !== '' ? $kSid : $linkedChild['keuangan_santri_id'],
                                    $now,
                                    $linkedChild['id'],
                                ]);
                            continue;
                        }
                    }

                    $stmt = $pdo->prepare("SELECT * FROM users WHERE role = 'wali' AND (username = ? OR no_wa = ?) LIMIT 1");
                    $stmt->execute([$noWa, $noWa]);
                    $wali = $stmt->fetch();

                    if (!$wali) {
                        $waliId = uid('wal');
                        $namaWali = trim((string)($it['nama_wali'] ?? ''));
                        if ($namaWali === '') $namaWali = 'Wali ' . $namaSantri;
                        $pdo->prepare('INSERT INTO users (id, username, role, nama, no_wa, password_hash, password_changed, aktif, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?)')
                            ->execute([
                                $waliId,
                                $noWa,
                                'wali',
                                $namaWali,
                                $noWa,
                                password_hash(DEFAULT_WALI_PASSWORD, PASSWORD_DEFAULT),
                                $now,
                                $now,
                            ]);
                        $createdAccounts++;
                    } else {
                        $waliId = $wali['id'];
                    }

                    $existingChild = null;
                    if ($tSid !== '') {
                        $stC = $pdo->prepare('SELECT * FROM wali_children WHERE tahfidz_santri_id = ? LIMIT 1');
                        $stC->execute([$tSid]);
                        $existingChild = $stC->fetch();
                    }
                    if (!$existingChild && $kSid !== '') {
                        $stC = $pdo->prepare('SELECT * FROM wali_children WHERE keuangan_santri_id = ? LIMIT 1');
                        $stC->execute([$kSid]);
                        $existingChild = $stC->fetch();
                    }

                    if ($existingChild) {
                        $pdo->prepare('UPDATE wali_children SET wali_id = ?, nis = ?, nama_santri = ?, kelas = ?, tahfidz_santri_id = ?, keuangan_santri_id = ?, updated_at = ? WHERE id = ?')
                            ->execute([
                                $waliId,
                                $nis !== '' ? $nis : $existingChild['nis'],
                                $namaSantri,
                                $kelas,
                                $tSid !== '' ? $tSid : $existingChild['tahfidz_santri_id'],
                                $kSid !== '' ? $kSid : $existingChild['keuangan_santri_id'],
                                $now,
                                $existingChild['id'],
                            ]);
                    } else {
                        $pdo->prepare('INSERT INTO wali_children (id, wali_id, nis, nama_santri, kelas, tahfidz_santri_id, keuangan_santri_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
                            ->execute([uid('chd'), $waliId, $nis, $namaSantri, $kelas, $tSid, $kSid, $now, $now]);
                        $linkedChildren++;
                    }
                }
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }

            send([
                'ok' => true,
                'created_accounts' => $createdAccounts,
                'linked_children' => $linkedChildren,
                'skipped_no_phone' => $skippedNoPhone,
                'default_password' => DEFAULT_WALI_PASSWORD,
            ]);
            break;

        case 'admin_wali':
            requireAdmin();
            $pdo = db();
            if ($method === 'GET') {
                $users = $pdo->query("SELECT * FROM users WHERE role = 'wali' ORDER BY nama ASC")->fetchAll();
                $children = $pdo->query('SELECT * FROM wali_children ORDER BY nama_santri ASC')->fetchAll();
                $byWali = [];
                foreach ($children as $c) $byWali[$c['wali_id']][] = $c;
                $list = [];
                foreach ($users as $u) {
                    $pub = publicUser($u);
                    $pub['children'] = $byWali[$u['id']] ?? [];
                    $list[] = $pub;
                }
                send(['list' => $list]);
            }

            if ($method === 'POST') {
                $b = body();
                $id = trim((string)($b['id'] ?? ''));
                $username = trim((string)($b['username'] ?? ''));
                $noWa = normalizePhone((string)($b['no_wa'] ?? $username));
                $nama = trim((string)($b['nama'] ?? ''));
                $aktif = isset($b['aktif']) ? ((bool)$b['aktif'] ? 1 : 0) : 1;
                $password = (string)($b['password'] ?? '');
                $childrenInput = is_array($b['children'] ?? null) ? $b['children'] : null;

                if ($username === '' && $noWa !== '') $username = $noWa;
                if ($username === '' || $nama === '') err('Nama dan Username/No. WA wali wajib diisi.', 400);

                $now = date('c');
                $pdo->beginTransaction();
                try {
                    if ($id === '') {
                        $dup = $pdo->prepare('SELECT id FROM users WHERE username = ? LIMIT 1');
                        $dup->execute([$username]);
                        if ($dup->fetch()) err('Username sudah digunakan.', 409);

                        $id = uid('wal');
                        $passToUse = $password !== '' ? $password : DEFAULT_WALI_PASSWORD;
                        $pdo->prepare('INSERT INTO users (id, username, role, nama, no_wa, password_hash, password_changed, aktif, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
                            ->execute([
                                $id,
                                $username,
                                'wali',
                                $nama,
                                $noWa,
                                password_hash($passToUse, PASSWORD_DEFAULT),
                                $password !== '' ? 1 : 0,
                                $aktif,
                                $now,
                                $now,
                            ]);
                    } else {
                        $stmt = $pdo->prepare("SELECT * FROM users WHERE id = ? AND role = 'wali' LIMIT 1");
                        $stmt->execute([$id]);
                        if (!$stmt->fetch()) err('Akun wali tidak ditemukan.', 404);

                        $dup = $pdo->prepare('SELECT id FROM users WHERE username = ? AND id != ? LIMIT 1');
                        $dup->execute([$username, $id]);
                        if ($dup->fetch()) err('Username sudah digunakan akun lain.', 409);

                        $pdo->prepare('UPDATE users SET username = ?, nama = ?, no_wa = ?, aktif = ?, updated_at = ? WHERE id = ?')
                            ->execute([$username, $nama, $noWa, $aktif, $now, $id]);
                        if ($password !== '') {
                            $pdo->prepare('UPDATE users SET password_hash = ?, password_changed = 1 WHERE id = ?')
                                ->execute([password_hash($password, PASSWORD_DEFAULT), $id]);
                        }
                    }

                    if ($childrenInput !== null) {
                        $pdo->prepare('DELETE FROM wali_children WHERE wali_id = ?')->execute([$id]);
                        $ins = $pdo->prepare('INSERT INTO wali_children (id, wali_id, nis, nama_santri, kelas, tahfidz_santri_id, keuangan_santri_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
                        foreach ($childrenInput as $ch) {
                            $chNama = trim((string)($ch['nama_santri'] ?? ''));
                            if ($chNama === '') continue;
                            $chId = trim((string)($ch['id'] ?? '')) ?: uid('chd');
                            $ins->execute([
                                $chId,
                                $id,
                                trim((string)($ch['nis'] ?? '')),
                                $chNama,
                                trim((string)($ch['kelas'] ?? '')),
                                trim((string)($ch['tahfidz_santri_id'] ?? '')),
                                trim((string)($ch['keuangan_santri_id'] ?? '')),
                                $now,
                                $now,
                            ]);
                        }
                    }
                    $pdo->commit();
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $e;
                }
                send(['ok' => true, 'id' => $id]);
            }

            if ($method === 'DELETE') {
                $id = trim((string)($_GET['id'] ?? ''));
                if ($id === '') err('Parameter id wajib diisi.', 400);
                $stmt = $pdo->prepare("DELETE FROM users WHERE id = ? AND role = 'wali'");
                $stmt->execute([$id]);
                send(['ok' => true]);
            }
            err('Method not allowed', 405);
            break;

        case 'admin_wali_reset_password':
            if ($method !== 'POST') err('Method not allowed', 405);
            requireAdmin();
            $b = body();
            $id = trim((string)($b['id'] ?? ''));
            $newPass = trim((string)($b['password'] ?? ''));
            if ($newPass === '') $newPass = DEFAULT_WALI_PASSWORD;
            if (strlen($newPass) < 6) err('Password minimal 6 karakter.', 400);
            $stmt = db()->prepare("UPDATE users SET password_hash = ?, password_changed = 0, updated_at = ? WHERE id = ? AND role = 'wali'");
            $stmt->execute([password_hash($newPass, PASSWORD_DEFAULT), date('c'), $id]);
            if ($stmt->rowCount() === 0) err('Akun wali tidak ditemukan.', 404);
            send(['ok' => true, 'password' => $newPass]);
            break;

        default:
            err('Unknown action', 404);
    }
} catch (Throwable $e) {
    error_log('[portalwali] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    err('Terjadi kesalahan server. Periksa api/error.log.', 500);
}

function normalizeName(string $name): string {
    $s = strtolower(trim($name));
    $s = preg_replace('/\s+/', ' ', $s);
    return (string)$s;
}
