<?php
/**
 * Migration 002 — Katalog tugas bawaan Monitoring Santri.
 * Semua tugas dibuat NONAKTIF (aktif=0); admin tinggal menyalakannya lewat toggle.
 * Id tetap (tsk_seed_NN) supaya stabil. Hanya INSERT, tidak mengubah data yang ada.
 * Format: [nama, kategori, jenis_input, satuan, target_default, opsi[], deskripsi]
 */
$katalog = [
    // Ibadah wajib
    ['Salat Subuh berjamaah', 'ibadah_wajib', 'checkbox', '', null, [], 'Salat Subuh berjamaah di masjid/musala.'],
    ['Salat Zuhur berjamaah', 'ibadah_wajib', 'checkbox', '', null, [], 'Salat Zuhur berjamaah.'],
    ['Salat Asar berjamaah', 'ibadah_wajib', 'checkbox', '', null, [], 'Salat Asar berjamaah.'],
    ['Salat Magrib berjamaah', 'ibadah_wajib', 'checkbox', '', null, [], 'Salat Magrib berjamaah.'],
    ['Salat Isya berjamaah', 'ibadah_wajib', 'checkbox', '', null, [], 'Salat Isya berjamaah.'],
    ['Puasa Ramadan penuh', 'ibadah_wajib', 'checkbox', '', null, [], 'Berpuasa penuh pada hari ini (untuk bulan Ramadan).'],
    // Ibadah sunnah
    ['Salat Duha', 'ibadah_sunnah', 'checkbox', '', null, [], 'Salat Duha minimal dua rakaat.'],
    ['Salat Tahajud', 'ibadah_sunnah', 'checkbox', '', null, [], 'Salat malam (Tahajud).'],
    ['Salat rawatib', 'ibadah_sunnah', 'number', 'rakaat', 12, [], 'Jumlah rakaat salat sunnah rawatib hari ini.'],
    ['Puasa sunnah (Senin/Kamis)', 'ibadah_sunnah', 'checkbox', '', null, [], 'Puasa sunnah Senin atau Kamis.'],
    ['Zikir pagi dan petang', 'ibadah_sunnah', 'checkbox', '', null, [], 'Membaca zikir pagi dan petang.'],
    ['Sedekah', 'ibadah_sunnah', 'checkbox', '', null, [], 'Bersedekah hari ini, sekecil apa pun.'],
    // Tahfidz
    ['Tilawah Al-Qur\'an', 'tahfidz', 'number', 'halaman', 5, [], 'Jumlah halaman yang dibaca hari ini.'],
    ['Ziyadah (hafalan baru)', 'tahfidz', 'number', 'baris', 5, [], 'Jumlah baris hafalan baru.'],
    ['Murajaah', 'tahfidz', 'number', 'halaman', 5, [], 'Jumlah halaman yang diulang hari ini.'],
    ['Setoran hafalan ke wali/keluarga', 'tahfidz', 'checkbox', '', null, [], 'Menyetorkan hafalan kepada orang tua atau keluarga.'],
    ['Hafalan doa harian', 'tahfidz', 'text', '', null, [], 'Tuliskan doa yang dihafal atau diulang hari ini.'],
    // Akhlak
    ['Membantu orang tua', 'akhlak', 'text', '', null, [], 'Ceritakan singkat bantuan yang dilakukan di rumah.'],
    ['Berbicara sopan dan jujur', 'akhlak', 'checkbox', '', null, [], 'Menjaga tutur kata dan kejujuran hari ini.'],
    ['Menjaga hubungan dengan saudara', 'akhlak', 'checkbox', '', null, [], 'Rukun dan saling membantu dengan saudara.'],
    ['Kondisi hati hari ini', 'akhlak', 'select', '', null, ['Sangat baik', 'Baik', 'Biasa', 'Kurang baik'], 'Penilaian diri tentang suasana hati.'],
    // Kemandirian
    ['Merapikan tempat tidur', 'kemandirian', 'checkbox', '', null, [], 'Merapikan tempat tidur sendiri.'],
    ['Mencuci pakaian sendiri', 'kemandirian', 'checkbox', '', null, [], 'Mencuci atau merapikan pakaian sendiri.'],
    ['Membersihkan kamar', 'kemandirian', 'checkbox', '', null, [], 'Menyapu atau merapikan kamar.'],
    ['Bangun sebelum Subuh', 'kemandirian', 'checkbox', '', null, [], 'Bangun tepat waktu tanpa dibangunkan.'],
    ['Olahraga', 'kemandirian', 'number', 'menit', 30, [], 'Durasi olahraga hari ini.'],
    ['Waktu layar gawai', 'kemandirian', 'number', 'menit', 60, [], 'Durasi penggunaan gawai untuk hiburan.'],
    // Literasi
    ['Membaca buku', 'literasi', 'number', 'halaman', 10, [], 'Jumlah halaman buku yang dibaca.'],
    ['Mengulang pelajaran sekolah', 'literasi', 'number', 'menit', 30, [], 'Durasi belajar atau mengulang pelajaran.'],
    ['Mengerjakan tugas liburan', 'literasi', 'checkbox', '', null, [], 'Mengerjakan tugas dari sekolah atau pondok.'],
    ['Menulis jurnal harian', 'literasi', 'text', '', null, [], 'Tulis satu atau dua kalimat tentang kegiatan hari ini.'],
    // Kegiatan khusus
    ['Salat Jumat berjamaah', 'kegiatan_khusus', 'checkbox', '', null, [], 'Menghadiri salat Jumat (khusus hari Jumat).'],
    ['Kegiatan masyarakat/kerja bakti', 'kegiatan_khusus', 'text', '', null, [], 'Ceritakan kegiatan sosial yang diikuti.'],
];

$q = function ($v): string { return $v === null ? 'NULL' : "'" . str_replace("'", "''", (string)$v) . "'"; };
$now = date('c');
$sql = [];
foreach ($katalog as $i => [$nama, $kat, $jenis, $satuan, $target, $opsi, $desk]) {
    $id = sprintf('tsk_seed_%02d', $i + 1);
    $sql[] = 'INSERT INTO monitoring_task_masters (id, nama, kategori, deskripsi, jenis_input, target_default, satuan, opsi_json, aktif, archived_at, created_by, created_at, updated_at) VALUES ('
        . implode(', ', [
            $q($id), $q($nama), $q($kat), $q($desk), $q($jenis),
            $target === null ? 'NULL' : (string)(float)$target,
            $q($satuan), $q(json_encode($opsi, JSON_UNESCAPED_UNICODE)),
            '0', $q($now), $q('system'), $q($now), $q($now),
        ]) . ')';
}
return $sql;
