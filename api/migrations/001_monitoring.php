<?php
/**
 * Migration 001 — Modul Monitoring Santri.
 * SQL portabel SQLite + MySQL: id VARCHAR (uid()), tanggal 'YYYY-MM-DD' (VARCHAR 10),
 * waktu ISO-8601 (VARCHAR 32), flag INTEGER 0/1. Index dibuat terpisah (tanpa IF NOT EXISTS)
 * karena migration hanya dijalankan sekali (dicatat di schema_migrations).
 *
 * Catatan desain:
 * - santri_key = kunci stabil santri: tahfidz_santri_id, atau 'nis:<NIS>', atau 'keu:<id>'.
 *   JANGAN pakai wali_children.id (bisa dibuat ulang oleh admin_wali).
 * - Konfigurasi tugas berversi di monitoring_task_schedules; log menyimpan snapshot,
 *   sehingga perubahan konfigurasi tidak mengubah tafsir laporan lama.
 * - Master tugas / program / tugas program tidak dihapus fisik (arsip / soft delete).
 */
return [
    'CREATE TABLE monitoring_programs (
        id VARCHAR(40) NOT NULL PRIMARY KEY,
        nama VARCHAR(150) NOT NULL,
        deskripsi TEXT,
        tanggal_mulai VARCHAR(10) NOT NULL,
        tanggal_selesai VARCHAR(10) NOT NULL,
        target_peserta VARCHAR(20) NOT NULL DEFAULT "semua",
        target_kelas TEXT,
        status VARCHAR(12) NOT NULL DEFAULT "draft",
        created_by VARCHAR(40) NOT NULL,
        created_at VARCHAR(32) NOT NULL,
        updated_at VARCHAR(32) NOT NULL,
        deleted_at VARCHAR(32) NULL
    )',
    'CREATE INDEX idx_mon_programs_status ON monitoring_programs(status, tanggal_mulai)',

    'CREATE TABLE monitoring_task_masters (
        id VARCHAR(40) NOT NULL PRIMARY KEY,
        nama VARCHAR(150) NOT NULL,
        kategori VARCHAR(30) NOT NULL,
        deskripsi TEXT,
        jenis_input VARCHAR(12) NOT NULL DEFAULT "checkbox",
        target_default DOUBLE NULL,
        satuan VARCHAR(30) NOT NULL DEFAULT "",
        opsi_json TEXT,
        aktif INTEGER NOT NULL DEFAULT 1,
        archived_at VARCHAR(32) NULL,
        created_by VARCHAR(40) NOT NULL,
        created_at VARCHAR(32) NOT NULL,
        updated_at VARCHAR(32) NOT NULL
    )',
    'CREATE INDEX idx_mon_masters_kat ON monitoring_task_masters(kategori, aktif)',

    'CREATE TABLE monitoring_program_tasks (
        id VARCHAR(40) NOT NULL PRIMARY KEY,
        program_id VARCHAR(40) NOT NULL,
        task_master_id VARCHAR(40) NOT NULL,
        urutan INTEGER NOT NULL DEFAULT 0,
        aktif INTEGER NOT NULL DEFAULT 1,
        created_at VARCHAR(32) NOT NULL,
        updated_at VARCHAR(32) NOT NULL,
        UNIQUE (program_id, task_master_id),
        FOREIGN KEY (program_id) REFERENCES monitoring_programs(id),
        FOREIGN KEY (task_master_id) REFERENCES monitoring_task_masters(id)
    )',
    'CREATE INDEX idx_mon_ptasks_program ON monitoring_program_tasks(program_id, aktif)',

    'CREATE TABLE monitoring_task_schedules (
        id VARCHAR(40) NOT NULL PRIMARY KEY,
        program_task_id VARCHAR(40) NOT NULL,
        berlaku_mulai VARCHAR(10) NOT NULL,
        berlaku_sampai VARCHAR(10) NULL,
        frekuensi VARCHAR(10) NOT NULL DEFAULT "harian",
        target DOUBLE NULL,
        satuan VARCHAR(30) NOT NULL DEFAULT "",
        wajib INTEGER NOT NULL DEFAULT 1,
        perlu_bukti INTEGER NOT NULL DEFAULT 0,
        perlu_verifikasi INTEGER NOT NULL DEFAULT 0,
        multi_entry INTEGER NOT NULL DEFAULT 0,
        batas_waktu VARCHAR(5) NULL,
        tanggal_mulai VARCHAR(10) NULL,
        tanggal_selesai VARCHAR(10) NULL,
        aktif INTEGER NOT NULL DEFAULT 1,
        created_by VARCHAR(40) NOT NULL,
        created_at VARCHAR(32) NOT NULL,
        FOREIGN KEY (program_task_id) REFERENCES monitoring_program_tasks(id)
    )',
    'CREATE INDEX idx_mon_sched_ptask ON monitoring_task_schedules(program_task_id, berlaku_mulai)',

    'CREATE TABLE monitoring_student_programs (
        id VARCHAR(40) NOT NULL PRIMARY KEY,
        program_id VARCHAR(40) NOT NULL,
        santri_key VARCHAR(80) NOT NULL,
        nis VARCHAR(40) NOT NULL DEFAULT "",
        nama_santri VARCHAR(150) NOT NULL,
        kelas VARCHAR(60) NOT NULL DEFAULT "",
        kelompok VARCHAR(80) NOT NULL DEFAULT "",
        status VARCHAR(12) NOT NULL DEFAULT "aktif",
        joined_at VARCHAR(32) NOT NULL,
        updated_at VARCHAR(32) NOT NULL,
        UNIQUE (program_id, santri_key),
        FOREIGN KEY (program_id) REFERENCES monitoring_programs(id)
    )',
    'CREATE INDEX idx_mon_sp_santri ON monitoring_student_programs(santri_key)',
    'CREATE INDEX idx_mon_sp_kelas ON monitoring_student_programs(program_id, kelas)',

    'CREATE TABLE monitoring_logs (
        id VARCHAR(40) NOT NULL PRIMARY KEY,
        program_id VARCHAR(40) NOT NULL,
        program_task_id VARCHAR(40) NOT NULL,
        schedule_id VARCHAR(40) NOT NULL,
        santri_key VARCHAR(80) NOT NULL,
        tanggal VARCHAR(10) NOT NULL,
        entry_no INTEGER NOT NULL DEFAULT 1,
        nilai_bool INTEGER NULL,
        nilai_angka DOUBLE NULL,
        nilai_teks TEXT,
        nilai_pilihan VARCHAR(150) NULL,
        task_nama VARCHAR(150) NOT NULL,
        kategori VARCHAR(30) NOT NULL,
        jenis_input VARCHAR(12) NOT NULL,
        target_snapshot DOUBLE NULL,
        satuan_snapshot VARCHAR(30) NOT NULL DEFAULT "",
        status VARCHAR(20) NOT NULL DEFAULT "dikirim",
        submitted_by VARCHAR(40) NOT NULL,
        submitted_at VARCHAR(32) NOT NULL,
        created_at VARCHAR(32) NOT NULL,
        updated_at VARCHAR(32) NOT NULL,
        UNIQUE (program_task_id, santri_key, tanggal, entry_no),
        FOREIGN KEY (program_id) REFERENCES monitoring_programs(id),
        FOREIGN KEY (program_task_id) REFERENCES monitoring_program_tasks(id),
        FOREIGN KEY (schedule_id) REFERENCES monitoring_task_schedules(id)
    )',
    'CREATE INDEX idx_mon_logs_santri ON monitoring_logs(santri_key, tanggal)',
    'CREATE INDEX idx_mon_logs_program ON monitoring_logs(program_id, tanggal)',
    'CREATE INDEX idx_mon_logs_status ON monitoring_logs(status)',

    'CREATE TABLE monitoring_verifications (
        id VARCHAR(40) NOT NULL PRIMARY KEY,
        log_id VARCHAR(40) NOT NULL,
        verifier_id VARCHAR(40) NOT NULL,
        verifier_role VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL,
        catatan TEXT,
        created_at VARCHAR(32) NOT NULL,
        FOREIGN KEY (log_id) REFERENCES monitoring_logs(id)
    )',
    'CREATE INDEX idx_mon_verif_log ON monitoring_verifications(log_id)',

    'CREATE TABLE monitoring_evidences (
        id VARCHAR(40) NOT NULL PRIMARY KEY,
        log_id VARCHAR(40) NOT NULL,
        jenis VARCHAR(10) NOT NULL,
        file_name VARCHAR(120) NOT NULL,
        original_name VARCHAR(200) NOT NULL DEFAULT "",
        mime VARCHAR(80) NOT NULL,
        size_bytes INTEGER NOT NULL,
        sha256 VARCHAR(64) NOT NULL DEFAULT "",
        uploaded_by VARCHAR(40) NOT NULL,
        created_at VARCHAR(32) NOT NULL,
        FOREIGN KEY (log_id) REFERENCES monitoring_logs(id)
    )',
    'CREATE INDEX idx_mon_evid_log ON monitoring_evidences(log_id)',

    'CREATE TABLE monitoring_audit_logs (
        id VARCHAR(40) NOT NULL PRIMARY KEY,
        user_id VARCHAR(40) NOT NULL,
        role VARCHAR(20) NOT NULL,
        aksi VARCHAR(40) NOT NULL,
        entitas VARCHAR(40) NOT NULL,
        entitas_id VARCHAR(40) NOT NULL DEFAULT "",
        detail_json TEXT,
        ip VARCHAR(45) NOT NULL DEFAULT "",
        created_at VARCHAR(32) NOT NULL
    )',
    'CREATE INDEX idx_mon_audit_time ON monitoring_audit_logs(created_at)',
    'CREATE INDEX idx_mon_audit_entity ON monitoring_audit_logs(entitas, entitas_id)',
];
