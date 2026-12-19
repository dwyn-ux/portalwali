<?php
/**
 * Migration 003 — Kategori tugas "ramadhan" untuk Monitoring Santri.
 * - Master seed "Puasa Ramadan penuh" (tsk_seed_06) pindah dari ibadah_wajib
 *   ke ramadhan, hanya bila nama+kategorinya masih seperti seed bawaan
 *   (master yang sudah diubah admin tidak disentuh). Instalasi fresh sudah
 *   mendapat kategori ramadhan langsung dari 002, jadi UPDATE ini 0 baris di sana.
 * - Tambah seed "Salat Tarawih" (tsk_seed_34, NONAKTIF seperti seed 002).
 * Log lama tidak diubah: kolom kategori di monitoring_logs adalah snapshot saat kirim.
 */
$q = function ($v): string { return $v === null ? 'NULL' : "'" . str_replace("'", "''", (string)$v) . "'"; };
$now = date('c');
return [
    'UPDATE monitoring_task_masters SET kategori = ' . $q('ramadhan') . ', updated_at = ' . $q($now)
        . ' WHERE id = ' . $q('tsk_seed_06') . ' AND nama = ' . $q('Puasa Ramadan penuh') . ' AND kategori = ' . $q('ibadah_wajib'),
    'INSERT INTO monitoring_task_masters (id, nama, kategori, deskripsi, jenis_input, target_default, satuan, opsi_json, aktif, archived_at, created_by, created_at, updated_at) VALUES ('
        . implode(', ', [
            $q('tsk_seed_34'), $q('Salat Tarawih'), $q('ramadhan'),
            $q('Salat Tarawih berjamaah di masjid/musala pada malam Ramadan.'),
            $q('checkbox'), 'NULL', $q(''), $q('[]'),
            '0', $q($now), $q('system'), $q($now), $q($now),
        ]) . ')',
];
