<?php
/**
 * Modul Monitoring Santri — handler action mon_* (dipanggil dari index.php).
 * Mutabaah diisi lewat AKUN WALI atas nama anak (keputusan pemilik).
 * Admin: kelola program, master tugas, penugasan, pendaftaran santri.
 * Semua tabel: lihat api/migrations/001_monitoring.php.
 */

const MON_BACKFILL_DAYS = 7;
const MON_KATEGORI = ['ibadah_wajib', 'ibadah_sunnah', 'ramadhan', 'tahfidz', 'akhlak', 'kemandirian', 'literasi', 'kegiatan_khusus'];
const MON_JENIS = ['checkbox', 'number', 'text', 'select', 'photo', 'video', 'target'];
const MON_FREKUENSI = ['harian', 'mingguan', 'bulanan', 'sekali'];
const MON_PROGRAM_STATUS = ['draft', 'aktif', 'selesai', 'arsip'];
const MON_CERT_MIN_PERSEN = 75;

function monDate(string $s): bool {
    if (!preg_match('/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/', $s, $m)) return false;
    return checkdate((int)$m[2], (int)$m[3], (int)$m[1]);
}

function monText($v, int $max): string {
    return mb_substr(trim(strip_tags((string)$v)), 0, $max);
}

function monAudit(array $u, string $aksi, string $entitas, string $id, array $detail = []): void {
    db()->prepare('INSERT INTO monitoring_audit_logs (id, user_id, role, aksi, entitas, entitas_id, detail_json, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([uid('aud'), $u['id'], $u['role'], $aksi, $entitas, $id, json_encode($detail, JSON_UNESCAPED_UNICODE), substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45), date('c')]);
}

/* Kunci stabil santri (bukan wali_children.id yang bisa dibuat ulang admin_wali). */
function monSantriKey(array $c): string {
    if (trim((string)($c['tahfidz_santri_id'] ?? '')) !== '') return trim((string)$c['tahfidz_santri_id']);
    if (trim((string)($c['nis'] ?? '')) !== '') return 'nis:' . trim((string)$c['nis']);
    if (trim((string)($c['keuangan_santri_id'] ?? '')) !== '') return 'keu:' . trim((string)$c['keuangan_santri_id']);
    return 'chd:' . (string)$c['id'];
}

function monitoringHandle(string $action, string $method): bool {
    if (strpos($action, 'mon_') !== 0) return false;
    switch ($action) {
        case 'mon_programs': monProgramsApi($method); break;
        case 'mon_masters': monMastersApi($method); break;
        case 'mon_masters_bulk_kategori': monMastersBulkKategoriApi($method); break;
        case 'mon_program_tasks': monProgramTasksApi($method); break;
        case 'mon_enroll': monEnrollApi($method); break;
        case 'mon_my': monMyApi($method); break;
        case 'mon_submit': monSubmitApi($method); break;
        case 'mon_evidence': monEvidenceApi($method); break;
        case 'mon_verify': monVerifyApi($method); break;
        case 'mon_logs': monLogsApi($method); break;
        case 'mon_certificate': monCertificateApi($method); break;
        case 'mon_dashboard': monDashboardApi($method); break;
        case 'mon_rekap': monRekapApi($method); break;
        case 'mon_grafik': monGrafikApi($method); break;
        default: err('Unknown action', 404);
    }
    return true;
}

/* ---------------- ADMIN: PROGRAM ---------------- */
function monProgramsApi(string $method): void {
    $u = requireAdmin();
    $pdo = db();
    if ($method === 'GET') {
        $rows = $pdo->query('SELECT p.*,
            (SELECT COUNT(*) FROM monitoring_program_tasks t WHERE t.program_id = p.id AND t.aktif = 1) AS jumlah_tugas,
            (SELECT COUNT(*) FROM monitoring_student_programs s WHERE s.program_id = p.id AND s.status = \'aktif\') AS jumlah_santri
            FROM monitoring_programs p WHERE p.deleted_at IS NULL ORDER BY p.tanggal_mulai DESC, p.created_at DESC')->fetchAll();
        send(['list' => $rows]);
    }
    if ($method !== 'POST') err('Method not allowed', 405);
    $b = body();
    $id = trim((string)($b['id'] ?? ''));
    $nama = monText($b['nama'] ?? '', 150);
    $mulai = trim((string)($b['tanggal_mulai'] ?? ''));
    $selesai = trim((string)($b['tanggal_selesai'] ?? ''));
    $status = (string)($b['status'] ?? 'draft');
    $target = (string)($b['target_peserta'] ?? 'semua');
    if (strlen($nama) < 3) err('Nama program minimal 3 karakter.', 400);
    if (!monDate($mulai) || !monDate($selesai)) err('Tanggal mulai/selesai tidak valid (format YYYY-MM-DD).', 400);
    if ($selesai < $mulai) err('Tanggal selesai tidak boleh sebelum tanggal mulai.', 400);
    if (!in_array($status, MON_PROGRAM_STATUS, true)) err('Status program tidak valid.', 400);
    if (!in_array($target, ['semua', 'kelas'], true)) err('Target peserta tidak valid.', 400);
    $kelas = [];
    if ($target === 'kelas' && is_array($b['target_kelas'] ?? null)) {
        foreach ($b['target_kelas'] as $k) { $k = monText($k, 60); if ($k !== '') $kelas[] = $k; }
    }
    $deskripsi = monText($b['deskripsi'] ?? '', 2000);
    $now = date('c');
    if ($id === '') {
        $id = uid('prg');
        $pdo->prepare('INSERT INTO monitoring_programs (id, nama, deskripsi, tanggal_mulai, tanggal_selesai, target_peserta, target_kelas, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([$id, $nama, $deskripsi, $mulai, $selesai, $target, json_encode($kelas, JSON_UNESCAPED_UNICODE), $status, $u['id'], $now, $now]);
        monAudit($u, 'buat', 'program', $id, ['nama' => $nama, 'status' => $status]);
    } else {
        $st = $pdo->prepare('SELECT id FROM monitoring_programs WHERE id = ? AND deleted_at IS NULL');
        $st->execute([$id]);
        if (!$st->fetch()) err('Program tidak ditemukan.', 404);
        $pdo->prepare('UPDATE monitoring_programs SET nama = ?, deskripsi = ?, tanggal_mulai = ?, tanggal_selesai = ?, target_peserta = ?, target_kelas = ?, status = ?, updated_at = ? WHERE id = ?')
            ->execute([$nama, $deskripsi, $mulai, $selesai, $target, json_encode($kelas, JSON_UNESCAPED_UNICODE), $status, $now, $id]);
        monAudit($u, 'ubah', 'program', $id, ['nama' => $nama, 'status' => $status]);
    }
    send(['ok' => true, 'id' => $id]);
}

/* ---------------- ADMIN: MASTER TUGAS (tidak ada hapus, hanya arsip) ---------------- */
function monMastersApi(string $method): void {
    $u = requireAdmin();
    $pdo = db();
    if ($method === 'GET') {
        $rows = $pdo->query('SELECT * FROM monitoring_task_masters ORDER BY kategori, nama')->fetchAll();
        foreach ($rows as &$r) $r['opsi'] = json_decode((string)($r['opsi_json'] ?? ''), true) ?: [];
        unset($r);
        send(['list' => $rows, 'kategori' => MON_KATEGORI, 'jenis_input' => MON_JENIS]);
    }
    if ($method !== 'POST') err('Method not allowed', 405);
    $b = body();
    $id = trim((string)($b['id'] ?? ''));
    $nama = monText($b['nama'] ?? '', 150);
    $kategori = (string)($b['kategori'] ?? '');
    $jenis = (string)($b['jenis_input'] ?? 'checkbox');
    if (strlen($nama) < 2) err('Nama tugas minimal 2 karakter.', 400);
    if (!in_array($kategori, MON_KATEGORI, true)) err('Kategori tidak valid.', 400);
    if (!in_array($jenis, MON_JENIS, true)) err('Jenis input tidak valid.', 400);
    $target = (isset($b['target_default']) && $b['target_default'] !== '' && is_numeric($b['target_default'])) ? (float)$b['target_default'] : null;
    if ($target !== null && ($target < 0 || $target > 100000)) err('Target default di luar batas.', 400);
    $opsi = [];
    if ($jenis === 'select') {
        foreach ((is_array($b['opsi'] ?? null) ? $b['opsi'] : []) as $o) { $o = monText($o, 100); if ($o !== '') $opsi[] = $o; }
        if (count($opsi) < 2) err('Jenis pilihan butuh minimal 2 opsi.', 400);
    }
    $aktif = (!isset($b['aktif']) || $b['aktif']) ? 1 : 0;
    $now = date('c');
    $fields = [$nama, $kategori, monText($b['deskripsi'] ?? '', 1000), $jenis, $target, monText($b['satuan'] ?? '', 30), json_encode($opsi, JSON_UNESCAPED_UNICODE), $aktif, $aktif ? null : $now, $now];
    if ($id === '') {
        $id = uid('tsk');
        $pdo->prepare('INSERT INTO monitoring_task_masters (id, nama, kategori, deskripsi, jenis_input, target_default, satuan, opsi_json, aktif, archived_at, updated_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute(array_merge([$id], $fields, [$u['id'], $now]));
        monAudit($u, 'buat', 'master_tugas', $id, ['nama' => $nama]);
    } else {
        $st = $pdo->prepare('SELECT jenis_input FROM monitoring_task_masters WHERE id = ?');
        $st->execute([$id]);
        $old = $st->fetch();
        if (!$old) err('Master tugas tidak ditemukan.', 404);
        if ($old['jenis_input'] !== $jenis) {
            $used = $pdo->prepare('SELECT 1 FROM monitoring_program_tasks WHERE task_master_id = ? LIMIT 1');
            $used->execute([$id]);
            if ($used->fetch()) err('Jenis input tidak bisa diubah karena tugas sudah dipakai di program. Buat master baru.', 409);
        }
        $pdo->prepare('UPDATE monitoring_task_masters SET nama = ?, kategori = ?, deskripsi = ?, jenis_input = ?, target_default = ?, satuan = ?, opsi_json = ?, aktif = ?, archived_at = ?, updated_at = ? WHERE id = ?')
            ->execute(array_merge($fields, [$id]));
        monAudit($u, 'ubah', 'master_tugas', $id, ['nama' => $nama, 'aktif' => $aktif]);
    }
    send(['ok' => true, 'id' => $id]);
}

/* ---------------- ADMIN: TOGGLE MASTER PER KATEGORI (aktifkan/nonaktifkan semua dalam kategori) ---------------- */
function monMastersBulkKategoriApi(string $method): void {
    if ($method !== 'POST') err('Method not allowed', 405);
    $u = requireAdmin();
    $b = body();
    $kategori = (string)($b['kategori'] ?? '');
    if (!in_array($kategori, MON_KATEGORI, true)) err('Kategori tidak valid.', 400);
    if (!isset($b['aktif'])) err('Status aktif wajib diisi.', 400);
    $aktif = $b['aktif'] ? 1 : 0;
    $now = date('c');
    $pdo = db();
    $pdo->beginTransaction();
    try {
        // Hanya baris yang statusnya berubah yang disentuh; archived_at mengikuti aturan monMastersApi.
        $st = $pdo->prepare('UPDATE monitoring_task_masters SET aktif = ?, archived_at = ?, updated_at = ? WHERE kategori = ? AND aktif <> ?');
        $st->execute([$aktif, $aktif ? null : $now, $now, $kategori, $aktif]);
        $jumlah = $st->rowCount();
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    monAudit($u, 'bulk_toggle_kategori', 'master_tugas_kategori', $kategori, ['aktif' => $aktif, 'jumlah' => $jumlah]);
    send(['ok' => true, 'kategori' => $kategori, 'aktif' => $aktif, 'jumlah' => $jumlah]);
}

/* ---------------- Jadwal efektif (konfigurasi berversi) ---------------- */
function monEffectiveSchedule(string $programTaskId, string $tanggal): ?array {
    $st = db()->prepare('SELECT * FROM monitoring_task_schedules WHERE program_task_id = ? AND aktif = 1 AND berlaku_mulai <= ? AND (berlaku_sampai IS NULL OR berlaku_sampai >= ?) ORDER BY berlaku_mulai DESC, created_at DESC LIMIT 1');
    $st->execute([$programTaskId, $tanggal, $tanggal]);
    $r = $st->fetch();
    if (!$r) return null;
    if (!empty($r['tanggal_mulai']) && $tanggal < $r['tanggal_mulai']) return null;
    if (!empty($r['tanggal_selesai']) && $tanggal > $r['tanggal_selesai']) return null;
    return $r;
}

/* ---------------- ADMIN: PENUGASAN TUGAS KE PROGRAM ---------------- */
function monProgramTasksApi(string $method): void {
    $u = requireAdmin();
    $pdo = db();
    $today = date('Y-m-d');
    if ($method === 'GET') {
        $pid = trim((string)($_GET['program_id'] ?? ''));
        if ($pid === '') err('program_id wajib diisi.', 400);
        $st = $pdo->prepare('SELECT pt.id, pt.program_id, pt.task_master_id, pt.urutan, pt.aktif, m.nama, m.kategori, m.jenis_input, m.aktif AS master_aktif FROM monitoring_program_tasks pt JOIN monitoring_task_masters m ON m.id = pt.task_master_id WHERE pt.program_id = ? ORDER BY pt.urutan, m.nama');
        $st->execute([$pid]);
        $rows = $st->fetchAll();
        foreach ($rows as &$r) $r['jadwal'] = monEffectiveSchedule($r['id'], $today);
        unset($r);
        send(['list' => $rows, 'frekuensi' => MON_FREKUENSI]);
    }
    if ($method === 'PUT') {
        $b = body();
        $pid = trim((string)($b['program_id'] ?? ''));
        $order = $b['order'] ?? null;
        if ($pid === '' || !is_array($order) || !$order) err('program_id dan order wajib diisi.', 400);
        $st = $pdo->prepare('SELECT id FROM monitoring_programs WHERE id = ? AND deleted_at IS NULL');
        $st->execute([$pid]);
        if (!$st->fetch()) err('Program tidak ditemukan.', 404);
        $now = date('c');
        $pdo->beginTransaction();
        try {
            $upd = $pdo->prepare('UPDATE monitoring_program_tasks SET urutan = ?, updated_at = ? WHERE id = ? AND program_id = ?');
            foreach (array_values($order) as $idx => $ptId) {
                $upd->execute([$idx + 1, $now, (string)$ptId, $pid]);
            }
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
        monAudit($u, 'urutkan_tugas', 'program', $pid, ['jumlah' => count($order)]);
        send(['ok' => true]);
    }
    if ($method === 'DELETE') {
        $b = body();
        $ptId = trim((string)($_GET['id'] ?? ($b['id'] ?? '')));
        if ($ptId === '') err('id tugas program wajib diisi.', 400);
        $st = $pdo->prepare('SELECT pt.id, pt.program_id, m.nama FROM monitoring_program_tasks pt LEFT JOIN monitoring_task_masters m ON m.id = pt.task_master_id WHERE pt.id = ?');
        $st->execute([$ptId]);
        $pt = $st->fetch();
        if (!$pt) err('Tugas program tidak ditemukan.', 404);
        $hasLog = $pdo->prepare('SELECT 1 FROM monitoring_logs WHERE program_task_id = ? LIMIT 1');
        $hasLog->execute([$ptId]);
        if ($hasLog->fetch()) err('Tugas tidak bisa dihapus karena sudah memiliki riwayat laporan santri. Nonaktifkan tugas melalui menu edit.', 409);
        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM monitoring_task_schedules WHERE program_task_id = ?')->execute([$ptId]);
            $pdo->prepare('DELETE FROM monitoring_program_tasks WHERE id = ?')->execute([$ptId]);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
        monAudit($u, 'hapus_tugas', 'program_task', $ptId, ['program_id' => $pt['program_id'], 'nama' => $pt['nama'] ?? '']);
        send(['ok' => true]);
    }
    if ($method !== 'POST') err('Method not allowed', 405);
    $b = body();
    $pid = trim((string)($b['program_id'] ?? ''));
    $mid = trim((string)($b['task_master_id'] ?? ''));
    $reqPtId = trim((string)($b['program_task_id'] ?? ''));
    $st = $pdo->prepare('SELECT id FROM monitoring_programs WHERE id = ? AND deleted_at IS NULL');
    $st->execute([$pid]);
    if (!$st->fetch()) err('Program tidak ditemukan.', 404);
    $st = $pdo->prepare('SELECT * FROM monitoring_task_masters WHERE id = ?');
    $st->execute([$mid]);
    $master = $st->fetch();
    if (!$master) err('Master tugas tidak ditemukan.', 404);

    $frek = (string)($b['frekuensi'] ?? 'harian');
    if (!in_array($frek, MON_FREKUENSI, true)) err('Frekuensi tidak valid.', 400);
    $target = (isset($b['target']) && $b['target'] !== '' && is_numeric($b['target'])) ? (float)$b['target'] : ($master['target_default'] !== null ? (float)$master['target_default'] : null);
    if ($target !== null && ($target < 0 || $target > 100000)) err('Target di luar batas.', 400);
    $bw = trim((string)($b['batas_waktu'] ?? ''));
    if ($bw !== '' && !preg_match('/^([01][0-9]|2[0-3]):[0-5][0-9]$/', $bw)) err('Batas waktu harus format HH:MM.', 400);
    $tm = trim((string)($b['tanggal_mulai'] ?? ''));
    $ts = trim((string)($b['tanggal_selesai'] ?? ''));
    if (($tm !== '' && !monDate($tm)) || ($ts !== '' && !monDate($ts))) err('Tanggal tugas tidak valid.', 400);
    if ($tm !== '' && $ts !== '' && $ts < $tm) err('Tanggal selesai tugas sebelum tanggal mulai.', 400);
    $berlaku = trim((string)($b['berlaku_mulai'] ?? ''));
    if ($berlaku === '') $berlaku = $today;
    if (!monDate($berlaku)) err('Tanggal berlaku tidak valid.', 400);
    if ($berlaku < $today) err('Perubahan konfigurasi hanya boleh berlaku mulai hari ini atau setelahnya (menjaga riwayat).', 400);
    $cfg = [
        'frekuensi' => $frek,
        'target' => $target,
        'satuan' => monText($b['satuan'] ?? $master['satuan'], 30),
        'wajib' => (!isset($b['wajib']) || $b['wajib']) ? 1 : 0,
        'perlu_bukti' => !empty($b['perlu_bukti']) ? 1 : 0,
        'perlu_verifikasi' => !empty($b['perlu_verifikasi']) ? 1 : 0,
        'multi_entry' => !empty($b['multi_entry']) ? 1 : 0,
        'batas_waktu' => $bw !== '' ? $bw : null,
        'tanggal_mulai' => $tm !== '' ? $tm : null,
        'tanggal_selesai' => $ts !== '' ? $ts : null,
    ];
    $aktif = (!isset($b['aktif']) || $b['aktif']) ? 1 : 0;
    $hasUrutan = array_key_exists('urutan', $b) && $b['urutan'] !== '' && $b['urutan'] !== null;
    $urutanInput = $hasUrutan ? (int)$b['urutan'] : null;
    $now = date('c');

    $pdo->beginTransaction();
    try {
        if ($reqPtId !== '') {
            $st = $pdo->prepare('SELECT * FROM monitoring_program_tasks WHERE id = ? AND program_id = ?');
            $st->execute([$reqPtId, $pid]);
            $pt = $st->fetch();
            if (!$pt) err('Tugas program tidak ditemukan.', 404);
        } else {
            $st = $pdo->prepare('SELECT * FROM monitoring_program_tasks WHERE program_id = ? AND task_master_id = ?');
            $st->execute([$pid, $mid]);
            $pt = $st->fetch();
        }
        if (!$pt) {
            $ptId = uid('ptk');
            if ($urutanInput === null) {
                $mx = $pdo->prepare('SELECT COALESCE(MAX(urutan), 0) FROM monitoring_program_tasks WHERE program_id = ?');
                $mx->execute([$pid]);
                $urutan = (int)$mx->fetchColumn() + 1;
            } else {
                $urutan = $urutanInput;
            }
            $pdo->prepare('INSERT INTO monitoring_program_tasks (id, program_id, task_master_id, urutan, aktif, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
                ->execute([$ptId, $pid, $mid, $urutan, $aktif, $now, $now]);
        } else {
            $ptId = $pt['id'];
            if ($pt['task_master_id'] !== $mid) {
                $dup = $pdo->prepare('SELECT 1 FROM monitoring_program_tasks WHERE program_id = ? AND task_master_id = ? AND id != ?');
                $dup->execute([$pid, $mid, $ptId]);
                if ($dup->fetch()) err('Master tugas tersebut sudah ada di program ini.', 409);
                $oldM = $pdo->prepare('SELECT jenis_input FROM monitoring_task_masters WHERE id = ?');
                $oldM->execute([$pt['task_master_id']]);
                $oldJenis = (string)$oldM->fetchColumn();
                if ($oldJenis !== '' && $oldJenis !== (string)$master['jenis_input']) {
                    $hasLog = $pdo->prepare('SELECT 1 FROM monitoring_logs WHERE program_task_id = ? LIMIT 1');
                    $hasLog->execute([$ptId]);
                    if ($hasLog->fetch()) err('Master tugas tidak bisa diganti ke jenis input berbeda karena sudah ada laporan santri.', 409);
                }
            }
            $urutan = $urutanInput !== null ? $urutanInput : (int)$pt['urutan'];
            $pdo->prepare('UPDATE monitoring_program_tasks SET task_master_id = ?, urutan = ?, aktif = ?, updated_at = ? WHERE id = ?')->execute([$mid, $urutan, $aktif, $now, $ptId]);
        }

        $cur = $pdo->prepare('SELECT * FROM monitoring_task_schedules WHERE program_task_id = ? AND aktif = 1 AND berlaku_sampai IS NULL ORDER BY berlaku_mulai DESC, created_at DESC LIMIT 1');
        $cur->execute([$ptId]);
        $open = $cur->fetch();
        $changed = !$open;
        if ($open) {
            foreach ($cfg as $k => $v) {
                $o = $open[$k];
                if (is_numeric($v) && is_numeric($o)) { if ((float)$v !== (float)$o) { $changed = true; break; } }
                elseif ($v !== $o) { $changed = true; break; }
            }
        }
        $schedId = $open['id'] ?? '';
        if ($changed) {
            if ($open) {
                // Tutup versi lama sehari sebelum versi baru; riwayat log tetap merujuk versi lama.
                $closeAt = date('Y-m-d', strtotime($berlaku . ' -1 day'));
                $pdo->prepare('UPDATE monitoring_task_schedules SET berlaku_sampai = ? WHERE id = ?')->execute([$closeAt, $open['id']]);
            }
            $schedId = uid('sch');
            $pdo->prepare('INSERT INTO monitoring_task_schedules (id, program_task_id, berlaku_mulai, berlaku_sampai, frekuensi, target, satuan, wajib, perlu_bukti, perlu_verifikasi, multi_entry, batas_waktu, tanggal_mulai, tanggal_selesai, aktif, created_by, created_at) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
                ->execute([$schedId, $ptId, $berlaku, $cfg['frekuensi'], $cfg['target'], $cfg['satuan'], $cfg['wajib'], $cfg['perlu_bukti'], $cfg['perlu_verifikasi'], $cfg['multi_entry'], $cfg['batas_waktu'], $cfg['tanggal_mulai'], $cfg['tanggal_selesai'], $u['id'], $now]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    monAudit($u, 'atur_tugas', 'program_task', $ptId, ['program_id' => $pid, 'master' => $master['nama'], 'aktif' => $aktif, 'versi_baru' => $changed]);
    send(['ok' => true, 'id' => $ptId, 'schedule_id' => $schedId, 'versi_baru' => $changed]);
}

/* ---------------- ADMIN: PESERTA PROGRAM ---------------- */
function monEnrollApi(string $method): void {
    $u = requireAdmin();
    $pdo = db();
    if ($method === 'GET') {
        $pid = trim((string)($_GET['program_id'] ?? ''));
        if ($pid === '') err('program_id wajib diisi.', 400);
        $st = $pdo->prepare('SELECT * FROM monitoring_student_programs WHERE program_id = ? ORDER BY nama_santri');
        $st->execute([$pid]);
        send(['list' => $st->fetchAll()]);
    }
    if ($method !== 'POST') err('Method not allowed', 405);
    $b = body();
    $pid = trim((string)($b['program_id'] ?? ''));
    $st = $pdo->prepare('SELECT id FROM monitoring_programs WHERE id = ? AND deleted_at IS NULL');
    $st->execute([$pid]);
    if (!$st->fetch()) err('Program tidak ditemukan.', 404);
    $now = date('c');

    if (($b['aksi'] ?? '') === 'keluarkan') {
        $keys = array_values(array_filter(array_map('strval', is_array($b['santri_keys'] ?? null) ? $b['santri_keys'] : [])));
        if (!$keys) err('santri_keys kosong.', 400);
        $ph = implode(',', array_fill(0, count($keys), '?'));
        $pdo->prepare("UPDATE monitoring_student_programs SET status = 'keluar', updated_at = ? WHERE program_id = ? AND santri_key IN ($ph)")->execute(array_merge([$now, $pid], $keys));
        monAudit($u, 'keluarkan_peserta', 'program', $pid, ['jumlah' => count($keys)]);
        send(['ok' => true]);
    }

    $mode = (string)($b['mode'] ?? 'ids');
    if ($mode === 'all') {
        $rows = $pdo->query('SELECT * FROM wali_children')->fetchAll();
    } elseif ($mode === 'kelas') {
        $kelas = array_values(array_filter(array_map(fn($k) => monText($k, 60), is_array($b['kelas'] ?? null) ? $b['kelas'] : [])));
        if (!$kelas) err('Daftar kelas kosong.', 400);
        $ph = implode(',', array_fill(0, count($kelas), '?'));
        $q = $pdo->prepare("SELECT * FROM wali_children WHERE kelas IN ($ph)");
        $q->execute($kelas);
        $rows = $q->fetchAll();
    } else {
        $ids = array_values(array_filter(array_map('strval', is_array($b['child_ids'] ?? null) ? $b['child_ids'] : [])));
        if (!$ids || count($ids) > 500) err('child_ids kosong atau lebih dari 500.', 400);
        $ph = implode(',', array_fill(0, count($ids), '?'));
        $q = $pdo->prepare("SELECT * FROM wali_children WHERE id IN ($ph)");
        $q->execute($ids);
        $rows = $q->fetchAll();
    }

    $added = 0; $updated = 0;
    $pdo->beginTransaction();
    try {
        foreach ($rows as $c) {
            $key = monSantriKey($c);
            $q = $pdo->prepare('SELECT id FROM monitoring_student_programs WHERE program_id = ? AND santri_key = ?');
            $q->execute([$pid, $key]);
            $ex = $q->fetch();
            if ($ex) {
                $pdo->prepare("UPDATE monitoring_student_programs SET nis = ?, nama_santri = ?, kelas = ?, status = 'aktif', updated_at = ? WHERE id = ?")
                    ->execute([(string)$c['nis'], (string)$c['nama_santri'], (string)$c['kelas'], $now, $ex['id']]);
                $updated++;
            } else {
                $pdo->prepare("INSERT INTO monitoring_student_programs (id, program_id, santri_key, nis, nama_santri, kelas, kelompok, status, joined_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, '', 'aktif', ?, ?)")
                    ->execute([uid('stp'), $pid, $key, (string)$c['nis'], (string)$c['nama_santri'], (string)$c['kelas'], $now, $now]);
                $added++;
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    monAudit($u, 'daftarkan_peserta', 'program', $pid, ['mode' => $mode, 'baru' => $added, 'diperbarui' => $updated]);
    send(['ok' => true, 'ditambahkan' => $added, 'diperbarui' => $updated]);
}

/* ---------------- ADMIN: DASHBOARD HARIAN PROGRAM (hanya baca) ---------------- */
function monDashboardApi(string $method): void {
    if ($method !== 'GET') err('Method not allowed', 405);
    requireAdmin();
    $pdo = db();
    $pid = trim((string)($_GET['program_id'] ?? ''));
    if ($pid === '') err('program_id wajib diisi.', 400);
    $tanggal = trim((string)($_GET['tanggal'] ?? ''));
    if ($tanggal === '') $tanggal = date('Y-m-d');
    if (!monDate($tanggal)) err('Tanggal tidak valid.', 400);

    $st = $pdo->prepare('SELECT id, nama, tanggal_mulai, tanggal_selesai, status FROM monitoring_programs WHERE id = ? AND deleted_at IS NULL');
    $st->execute([$pid]);
    $program = $st->fetch();
    if (!$program) err('Program tidak ditemukan.', 404);

    $st = $pdo->prepare("SELECT santri_key, nama_santri, kelas FROM monitoring_student_programs WHERE program_id = ? AND status = 'aktif' ORDER BY nama_santri");
    $st->execute([$pid]);
    $peserta = $st->fetchAll();

    $st = $pdo->prepare('SELECT pt.id, m.nama, m.kategori FROM monitoring_program_tasks pt JOIN monitoring_task_masters m ON m.id = pt.task_master_id WHERE pt.program_id = ? AND pt.aktif = 1 AND m.aktif = 1 ORDER BY pt.urutan, m.nama');
    $st->execute([$pid]);
    $taskRows = $st->fetchAll();

    $st = $pdo->prepare('SELECT DISTINCT program_task_id, santri_key FROM monitoring_logs WHERE program_id = ? AND tanggal = ?');
    $st->execute([$pid, $tanggal]);
    $done = [];
    foreach ($st->fetchAll() as $r) $done[$r['program_task_id']][$r['santri_key']] = true;

    $st = $pdo->prepare("SELECT COUNT(*) FROM monitoring_logs WHERE program_id = ? AND tanggal = ? AND status = 'menunggu_verifikasi'");
    $st->execute([$pid, $tanggal]);
    $menunggu = (int)$st->fetchColumn();

    $totalPeserta = count($peserta);
    $tugas = [];
    $wajibIds = [];
    foreach ($taskRows as $t) {
        $sch = monEffectiveSchedule($t['id'], $tanggal);
        if (!$sch) continue;
        $wajib = (int)$sch['wajib'] === 1;
        if ($wajib) $wajibIds[] = $t['id'];
        $isi = 0;
        foreach ($peserta as $p) { if (!empty($done[$t['id']][$p['santri_key']])) $isi++; }
        $tugas[] = [
            'program_task_id' => $t['id'],
            'nama' => $t['nama'],
            'kategori' => $t['kategori'],
            'wajib' => $wajib,
            'jumlah_isi' => $isi,
            'persen' => $totalPeserta > 0 ? (int)round($isi * 100 / $totalPeserta) : 0,
        ];
    }

    $santri = [];
    $sudahMengisi = 0;
    foreach ($peserta as $p) {
        $selesai = 0;
        foreach ($wajibIds as $tid) { if (!empty($done[$tid][$p['santri_key']])) $selesai++; }
        $any = false;
        foreach ($taskRows as $t) { if (!empty($done[$t['id']][$p['santri_key']])) { $any = true; break; } }
        if ($any) $sudahMengisi++;
        $santri[] = [
            'santri_key' => $p['santri_key'],
            'nama_santri' => $p['nama_santri'],
            'kelas' => $p['kelas'],
            'wajib_total' => count($wajibIds),
            'wajib_selesai' => $selesai,
            'persen' => count($wajibIds) > 0 ? (int)round($selesai * 100 / count($wajibIds)) : 0,
        ];
    }

    send([
        'tanggal' => $tanggal,
        'program' => $program,
        'ringkasan' => [
            'peserta_total' => $totalPeserta,
            'sudah_mengisi' => $sudahMengisi,
            'belum_mengisi' => $totalPeserta - $sudahMengisi,
            'menunggu_verifikasi' => $menunggu,
        ],
        'tugas' => $tugas,
        'santri' => $santri,
    ]);
}

/* ---------------- ADMIN: REKAP PERIODE (hanya baca) ---------------- */
// Kepatuhan dihitung dari tugas WAJIB berfrekuensi harian yang berlaku pada tiap tanggal (jadwal berversi).
function monRekapApi(string $method): void {
    if ($method !== 'GET') err('Method not allowed', 405);
    requireAdmin();
    $pdo = db();
    $pid = trim((string)($_GET['program_id'] ?? ''));
    if ($pid === '') err('program_id wajib diisi.', 400);
    $st = $pdo->prepare('SELECT id, nama, tanggal_mulai, tanggal_selesai, status FROM monitoring_programs WHERE id = ? AND deleted_at IS NULL');
    $st->execute([$pid]);
    $program = $st->fetch();
    if (!$program) err('Program tidak ditemukan.', 404);

    $today = date('Y-m-d');
    $dari = trim((string)($_GET['dari'] ?? ''));
    $sampai = trim((string)($_GET['sampai'] ?? ''));
    if ($dari === '') $dari = $program['tanggal_mulai'];
    if ($sampai === '') $sampai = min($today, $program['tanggal_selesai']);
    if (!monDate($dari) || !monDate($sampai)) err('Tanggal tidak valid (format YYYY-MM-DD).', 400);
    if ($sampai < $dari) err('Tanggal sampai tidak boleh sebelum tanggal dari.', 400);
    $jumlahHari = (int)round((strtotime($sampai) - strtotime($dari)) / 86400) + 1;
    if ($jumlahHari > 92) err('Rentang rekap maksimal 92 hari.', 400);

    $st = $pdo->prepare("SELECT santri_key, nama_santri, kelas FROM monitoring_student_programs WHERE program_id = ? AND status = 'aktif' ORDER BY nama_santri");
    $st->execute([$pid]);
    $peserta = $st->fetchAll();

    $st = $pdo->prepare('SELECT pt.id FROM monitoring_program_tasks pt JOIN monitoring_task_masters m ON m.id = pt.task_master_id WHERE pt.program_id = ? AND pt.aktif = 1 AND m.aktif = 1');
    $st->execute([$pid]);
    $taskIds = array_column($st->fetchAll(), 'id');

    $st = $pdo->prepare('SELECT santri_key, program_task_id, tanggal FROM monitoring_logs WHERE program_id = ? AND tanggal >= ? AND tanggal <= ?');
    $st->execute([$pid, $dari, $sampai]);
    $done = [];
    foreach ($st->fetchAll() as $r) $done[$r['santri_key']][$r['tanggal']][$r['program_task_id']] = true;

    $expected = [];
    $totalExpected = 0;
    for ($i = 0; $i < $jumlahHari; $i++) {
        $tgl = date('Y-m-d', strtotime($dari . ' +' . $i . ' day'));
        if ($tgl < $program['tanggal_mulai'] || $tgl > $program['tanggal_selesai']) continue;
        $ids = [];
        foreach ($taskIds as $tid) {
            $sch = monEffectiveSchedule($tid, $tgl);
            if ($sch && (int)$sch['wajib'] === 1 && $sch['frekuensi'] === 'harian') $ids[] = $tid;
        }
        if ($ids) { $expected[$tgl] = $ids; $totalExpected += count($ids); }
    }

    // Capaian sertifikat dihitung dari TOTAL seluruh tugas program (bukan rentang
    // rekap ini dan bukan hanya sampai hari ini), supaya kolom Sertifikat tidak
    // lolos hanya karena sempurna di beberapa hari pertama.
    $certDari = $program['tanggal_mulai'];
    $certSampai = $program['tanggal_selesai'];
    $certJumlahHari = (int)round((strtotime($certSampai) - strtotime($certDari)) / 86400) + 1;
    $ambang = monCertThreshold();
    $st = $pdo->prepare('SELECT santri_key, program_task_id, tanggal FROM monitoring_logs WHERE program_id = ? AND tanggal >= ? AND tanggal <= ?');
    $st->execute([$pid, $certDari, $certSampai]);
    $doneCert = [];
    foreach ($st->fetchAll() as $r) $doneCert[$r['santri_key']][$r['tanggal']][$r['program_task_id']] = true;
    $expectedCert = [];
    $totalExpectedCert = 0;
    for ($i = 0; $i < $certJumlahHari; $i++) {
        $tgl = date('Y-m-d', strtotime($certDari . ' +' . $i . ' day'));
        $ids = [];
        foreach ($taskIds as $tid) {
            $sch = monEffectiveSchedule($tid, $tgl);
            if ($sch && (int)$sch['wajib'] === 1 && $sch['frekuensi'] === 'harian') $ids[] = $tid;
        }
        if ($ids) { $expectedCert[$tgl] = $ids; $totalExpectedCert += count($ids); }
    }

    $santri = [];
    foreach ($peserta as $p) {
        $selesai = 0;
        foreach ($expected as $tgl => $ids) {
            foreach ($ids as $tid) { if (!empty($done[$p['santri_key']][$tgl][$tid])) $selesai++; }
        }
        $selesaiCert = 0;
        foreach ($expectedCert as $tgl => $ids) {
            foreach ($ids as $tid) { if (!empty($doneCert[$p['santri_key']][$tgl][$tid])) $selesaiCert++; }
        }
        $certPersen = $totalExpectedCert > 0 ? (int)round($selesaiCert * 100 / $totalExpectedCert) : 0;
        $hariTerisi = isset($done[$p['santri_key']]) ? count($done[$p['santri_key']]) : 0;
        $santri[] = [
            'santri_key' => $p['santri_key'],
            'nama_santri' => $p['nama_santri'],
            'kelas' => $p['kelas'],
            'hari_terisi' => $hariTerisi,
            'wajib_diharapkan' => $totalExpected,
            'wajib_selesai' => $selesai,
            'persen' => $totalExpected > 0 ? (int)round($selesai * 100 / $totalExpected) : 0,
            'cert_wajib_diharapkan' => $totalExpectedCert,
            'cert_wajib_selesai' => $selesaiCert,
            'cert_persen' => $certPersen,
            'cert_eligible' => $totalExpectedCert > 0 && $certPersen >= $ambang,
        ];
    }

    send([
        'program' => $program,
        'dari' => $dari,
        'sampai' => $sampai,
        'jumlah_hari' => $jumlahHari,
        'hari_berlaku' => count($expected),
        'cert_dari' => $certDari,
        'cert_sampai' => $certSampai,
        'catatan' => 'Hanya tugas wajib berfrekuensi harian yang dihitung.',
        'threshold' => $ambang,
        'santri' => $santri,
    ]);
}

/* ---------------- GRAFIK PERKEMBANGAN (admin: semua peserta; wali: anaknya saja) ----------------
 * Metrik sama dengan rekap/sertifikat: persen tugas WAJIB berfrekuensi harian
 * yang ada lognya, dihitung per tanggal dari jadwal berversi yang berlaku.
 * $peserta: daftar ['santri_key','nama_santri','kelas'] yang dihitung. */
function monGrafikCompute(PDO $pdo, array $program, array $peserta, string $dari, string $sampai): array {
    $st = $pdo->prepare('SELECT pt.id, m.nama, m.kategori FROM monitoring_program_tasks pt JOIN monitoring_task_masters m ON m.id = pt.task_master_id WHERE pt.program_id = ? AND pt.aktif = 1 AND m.aktif = 1 ORDER BY pt.urutan, m.nama');
    $st->execute([$program['id']]);
    $taskRows = $st->fetchAll();

    $st = $pdo->prepare('SELECT santri_key, program_task_id, tanggal FROM monitoring_logs WHERE program_id = ? AND tanggal >= ? AND tanggal <= ?');
    $st->execute([$program['id'], $dari, $sampai]);
    $done = [];
    foreach ($st->fetchAll() as $r) $done[$r['santri_key']][$r['tanggal']][$r['program_task_id']] = true;

    $jumlahHari = (int)round((strtotime($sampai) - strtotime($dari)) / 86400) + 1;
    $expected = []; // tanggal => [program_task_id wajib harian yang berlaku]
    $hariTugas = []; // program_task_id => jumlah hari berlaku sebagai wajib harian
    for ($i = 0; $i < $jumlahHari; $i++) {
        $tgl = date('Y-m-d', strtotime($dari . ' +' . $i . ' day'));
        if ($tgl < $program['tanggal_mulai'] || $tgl > $program['tanggal_selesai']) continue;
        $ids = [];
        foreach ($taskRows as $t) {
            $sch = monEffectiveSchedule($t['id'], $tgl);
            if ($sch && (int)$sch['wajib'] === 1 && $sch['frekuensi'] === 'harian') {
                $ids[] = $t['id'];
                $hariTugas[$t['id']] = ($hariTugas[$t['id']] ?? 0) + 1;
            }
        }
        if ($ids) $expected[$tgl] = $ids;
    }

    $perSantri = [];
    foreach ($peserta as $p) {
        $perSantri[$p['santri_key']] = [
            'santri_key' => $p['santri_key'], 'nama_santri' => $p['nama_santri'], 'kelas' => $p['kelas'],
            'diharapkan' => 0, 'selesai' => 0,
            'hari_terisi' => isset($done[$p['santri_key']]) ? count($done[$p['santri_key']]) : 0,
        ];
    }
    $perKelas = [];
    foreach ($peserta as $p) {
        $k = trim((string)$p['kelas']) !== '' ? trim((string)$p['kelas']) : '(Tanpa kelas)';
        if (!isset($perKelas[$k])) $perKelas[$k] = ['kelas' => $k, 'santri' => 0, 'diharapkan' => 0, 'selesai' => 0];
        $perKelas[$k]['santri']++;
    }
    $perTugas = [];
    foreach ($taskRows as $t) {
        if (empty($hariTugas[$t['id']])) continue;
        $perTugas[$t['id']] = [
            'program_task_id' => $t['id'], 'nama' => $t['nama'], 'kategori' => $t['kategori'],
            'hari_berlaku' => $hariTugas[$t['id']],
            'diharapkan' => count($peserta) * $hariTugas[$t['id']], 'selesai' => 0,
        ];
    }

    $harian = [];
    $totalHarapan = 0; $totalSelesai = 0;
    foreach ($expected as $tgl => $ids) {
        $selesaiHari = 0;
        foreach ($peserta as $p) {
            $sk = $p['santri_key'];
            $kelas = trim((string)$p['kelas']) !== '' ? trim((string)$p['kelas']) : '(Tanpa kelas)';
            $perSantri[$sk]['diharapkan'] += count($ids);
            $perKelas[$kelas]['diharapkan'] += count($ids);
            foreach ($ids as $tid) {
                if (!empty($done[$sk][$tgl][$tid])) {
                    $selesaiHari++;
                    $perSantri[$sk]['selesai']++;
                    $perKelas[$kelas]['selesai']++;
                    $perTugas[$tid]['selesai']++;
                }
            }
        }
        $harapanHari = count($peserta) * count($ids);
        $totalHarapan += $harapanHari; $totalSelesai += $selesaiHari;
        $harian[] = [
            'tanggal' => $tgl, 'diharapkan' => $harapanHari, 'selesai' => $selesaiHari,
            'persen' => $harapanHari > 0 ? (int)round($selesaiHari * 100 / $harapanHari) : 0,
            'kumulatif_persen' => $totalHarapan > 0 ? (int)round($totalSelesai * 100 / $totalHarapan) : 0,
        ];
    }

    $pct = static fn(array $r): int => ($r['diharapkan'] ?? 0) > 0 ? (int)round($r['selesai'] * 100 / $r['diharapkan']) : 0;
    $kelasList = array_values($perKelas);
    usort($kelasList, static fn($a, $b) => strnatcasecmp($a['kelas'], $b['kelas']));
    foreach ($kelasList as &$r) $r['persen'] = $pct($r);
    unset($r);
    $santriList = array_values($perSantri);
    foreach ($santriList as &$r) $r['persen'] = $pct($r);
    unset($r);
    usort($santriList, static fn($a, $b) => ($b['persen'] <=> $a['persen']) ?: ($b['selesai'] <=> $a['selesai']) ?: strcmp($a['nama_santri'], $b['nama_santri']));
    $tugasList = array_values($perTugas);
    foreach ($tugasList as &$r) $r['persen'] = $pct($r);
    unset($r);

    return [
        'harian' => $harian,
        'per_kelas' => $kelasList,
        'per_santri' => $santriList,
        'per_tugas' => $tugasList,
        'ringkasan' => [
            'peserta_total' => count($peserta),
            'hari_berlaku' => count($expected),
            'tugas_wajib_harian' => count($hariTugas),
            'diharapkan' => $totalHarapan,
            'selesai' => $totalSelesai,
            'persen' => $totalHarapan > 0 ? (int)round($totalSelesai * 100 / $totalHarapan) : 0,
        ],
    ];
}

function monGrafikApi(string $method): void {
    if ($method !== 'GET') err('Method not allowed', 405);
    $u = requireAuth();
    $pdo = db();
    $today = date('Y-m-d');
    $dariIn = trim((string)($_GET['dari'] ?? ''));
    $sampaiIn = trim((string)($_GET['sampai'] ?? ''));
    if (($dariIn !== '' && !monDate($dariIn)) || ($sampaiIn !== '' && !monDate($sampaiIn))) err('Tanggal tidak valid (format YYYY-MM-DD).', 400);

    if ($u['role'] === 'admin') {
        $pid = trim((string)($_GET['program_id'] ?? ''));
        if ($pid === '') err('program_id wajib diisi.', 400);
        $st = $pdo->prepare('SELECT id, nama, tanggal_mulai, tanggal_selesai, status FROM monitoring_programs WHERE id = ? AND deleted_at IS NULL');
        $st->execute([$pid]);
        $program = $st->fetch();
        if (!$program) err('Program tidak ditemukan.', 404);
        $dari = $dariIn !== '' ? $dariIn : $program['tanggal_mulai'];
        $sampai = $sampaiIn !== '' ? $sampaiIn : min($today, $program['tanggal_selesai']);
        if ($sampai < $dari && $dariIn === '' && $sampaiIn === '') $sampai = $dari; // program belum mulai: tampilkan hari pertamanya (kosong)
        if ($sampai < $dari) err('Tanggal sampai tidak boleh sebelum tanggal dari.', 400);
        $jumlahHari = (int)round((strtotime($sampai) - strtotime($dari)) / 86400) + 1;
        if ($jumlahHari > 92) err('Rentang grafik maksimal 92 hari.', 400);
        $st = $pdo->prepare("SELECT santri_key, nama_santri, kelas FROM monitoring_student_programs WHERE program_id = ? AND status = 'aktif' ORDER BY nama_santri");
        $st->execute([$pid]);
        $peserta = $st->fetchAll();
        $out = monGrafikCompute($pdo, $program, $peserta, $dari, $sampai);
        send(array_merge([
            'scope' => 'admin', 'program' => $program, 'dari' => $dari, 'sampai' => $sampai,
            'jumlah_hari' => $jumlahHari,
            'catatan' => 'Hanya tugas wajib berfrekuensi harian yang dihitung; hari tanpa tugas wajib berlaku dilewati.',
        ], $out));
    }

    if ($u['role'] !== 'wali') err('Akses ditolak.', 403);
    guardWaliFeature($u, 'monitoring_grafik');
    $child = assertWaliOwnsChild($u, (string)($_GET['child_id'] ?? ''));
    $skey = monSantriKey($child);

    $st = $pdo->prepare("SELECT p.id, p.nama, p.tanggal_mulai, p.tanggal_selesai, p.status, sp.nama_santri, sp.kelas FROM monitoring_programs p JOIN monitoring_student_programs sp ON sp.program_id = p.id WHERE sp.santri_key = ? AND sp.status = 'aktif' AND p.deleted_at IS NULL ORDER BY p.tanggal_mulai DESC");
    $st->execute([$skey]);
    $programs = $st->fetchAll();

    $pid = trim((string)($_GET['program_id'] ?? ''));
    $program = null;
    foreach ($programs as $p) { if ($pid === '' || $p['id'] === $pid) { $program = $p; break; } }
    if ($pid !== '' && !$program) err('Anak ini tidak terdaftar pada program tersebut.', 403);

    if (!$program) {
        send([
            'scope' => 'wali', 'program' => null, 'programs' => [],
            'dari' => $dariIn !== '' ? $dariIn : $today, 'sampai' => $sampaiIn !== '' ? $sampaiIn : $today,
            'jumlah_hari' => 1, 'harian' => [], 'per_kelas' => [], 'per_santri' => [], 'per_tugas' => [],
            'ringkasan' => ['peserta_total' => 0, 'hari_berlaku' => 0, 'tugas_wajib_harian' => 0, 'diharapkan' => 0, 'selesai' => 0, 'persen' => 0],
            'catatan' => 'Anak ini belum terdaftar pada program monitoring mana pun.',
        ]);
    }

    $sampai = $sampaiIn !== '' ? $sampaiIn : min($today, $program['tanggal_selesai']);
    if ($sampai < $program['tanggal_mulai']) $sampai = $program['tanggal_mulai'];
    $dari = $dariIn !== '' ? $dariIn : max($program['tanggal_mulai'], date('Y-m-d', strtotime($sampai . ' -29 days')));
    if ($sampai < $dari) err('Tanggal sampai tidak boleh sebelum tanggal dari.', 400);
    $jumlahHari = (int)round((strtotime($sampai) - strtotime($dari)) / 86400) + 1;
    if ($jumlahHari > 92) err('Rentang grafik maksimal 92 hari.', 400);

    // Wali hanya menghitung anaknya sendiri (isolasi data): cukup satu peserta.
    $peserta = [[
        'santri_key' => $skey,
        'nama_santri' => (string)($program['nama_santri'] ?? $child['nama_santri']),
        'kelas' => (string)($program['kelas'] ?? $child['kelas']),
    ]];
    $pubPrograms = array_map(static fn($p) => ['id' => $p['id'], 'nama' => $p['nama'], 'tanggal_mulai' => $p['tanggal_mulai'], 'tanggal_selesai' => $p['tanggal_selesai'], 'status' => $p['status']], $programs);
    $out = monGrafikCompute($pdo, $program, $peserta, $dari, $sampai);
    send(array_merge([
        'scope' => 'wali', 'program' => ['id' => $program['id'], 'nama' => $program['nama'], 'tanggal_mulai' => $program['tanggal_mulai'], 'tanggal_selesai' => $program['tanggal_selesai'], 'status' => $program['status']],
        'programs' => $pubPrograms,
        'child' => ['id' => $child['id'], 'nama_santri' => $child['nama_santri'], 'kelas' => $child['kelas']],
        'dari' => $dari, 'sampai' => $sampai, 'jumlah_hari' => $jumlahHari,
        'catatan' => 'Hanya tugas wajib berfrekuensi harian yang dihitung; hari tanpa tugas wajib berlaku dilewati.',
    ], $out));
}

/* ---------------- WALI: TAMPILAN MUTABAAH ---------------- */
function monMyApi(string $method): void {
    if ($method !== 'GET') err('Method not allowed', 405);
    $u = requireAuth();
    guardWaliFeature($u, 'monitoring');
    $child = assertWaliOwnsChild($u, (string)($_GET['child_id'] ?? ''));
    $today = date('Y-m-d');
    $tanggal = trim((string)($_GET['tanggal'] ?? ''));
    if ($tanggal === '') $tanggal = $today;
    if (!monDate($tanggal)) err('Tanggal tidak valid.', 400);
    $skey = monSantriKey($child);
    $pdo = db();

    $st = $pdo->prepare("SELECT p.id, p.nama, p.deskripsi, p.tanggal_mulai, p.tanggal_selesai FROM monitoring_programs p JOIN monitoring_student_programs sp ON sp.program_id = p.id WHERE sp.santri_key = ? AND sp.status = 'aktif' AND p.status = 'aktif' AND p.deleted_at IS NULL AND p.tanggal_mulai <= ? AND p.tanggal_selesai >= ? ORDER BY p.tanggal_mulai");
    $st->execute([$skey, $tanggal, $tanggal]);
    $programs = $st->fetchAll();

    foreach ($programs as &$p) {
        $tq = $pdo->prepare('SELECT pt.id, m.nama, m.kategori, m.deskripsi, m.jenis_input, m.opsi_json FROM monitoring_program_tasks pt JOIN monitoring_task_masters m ON m.id = pt.task_master_id WHERE pt.program_id = ? AND pt.aktif = 1 AND m.aktif = 1 ORDER BY pt.urutan, m.nama');
        $tq->execute([$p['id']]);
        $tasks = [];
        $wajibTotal = 0; $wajibSelesai = 0;
        foreach ($tq->fetchAll() as $t) {
            $sch = monEffectiveSchedule($t['id'], $tanggal);
            if (!$sch) continue;
            $lq = $pdo->prepare('SELECT id, entry_no, nilai_bool, nilai_angka, nilai_teks, nilai_pilihan, alasan, status FROM monitoring_logs WHERE program_task_id = ? AND santri_key = ? AND tanggal = ? ORDER BY entry_no');
            $lq->execute([$t['id'], $skey, $tanggal]);
            $logs = $lq->fetchAll();
            if ((int)$sch['wajib'] === 1) { $wajibTotal++; if ($logs) $wajibSelesai++; }
            $tasks[] = [
                'program_task_id' => $t['id'],
                'nama' => $t['nama'],
                'kategori' => $t['kategori'],
                'deskripsi' => $t['deskripsi'],
                'jenis_input' => $t['jenis_input'],
                'opsi' => json_decode((string)($t['opsi_json'] ?? ''), true) ?: [],
                'frekuensi' => $sch['frekuensi'],
                'target' => $sch['target'] !== null ? (float)$sch['target'] : null,
                'satuan' => $sch['satuan'],
                'wajib' => (int)$sch['wajib'] === 1,
                'perlu_bukti' => (int)$sch['perlu_bukti'] === 1,
                'perlu_verifikasi' => (int)$sch['perlu_verifikasi'] === 1,
                'multi_entry' => (int)$sch['multi_entry'] === 1,
                'batas_waktu' => $sch['batas_waktu'],
                'logs' => $logs,
            ];
        }
        $p['tugas'] = $tasks;
        $p['progres'] = ['wajib_total' => $wajibTotal, 'wajib_selesai' => $wajibSelesai, 'persen' => $wajibTotal > 0 ? (int)round($wajibSelesai * 100 / $wajibTotal) : 0];
        // Sertifikat dinilai dari TOTAL seluruh tugas program (s/d tanggal_selesai),
        // bukan hanya sampai hari ini — agar di awal program tidak langsung lolos 75%.
        $certSampai = $p['tanggal_selesai'];
        $progStats = monCalcStudentProgress($pdo, $p, $skey, $p['tanggal_mulai'], $certSampai);
        $ambang = monCertThreshold();
        $p['sertifikat'] = [
            'boleh_wali' => monCertWaliBolehUnduh(),
            'eligible' => $progStats['diharapkan'] > 0 && $progStats['persen'] >= $ambang,
            'threshold' => $ambang,
            'persen' => $progStats['persen'],
            'wajib_selesai' => $progStats['selesai'],
            'wajib_diharapkan' => $progStats['diharapkan'],
            'dari' => $p['tanggal_mulai'],
            'sampai' => $certSampai,
        ];
    }
    unset($p);

    send([
        'tanggal' => $tanggal,
        'hari_ini' => $today,
        'batas_mundur_hari' => MON_BACKFILL_DAYS,
        'child' => ['id' => $child['id'], 'nama_santri' => $child['nama_santri'], 'kelas' => $child['kelas']],
        'programs' => $programs,
    ]);
}

/* ---------------- WALI: KIRIM MUTABAAH ---------------- */
function monParseValue(string $jenis, $nilai, ?string $opsiJson, $alasan = null): array {
    // Kembalian: [nilai_bool, nilai_angka, nilai_teks, nilai_pilihan, alasan]
    // Alasan hanya untuk tugas checkbox yang dijawab Tidak (opsional, maks 1000 char).
    switch ($jenis) {
        case 'checkbox':
            $bool = ($nilai === true || $nilai === 1 || $nilai === '1' || $nilai === 'true') ? 1 : 0;
            $als = $bool === 0 ? monText($alasan, 1000) : '';
            return [$bool, null, null, null, $als !== '' ? $als : null];
        case 'number':
        case 'target':
            if (!is_numeric($nilai)) err('Nilai harus berupa angka.', 400);
            $n = (float)$nilai;
            if ($n < 0 || $n > 100000) err('Nilai angka di luar batas (0 - 100000).', 400);
            return [null, $n, null, null, null];
        case 'text':
            $t = monText($nilai, 2000);
            if ($t === '') err('Catatan tidak boleh kosong.', 400);
            return [null, null, $t, null, null];
        case 'select':
            $opsi = json_decode((string)$opsiJson, true) ?: [];
            if (!in_array((string)$nilai, $opsi, true)) err('Pilihan tidak valid.', 400);
            return [null, null, null, (string)$nilai, null];
        case 'photo':
        case 'video':
            // Nilai kosong; bukti (foto/video) diupload lewat aksi mon_evidence.
            return [null, null, null, null, null];
        default:
            err('Jenis input tidak dikenal.', 400);
    }
    return [null, null, null, null, null];
}

function monSubmitApi(string $method): void {
    if ($method !== 'POST') err('Method not allowed', 405);
    $u = requireAuth();
    if ($u['role'] !== 'wali') err('Pengisian mutabaah hanya lewat akun wali.', 403);
    guardWaliFeature($u, 'monitoring');
    $rl = 'mon_submit_' . $u['id'];
    if (!rateCheck($rl, 120, 60)) err('Terlalu banyak pengiriman. Coba lagi sebentar.', 429);
    rateHit($rl, 60);

    $child = assertWaliOwnsChild($u, (string)($_GET['child_id'] ?? ''));
    $skey = monSantriKey($child);
    $b = body();
    $tanggal = trim((string)($b['tanggal'] ?? ''));
    if (!monDate($tanggal)) err('Tanggal tidak valid.', 400);
    $today = date('Y-m-d');
    if ($tanggal > $today) err('Tanggal tidak boleh di masa depan.', 400);
    if ($tanggal < date('Y-m-d', strtotime($today . ' -' . MON_BACKFILL_DAYS . ' days'))) err('Pengisian hanya boleh mundur maksimal ' . MON_BACKFILL_DAYS . ' hari.', 400);

    $pdo = db();
    $ptId = trim((string)($b['program_task_id'] ?? ''));
    $q = $pdo->prepare('SELECT pt.id, pt.program_id, pt.aktif AS pt_aktif, p.status AS p_status, p.tanggal_mulai AS p_mulai, p.tanggal_selesai AS p_selesai, p.deleted_at AS p_deleted, m.nama, m.kategori, m.jenis_input, m.opsi_json, m.aktif AS m_aktif FROM monitoring_program_tasks pt JOIN monitoring_programs p ON p.id = pt.program_id JOIN monitoring_task_masters m ON m.id = pt.task_master_id WHERE pt.id = ?');
    $q->execute([$ptId]);
    $t = $q->fetch();
    if (!$t || $t['p_deleted'] !== null) err('Tugas tidak ditemukan.', 404);
    if ($t['p_status'] !== 'aktif' || (int)$t['pt_aktif'] !== 1 || (int)$t['m_aktif'] !== 1) err('Tugas ini sedang tidak aktif.', 409);
    if ($tanggal < $t['p_mulai'] || $tanggal > $t['p_selesai']) err('Tanggal di luar periode program.', 400);

    $q = $pdo->prepare("SELECT id FROM monitoring_student_programs WHERE program_id = ? AND santri_key = ? AND status = 'aktif'");
    $q->execute([$t['program_id'], $skey]);
    if (!$q->fetch()) err('Santri tidak terdaftar pada program ini.', 403);

    $sch = monEffectiveSchedule($ptId, $tanggal);
    if (!$sch) err('Tugas tidak berlaku pada tanggal tersebut.', 400);

    [$vBool, $vAngka, $vTeks, $vPilih, $vAlasan] = monParseValue((string)$t['jenis_input'], $b['nilai'] ?? null, $t['opsi_json'], $b['alasan'] ?? null);
    $status = ((int)$sch['perlu_verifikasi'] === 1) ? 'menunggu_verifikasi' : 'dikirim';
    $now = date('c');

    if ((int)$sch['multi_entry'] === 1) {
        $q = $pdo->prepare('SELECT MAX(entry_no) FROM monitoring_logs WHERE program_task_id = ? AND santri_key = ? AND tanggal = ?');
        $q->execute([$ptId, $skey, $tanggal]);
        $entry = (int)$q->fetchColumn() + 1;
        if ($entry > 20) err('Maksimal 20 entri per tugas per hari.', 400);
    } else {
        $entry = 1;
    }

    $q = $pdo->prepare('SELECT id, status FROM monitoring_logs WHERE program_task_id = ? AND santri_key = ? AND tanggal = ? AND entry_no = ?');
    $q->execute([$ptId, $skey, $tanggal, $entry]);
    $ex = $q->fetch();
    if ($ex) {
        if ($ex['status'] === 'terverifikasi') err('Laporan sudah terverifikasi dan tidak bisa diubah.', 409);
        $pdo->prepare('UPDATE monitoring_logs SET schedule_id = ?, nilai_bool = ?, nilai_angka = ?, nilai_teks = ?, nilai_pilihan = ?, alasan = ?, target_snapshot = ?, satuan_snapshot = ?, status = ?, submitted_by = ?, submitted_at = ?, updated_at = ? WHERE id = ?')
            ->execute([$sch['id'], $vBool, $vAngka, $vTeks, $vPilih, $vAlasan, $sch['target'], $sch['satuan'], $status, $u['id'], $now, $now, $ex['id']]);
        $logId = $ex['id'];
        $aksi = 'ubah_laporan';
    } else {
        $logId = uid('log');
        $pdo->prepare('INSERT INTO monitoring_logs (id, program_id, program_task_id, schedule_id, santri_key, tanggal, entry_no, nilai_bool, nilai_angka, nilai_teks, nilai_pilihan, alasan, task_nama, kategori, jenis_input, target_snapshot, satuan_snapshot, status, submitted_by, submitted_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([$logId, $t['program_id'], $ptId, $sch['id'], $skey, $tanggal, $entry, $vBool, $vAngka, $vTeks, $vPilih, $vAlasan, $t['nama'], $t['kategori'], $t['jenis_input'], $sch['target'], $sch['satuan'], $status, $u['id'], $now, $now, $now]);
        $aksi = 'kirim_laporan';
    }
    monAudit($u, $aksi, 'log', $logId, ['santri_key' => $skey, 'tanggal' => $tanggal, 'tugas' => $t['nama'], 'nilai_bool' => $vBool, 'alasan' => $vAlasan]);
    send(['ok' => true, 'id' => $logId, 'status' => $status, 'entry_no' => $entry]);
}

/* ---------------- WALI/ADMIN: UPLOAD BUKTI FOTO/VIDEO ----------------
 * File diupload lewat multipart (input name="bukti") + log_id (form field).
 * Satu log boleh punya banyak bukti (multi_entry / foto / video).
 * Aksi ini melengkapi mon_submit untuk jenis input photo/video (nilai kosong). */
function monEvidenceApi(string $method): void {
    if ($method !== 'POST') err('Method not allowed', 405);
    $u = requireAuth();
    if (empty($_FILES['bukti']) || !is_array($_FILES['bukti']) || ($_FILES['bukti']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        err('Pilih file bukti dulu.', 400);
    }
    $file = $_FILES['bukti'];
    if ((int)($file['error'] ?? 1) !== UPLOAD_ERR_OK) err('Upload gagal. Coba file lain.', 400);
    $size = (int)($file['size'] ?? 0);
    if ($size > 20 * 1024 * 1024) err('Ukuran file maksimal 20 MB.', 400);
    $logId = trim((string)($_POST['log_id'] ?? ''));
    if ($logId === '') err('log_id wajib diisi.', 400);

    $pdo = db();
    $st = $pdo->prepare('SELECT * FROM monitoring_logs WHERE id = ?');
    $st->execute([$logId]);
    $log = $st->fetch();
    if (!$log) err('Log tidak ditemukan.', 404);
    if (!in_array((string)$log['jenis_input'], ['photo', 'video'], true)) err('Log ini bukan tugas foto/video.', 400);

    // Otoritas: admin, atau wali yang milik santri dari log.
    if ($u['role'] !== 'admin') {
        if ($u['role'] !== 'wali') err('Akses ditolak.', 403);
        guardWaliFeature($u, 'monitoring');
        $child = null;
        foreach (getWaliChildren($u['id']) as $c) {
            if (monSantriKey($c) === (string)$log['santri_key']) { $child = $c; break; }
        }
        if (!$child) err('Akses ditolak: santri tidak ditemukan.', 403);
        assertWaliOwnsChild($u, (string)$child['id']);
    }

    $allowedMimes = $log['jenis_input'] === 'photo'
        ? ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp']
        : ['video/mp4' => 'mp4', 'video/webm' => 'webm'];
    $mime = (string)($file['type'] ?? '');
    if (!isset($allowedMimes[$mime])) err('Format tidak valid untuk tugas ' . $log['jenis_input'] . '.', 400);
    $ext = $allowedMimes[$mime];

    $dir = dirname(PORTAL_DB_PATH) . '/monitoring_evidence';
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    $id = uid('evd');
    $dest = $dir . '/' . $id . '.' . $ext;
    if (!move_uploaded_file((string)($file['tmp_name'] ?? ''), $dest)) err('Gagal menyimpan file.', 500);

    $sha = hash_file('sha256', $dest) ?: '';
    $now = date('c');
    $pdo->prepare('INSERT INTO monitoring_evidences (id, log_id, jenis, file_name, original_name, mime, size_bytes, sha256, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([
            $id,
            $logId,
            (string)$log['jenis_input'],
            basename($dest),
            (string)($file['name'] ?? ''),
            $mime,
            $size,
            $sha,
            $u['id'],
            $now,
        ]);
    monAudit($u, 'upload_bukti', 'eviden', $id, ['log_id' => $logId, 'jenis' => $log['jenis_input'], 'file' => basename($dest)]);
    send(['ok' => true, 'id' => $id, 'log_id' => $logId, 'jenis' => $log['jenis_input'], 'file_name' => basename($dest), 'mime' => $mime]);
}

/* ---------------- ADMIN: VERIFIKASI LOG MENUNGGU VERIFIKASI ---------------- */
function monVerifyApi(string $method): void {
    if ($method !== 'POST') err('Method not allowed', 405);
    $u = requireAdmin();
    $b = body();
    $logId = trim((string)($b['log_id'] ?? ''));
    if ($logId === '') err('log_id wajib diisi.', 400);
    $st = db()->prepare('SELECT * FROM monitoring_logs WHERE id = ?');
    $st->execute([$logId]);
    $log = $st->fetch();
    if (!$log) err('Log tidak ditemukan.', 404);
    if ($log['status'] !== 'menunggu_verifikasi') err('Log hanya bisa diverifikasi saat menunggu verifikasi.', 409);
    $status = (string)($b['status'] ?? 'terverifikasi');
    if (!in_array($status, ['terverifikasi', 'perlu_perbaikan'], true)) err('Status tidak valid.', 400);
    $catatan = monText($b['catatan'] ?? '', 2000);
    $id = uid('vf');
    $now = date('c');
    db()->prepare('INSERT INTO monitoring_verifications (id, log_id, verifier_id, verifier_role, status, catatan, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $logId, $u['id'], 'admin', $status, $catatan !== '' ? $catatan : null, $now]);
    db()->prepare('UPDATE monitoring_logs SET status = ? WHERE id = ?')->execute([$status, $logId]);
    monAudit($u, 'verifikasi', 'verifikasi', $id, ['log_id' => $logId, 'status' => $status, 'catatan' => $catatan]);
    send(['ok' => true, 'id' => $id, 'log_id' => $logId, 'status' => $status]);
}
/* ---------------- ADMIN: DAFTAR LOG (untuk verifikasi & riwayat) ---------------- */
function monLogsApi(string $method): void {
    if ($method !== 'GET') err('Method not allowed', 405);
    requireAdmin();
    $pdo = db();
    $pid = trim((string)($_GET['program_id'] ?? ''));
    if ($pid === '') err('program_id wajib diisi.', 400);
    $q = "SELECT l.*, pt.task_master_id, m.nama AS task_nama, m.kategori FROM monitoring_logs l JOIN monitoring_program_tasks pt ON pt.id = l.program_task_id JOIN monitoring_task_masters m ON m.id = pt.task_master_id WHERE l.program_id = ? ORDER BY l.tanggal, l.program_task_id, l.entry_no";
    $st = $pdo->prepare($q);
    $st->execute([$pid]);
    $rows = $st->fetchAll();
    foreach ($rows as &$r) {
        $st2 = $pdo->prepare('SELECT status FROM monitoring_verifications WHERE log_id = ? ORDER BY created_at DESC LIMIT 1');
        $st2->execute([$r['id']]);
        $r['verifikasi_status'] = $st2->fetchColumn();
    }
    unset($r);
    send(['list' => $rows]);
}

/* Setting sertifikat (tab Pengaturan, app_settings): ambang % default dari konstanta
 * bila setting kosong/tidak valid; izin wali mengunduh sertifikat anaknya sendiri. */
function monCertThreshold(): int {
    $v = trim((string)(getAppSettings()['mon_cert_min_persen'] ?? ''));
    if ($v === '' || !is_numeric($v)) return MON_CERT_MIN_PERSEN;
    return max(0, min(100, (int)(float)$v));
}
function monCertWaliBolehUnduh(): bool {
    return (string)(getAppSettings()['mon_cert_wali_unduh'] ?? '1') !== '0';
}

/* Hitung capaian tugas wajib harian santri secara akumulatif selama rentang [$dari, $sampai]
 * dalam periode program (bukan harian), dipakai bersama oleh mon_my dan mon_certificate.
 * Untuk sertifikat, pemanggil wajib memakai rentang SELURUH program
 * (tanggal_mulai s/d tanggal_selesai) sebagai penyebut — bukan sampai hari ini. */
function monCalcStudentProgress(PDO $pdo, array $program, string $skey, string $dari, string $sampai): array {
    if ($sampai < $dari) {
        return ['selesai' => 0, 'diharapkan' => 0, 'persen' => 0, 'hari_terisi' => 0, 'hari_berlaku' => 0];
    }
    $jumlahHari = (int)round((strtotime($sampai) - strtotime($dari)) / 86400) + 1;
    $st = $pdo->prepare('SELECT pt.id FROM monitoring_program_tasks pt JOIN monitoring_task_masters m ON m.id = pt.task_master_id WHERE pt.program_id = ? AND pt.aktif = 1 AND m.aktif = 1');
    $st->execute([$program['id']]);
    $taskIds = array_column($st->fetchAll(), 'id');

    $st = $pdo->prepare('SELECT program_task_id, tanggal FROM monitoring_logs WHERE program_id = ? AND santri_key = ? AND tanggal >= ? AND tanggal <= ?');
    $st->execute([$program['id'], $skey, $dari, $sampai]);
    $done = [];
    foreach ($st->fetchAll() as $r) $done[$r['tanggal']][$r['program_task_id']] = true;

    $selesai = 0;
    $totalExpected = 0;
    $hariBerlaku = 0;
    for ($i = 0; $i < $jumlahHari; $i++) {
        $tgl = date('Y-m-d', strtotime($dari . ' +' . $i . ' day'));
        if ($tgl < $program['tanggal_mulai'] || $tgl > $program['tanggal_selesai']) continue;
        $ids = [];
        foreach ($taskIds as $tid) {
            $sch = monEffectiveSchedule($tid, $tgl);
            if ($sch && (int)$sch['wajib'] === 1 && $sch['frekuensi'] === 'harian') $ids[] = $tid;
        }
        if (!$ids) continue;
        $hariBerlaku++;
        $totalExpected += count($ids);
        foreach ($ids as $tid) { if (!empty($done[$tgl][$tid])) $selesai++; }
    }
    return [
        'selesai' => $selesai,
        'diharapkan' => $totalExpected,
        'persen' => $totalExpected > 0 ? (int)round($selesai * 100 / $totalExpected) : 0,
        'hari_terisi' => count($done),
        'hari_berlaku' => $hariBerlaku,
    ];
}

/* ---------------- SERTIFIKAT (pencapaian tugas wajib harian >= ambang setting, default 75%) ----------------
 * Admin: params program_id + santri_key (atau child_id). Wali: program_id + child_id miliknya,
 * hanya bila setting mon_cert_wali_unduh aktif. Ambang dinilai dari TOTAL seluruh tugas
 * program (tanggal_mulai s/d tanggal_selesai), bukan dari tugas sampai hari ini —
 * parameter dari/sampai dari klien sengaja diabaikan agar sertifikat tidak bisa
 * lolos hanya karena sempurna di beberapa hari pertama program. */
function monCertificateApi(string $method): void {
    if ($method !== 'GET') err('Method not allowed', 405);
    $u = requireAuth();
    $pdo = db();
    $pid = trim((string)($_GET['program_id'] ?? ''));
    if ($pid === '') err('program_id wajib diisi.', 400);
    $st = $pdo->prepare('SELECT id, nama, tanggal_mulai, tanggal_selesai, status FROM monitoring_programs WHERE id = ? AND deleted_at IS NULL');
    $st->execute([$pid]);
    $program = $st->fetch();
    if (!$program) err('Program tidak ditemukan.', 404);

    if ($u['role'] === 'wali') {
        guardWaliFeature($u, 'monitoring');
        if (!monCertWaliBolehUnduh()) err('Sertifikat hanya dapat diterbitkan oleh admin pondok.', 403);
        $child = assertWaliOwnsChild($u, (string)($_GET['child_id'] ?? ''));
        $skey = monSantriKey($child);
    } else {
        // admin (termasuk pratinjau): santri_key langsung, atau child_id
        $skey = trim((string)($_GET['santri_key'] ?? ''));
        if ($skey === '' && trim((string)($_GET['child_id'] ?? '')) !== '') {
            $stC = $pdo->prepare('SELECT * FROM wali_children WHERE id = ?');
            $stC->execute([trim((string)$_GET['child_id'])]);
            $childRow = $stC->fetch();
            if (!$childRow) err('Data anak tidak ditemukan.', 404);
            $skey = monSantriKey($childRow);
        }
        if ($skey === '') err('santri_key wajib diisi.', 400);
    }

    $st = $pdo->prepare("SELECT santri_key, nis, nama_santri, kelas FROM monitoring_student_programs WHERE program_id = ? AND santri_key = ? AND status = 'aktif'");
    $st->execute([$pid, $skey]);
    $peserta = $st->fetch();
    if (!$peserta) err('Santri tidak terdaftar aktif pada program ini.', 404);

    // Selalu seluruh program: penyebutnya total tugas wajib harian dari
    // tanggal_mulai s/d tanggal_selesai. (Dulu sampai = hari ini, sehingga
    // program 14 hari yang sempurna 6 hari pertama sudah 100%/lolos.)
    $dari = $program['tanggal_mulai'];
    $sampai = $program['tanggal_selesai'];
    $jumlahHari = (int)round((strtotime($sampai) - strtotime($dari)) / 86400) + 1;
    if ($jumlahHari > 730) err('Rentang program melebihi 730 hari.', 400);

    $stats = monCalcStudentProgress($pdo, $program, $skey, $dari, $sampai);
    $settings = getAppSettings();
    $ambang = monCertThreshold();
    send([
        'eligible' => $stats['diharapkan'] > 0 && $stats['persen'] >= $ambang,
        'threshold' => $ambang,
        'persen' => $stats['persen'],
        'wajib_selesai' => $stats['selesai'],
        'wajib_diharapkan' => $stats['diharapkan'],
        'hari_terisi' => $stats['hari_terisi'],
        'hari_berlaku' => $stats['hari_berlaku'],
        'dari' => $dari,
        'sampai' => $sampai,
        'program' => $program,
        'santri' => $peserta,
        'nama_pesantren' => trim((string)($settings['nama_pesantren'] ?? '')),
        'penandatangan' => [
            'nama' => trim((string)($settings['mon_cert_penandatangan_nama'] ?? '')),
            'jabatan' => trim((string)($settings['mon_cert_penandatangan_jabatan'] ?? '')),
        ],
        'nomor' => 'CERT/' . strtoupper(substr(hash('sha256', $pid . '|' . $skey . '|' . $dari . '|' . $sampai), 0, 8)) . '/' . date('Y', strtotime($sampai)),
        'tanggal_terbit' => date('Y-m-d'),
    ]);
}
