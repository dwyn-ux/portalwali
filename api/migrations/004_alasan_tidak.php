<?php
/**
 * Migration 004 — Alasan untuk jawaban "Tidak" pada tugas Ya/Tidak (checkbox).
 * Kolom alasan di monitoring_logs: teks bebas opsional yang diisi wali bila
 * menjawab Tidak (mis. "sakit", "tidak ada guru"). Jawaban Ya selalu NULL.
 * SQL portabel SQLite + MySQL (ALTER TABLE ADD COLUMN), dijalankan sekali
 * dan dicatat di schema_migrations. Backup DB produksi dulu sebelum deploy.
 */
return [
    'ALTER TABLE monitoring_logs ADD COLUMN alasan TEXT',
];
