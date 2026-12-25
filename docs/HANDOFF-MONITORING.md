# HANDOFF — Modul Monitoring Santri (portalwali)

Update file ini setiap selesai satu langkah atau saat konteks hampir habis.

## Keputusan pemilik (18 Des 2026)
1. Mutabaah diisi lewat AKUN WALI (atas nama anak). Tidak ada login santri.
2. Migrasi yang perlu boleh dikerjakan, WAJIB backup dulu.
3. Perbaiki temuan audit yang perlu diperbaiki.
4. Implementasi sesuai master prompt (Monitoring Santri).
5. Catat progres di file ini untuk AI berikutnya.

## Fakta hasil audit
- Backend PHP 8+ tanpa framework: api/index.php (switch ?action=), api/db.php, api/config.php, api/upstream.php.
- DB portal: SQLite (PDO, WAL, FK on). Tidak ada kode MySQL di repo maupun zip. Pemilik bilang produksi MySQL (kemungkinan app Tahfidz/Bendahara). BELUM terkonfirmasi untuk portal -> tulis SQL portabel SQLite+MySQL.
- Role hanya admin dan wali. Auth: token HMAC buatan sendiri, header Bearer, dicek ulang ke tabel users.
- wali_children bisa dihapus-ulang oleh admin_wali (POST children) -> JANGAN pakai wali_children.id sebagai kunci riwayat. Pakai tahfidz_santri_id/NIS + snapshot nama dan kelas.
- Frontend: assets/js/app.js (vanilla, render innerHTML, state.tab). Admin: renderAdmin() subtabs. Wali: renderBottomNav().
- Kelompok tahfidz tidak ada di portal; upstream tidak punya endpoint massal. Jangan ubah app Tahfidz/Bendahara tanpa izin.
- .htaccess hanya Apache; server produksi belum dikonfirmasi.
- pembaruan-portal-16-12-2026.zip = build lama, ada di repo dan bisa diunduh publik.

## Sudah dikerjakan
- Backup: data/backup-20261218/ (sqlite, -wal, -shm).
- .gitignore: tambah data/backup-*/.
- api/migrations/001_monitoring.php (9 tabel monitoring_*, SQL portabel) + runMigrations() di api/db.php (tabel schema_migrations, dipanggil dari initSchema). TERUJI pada salinan DB: tabel lama utuh, aman dijalankan 2x.
- Katalog fitur: kunci 'monitoring' ditambahkan di waliFeatureCatalog() (db.php). Mirror WALI_FEATURES di assets/js/app.js BELUM ditambahkan.
- api/monitoring.php: endpoint mon_programs, mon_masters, mon_program_tasks, mon_enroll (admin); mon_my, mon_submit (wali). Sudah di-routing lewat cabang default di index.php. Lolos php -l.
- tests/monitoring_test.php: 8 uji skema lolos (UNIQUE, FK, santri_key).
- tests/monitoring_http_test.php: 34 uji HTTP end-to-end LOLOS pada salinan sementara (php -S, DB dari backup). Mencakup: 401/403, validasi, akses lintas wali, anti-duplikat, jendela backfill 7 hari, multi-entry, konfigurasi berversi (snapshot target di log lama tetap), arsip master, XSS, audit log. Cara pakai: salin api/*.php + api/migrations + data/portalwali.sqlite (dari backup) ke folder temp, lalu php tests/monitoring_http_test.php <folder>.
- BACKEND TAHAP DASAR SELESAI DAN TERUJI.
- Frontend (18 Des 2026): assets/js/monitoring.js (wali: mutabaah harian; admin: program, master tugas, penugasan berversi, enroll) sudah disambung ke assets/js/app.js: entri 'monitoring' di WALI_FEATURES, tab 'Monitoring' di renderBottomNav (dengan gerbang featureOn), cabang render + loadMonMy di switchWaliTab, subtab 'Monitoring' di renderAdmin + loadAdminMon di switchAdminTab. Lolos node --check. Cache dinaikkan ke v=41 (index.html, sw.js). BELUM diuji manual di browser (login wali dan admin) dan belum ada uji otomatis frontend.
- Uji lokal dummy: php tests/local_dummy_setup.php membuat salinan di folder temp (tanpa api/.env asli dan tanpa DB asli; server Tahfidz/Keuangan diarahkan ke port mati), lalu php -S 127.0.0.1:8123 -t <folder-temp>. Akun dummy: dadmin/admin123 (admin), dwali1/wali123 (anak: Ahmad, Aisyah), dwali2/wali123. Jangan pakai port 8090: di mesin pemilik sudah dipakai aplikasi lain. API sudah dicek lewat PowerShell: login, mon_my, penugasan, enroll. Tampilan di browser BELUM dicek.
- Berikutnya: cek tampilan di browser pada server dummy (BUKAN DB asli, migration berjalan otomatis), lalu langkah 3 dst.

## PERINGATAN DEPLOY
- Migration berjalan OTOMATIS saat db() pertama dipanggil di database asli. Backup DB produksi dulu sebelum upload api/. DB lokal data/portalwali.sqlite BELUM termigrasi (hanya salinan di temp yang diuji).
- Jika produksi MySQL: migration belum diuji di MySQL (kolom DOUBLE/VARCHAR portabel, tetapi db.php masih hardcode sqlite: DSN dan PRAGMA). Perlu lapisan koneksi jika portal memang MySQL.

## Langkah berikutnya (urut)
1. Uji handler via HTTP: php -S pada salinan app dengan DB sementara (program, master, penugasan berversi, enroll, mon_my, mon_submit, akses lintas wali harus 403).
2. Frontend: assets/js/monitoring.js; tab Monitoring di renderBottomNav (wali) dan renderAdmin (admin); tambah 'monitoring' ke WALI_FEATURES.
3. Endpoint dashboard admin, rekap/laporan, ekspor Excel/PDF. [SEBAGIAN SELESAI 18 Des 2026: mon_dashboard (admin, GET program_id + tanggal opsional; ringkasan peserta, penyelesaian per tugas, progres wajib per santri, jumlah menunggu verifikasi) sudah di api/monitoring.php dan TERUJI (46 uji HTTP lolos di salinan temp). Frontend dashboard harian SUDAH ditambahkan di monitoring.js (panel di detail program admin: kartu ringkasan, tabel per tugas dan per santri, pilih tanggal; lolos node --check; cache naik ke v=42 di index.html dan sw.js termasuk CACHE_NAME) tetapi BELUM dicek di browser. BELUM: rekap periode/laporan, ekspor Excel/PDF.]
4. Upload bukti foto/video (SELESAI: mon_submit untuk photo/video kini tanpa nilai; aksi mon_evidence untuk upload file; UI file input di kartu tugas).
5. Seed master tugas contoh (salat, murajaah, dst) setelah disetujui pemilik.
6. Verifikasi laporan (SELESAI: admin sebagai verifier dulu - aksi mon_verify + mon_logs; lihat Update verifikasi & sertifikat di bawah).
7. Perbaikan keamanan tertunda (lihat bagian di atas).

## Rencana (urutan)
1. Migration bernomor + tabel schema_migrations (api/migrations/).
2. Tabel monitoring_* (9 tabel master prompt), SQL portabel, snapshot konfigurasi di logs.
3. api/monitoring.php + routing mon_* di index.php (requireAuth, assertWaliOwnsChild, audit log, rate limit).
4. Admin: program, master tugas, penugasan, dashboard.
5. Wali: dashboard program, mutabaah harian, riwayat.
6. Laporan + ekspor Excel/PDF.
7. Testing (php -l, uji akses, uji histori).

## Perbaikan keamanan tertunda
- SELESAI (18 Des 2026): snapgent-extension/ masuk .gitignore; .htaccess memblokir snapgent-extension/, docs/, tests/ dan semua *.zip (hanya Apache; Nginx belum). Zip lama masih ter-track Git dan ada di riwayat; penghapusan menunggu izin pemilik.
- Pertimbangkan hapus zip dari web root.
- Peringatan password wali bawaan 12345678.
- Blokir file sensitif juga untuk Nginx (dokumentasikan).

## Update 18 Des 2026 - lanjutan Rekap Periode (sesi AI berikutnya)
- SELESAI: Frontend Rekap Periode di panel detail program admin (assets/js/monitoring.js: monRekapHtml, loadMonRekap, monRekapGoto). Memakai endpoint mon_rekap yang sudah ada (rentang maks 92 hari, hanya tugas wajib harian; kosong = periode program). Tombol "Excel (CSV)" mengunduh CSV dari data rekap yang termuat (Blob + BOM UTF-8, delimiter titik koma untuk Excel locale Indonesia, quoting benar). Tombol "Cetak / PDF" mencetak tabel rekap lewat #kkPrintRoot + kelas .mon-print (assets/css/style.css), pola yang sama dengan Cetak Kartu Kepulangan. Cache naik ke v=43 (index.html + sw.js termasuk CACHE_NAME).
- TERUJI: tests/monitoring_http_test.php ditambah 12 uji mon_rekap (401/403/400 tanggal & rentang/404/405 + hitungan 3/3 100% dan 0/3). Total 58/58 lolos di salinan temp fresh (php tests/local_dummy_setup.php <temp> lalu php tests/monitoring_http_test.php <temp>). Baseline sebelum perubahan sesi ini: 46/46. php -l dan node --check lolos.
- Browser: salinan dummy disajikan php -S 127.0.0.1:8471 (PERHATIAN: port 8123 di mesin ini sudah dipakai server lain yang menyajikan salinan lama - jangan pakai 8123). Chrome headless berhasil memuat index + semua aset v43 + action=public (semua 200 di log server), tetapi file screenshot tidak terhasil di lingkungan ini, jadi cek visual login (dadmin/admin123, dwali1/wali123) MASIH harus dilakukan manual di browser.
- Catatan seed: api/migrations/002_seed_katalog_tugas.php (dari sesi Claude) sudah ada dan ikut berjalan otomatis bersama 001; semua master bawaan NONAKTIF, admin tinggal menyalakan lewat toggle. Belum diaktifkan atas nama pemilik.
- UI wali: tombol tugas yang sudah ada log berubah dari "Simpan" menjadi "Tersimpan" (ikon check, outline, disabled); mengedit input mengaktifkannya kembali menjadi "Simpan" (window.monDirty). Catatan teks yang tersimpan kini tampil di textarea (sebelumnya kosong). Checkbox tidak berubah (tersimpan otomatis saat diubah). Cache v44.
- Langkah berikutnya setelah rekap: (4) upload bukti foto/video untuk mon_submit (masih 501), (6) verifikasi laporan - role verifier belum diputus (tabel monitoring_verifications sudah ada; opsi teraman: admin sebagai verifier dulu), lalu uji visual browser.

## Update 18 Des 2026 - perbaikan encoding (sesi AI berikutnya)
- SELESAI: Mojibake diperbaiki di file yang double-encoded: assets/js/monitoring.js, api/monitoring.php, api/migrations/001_monitoring.php, api/migrations/002_seed_katalog_tugas.php, docs/HANDOFF-MONITORING.md (kalimat pengganti seperti titik dua, em dash, cek, tiga titik bisa dibaca). Verifikasi: hanya char non-ASCII tersisa = —, ·, ✓, …. node --check / php -l lolos; uji HTTP 58/58 lolos ulang setelah perbaikan.
- Cache tetap v44 (index.html + sw.js). Tidak ada perubahan fungsional.
- Upload bukti foto/video (LANGKAH (4) SELESAI): mon_submit untuk tugas jenis `photo`/`video` kini sukses tanpa nilai (log dibuat, bukan 501). Aksi baru `mon_evidence` (POST, multipart: form `log_id` + file `bukti`) menyimpan file ke `data/monitoring_evidence/<id>.<ext>` dan row di `monitoring_evidences` (jenis, file_name, original_name, mime, size_bytes, sha256, uploaded_by). Aksi ini hanya untuk admin atau wali pemilik santri dari log. Frontend: kartu tugas wali untuk foto/video menampilkan file input (accept sesuai jenis) bila log sudah ada, atau tombol "Kirim" dulu; monSubmitFoto & monUploadEvidence di assets/js/monitoring.js; apiFetch (app.js) kini support FormData (tanpa Content-Type application/json). Test: submit foto tanpa nilai -> 200; upload PNG -> 200 + file tersimpan; wali lain -> 403; log tidak ada -> 404. Total 64/64 lolos.
- Verifikasi laporan (LANGKAH (6) SELESAI, admin sebagai verifier): aksi `mon_verify` (POST admin: log_id + status terverifikasi/perlu_perbaikan + catatan) hanya untuk log berstatus `menunggu_verifikasi`, menulis row `monitoring_verifications` (verifier_role=admin) dan mengupdate status log; aksi `mon_logs` (GET admin: daftar log per program + verifikasi_status terakhir). UI admin untuk verifikasi massal per log BELUM dibuat (endpoint + test sudah; UI menyusul bila perlu). Test khusus: tests/monitoring_verify_test.php 13/13 lolos (salinan temp fresh). Perhatian ejaan status yang benar: `menunggu_verifikasi` (bukan menungga).
- Sertifikat >=75%: aksi `mon_certificate` (GET) menghitung capaian tugas wajib harian pada periode (logika sama dengan mon_rekap; maks 92 hari, default = periode program s/d hari ini) dan MENENTUKAN eligible bila persen >= 75 (konstanta MON_CERT_MIN_PERSEN). Admin memakai santri_key (atau child_id); wali hanya child_id miliknya (assertWaliOwnsChild + guardWaliFeature). Respons berisi persen, wajib_selesai/diharapkan, periode, program, santri (nama/kelas/nis), nama_pesantren, nomor deterministik CERT/<hash8>/<tahun>, tanggal_terbit. Frontend: kolom Sertifikat di rekap admin hanya tampil sebagai tombol bila persen>=75 (monCertShow); kartu program wali punya tombol Sertifikat yang menolak dengan toast bila belum 75% (monCertWali). Dialog sertifikat (monCertHtml + kelas .mon-cert di style.css) bisa diunduh JPG (html2canvas) atau dicetak/PDF landscape via #kkPrintRoot. Cache v45. Test sertifikat di suite utama (401/403 lintas wali/eligible 100%/tidak eligible 0%/wali pemilik/400/404/405/nomor): suite utama 73/73 lolos. Dummy browser (port 8471): Ahmad Dummy 26/33 = 79% eligible, siap dicek visual.
- Cross-check visual (18 Des 2026, screenshot Chrome headless via CDP di C:\pwqa\shots, 13 layar: login HP/desktop, wali beranda/monitoring/akun/tahfidz, admin sync/monitoring/detail/rekap/dialog sertifikat HP+desktop): login, beranda wali, monitoring wali (progress + tombol Sertifikat), akun, dialog sertifikat, dan semua tampilan desktop DINILAI BAIK. Ditemukan & DIPERBAIKI dua masalah HP di admin: (1) tabel Monitoring (program, master, tugas program, dashboard, rekap) menumpuk rata kanan tanpa label - penyebabnya sel belum memakai data-label yang menjadi kontrak desain .table-responsive; kini semua sel ber-data-label (label kiri kecil, nilai kanan) dan terbaca baik; (2) bar subtab admin kepotong di HP - kini flex-wrap 2 baris pada <=640px sehingga Sinkronisasi/Akun Wali/Monitoring/Pengaturan semua terlihat. Bonus kecil: .mon-cert-row kini wrap (Nomor/Tanggal tidak berdesakan). Cache v46. Suite utama tetap 73/73. Catatan bukan bug: pesan PORTAL_WALI_KEY belum dikonfigurasi dan kartu error Tahfidz/Keuangan/Surat Kesanggupan di dummy adalah akibat upstream dummy diarahkan ke port mati (kunci dummy < 32 karakter) - di produksi pesan errornya tampil sebagaimana mestinya. Daftar tugas wali yang panjang (33 di demo) masih satu halaman scroll; bila nanti program riil padat, pertimbangkan pengelompokan per kategori (belum dikerjakan).
- Latar biru dilembutkan (pilihan pemilik, 18 Des 2026): --bg kini gradien linear 180deg #1e40af -> #1d4ed8 (48%) -> #2563eb pada html/body (background-attachment: fixed) dan .login-wrap; theme-color status bar disamakan ke #1e40af (meta index.html dan theme_color manifest di api/index.php yang sebelumnya masih hijau lama #0f6b5e). Screenshot verifikasi ulang (profil Chrome bersih): login HP/desktop dan beranda/monitoring wali - gradien terlihat halus, teks putih tetap kontras (ujung terang #2563eb rasio ~5,1:1). Cache v47. Aksen lain sengaja tidak diubah (border-top kartu #1d4ed8, --primary scopes, ikon landmark).

## Update 21 Des 2026 - alasan untuk jawaban Tidak (tugas Ya/Tidak)
- SELESAI: tugas jenis `checkbox` (Ya/Tidak) kini punya field alasan opsional yang muncul khusus saat wali menjawab **Tidak**. Kolom baru `alasan TEXT` di `monitoring_logs` lewat migration `004_alasan_tidak.php` (`ALTER TABLE ... ADD COLUMN`, portabel SQLite+MySQL, dijalankan sekali via `schema_migrations`). Backend (`monParseValue`/`monSubmitApi` di `api/monitoring.php`): alasan hanya disimpan bila jawaban Tidak (maks 1000 char, tag HTML dibuang via `monText`); jawaban Ya selalu membuat alasan NULL meski ada alasan terkirim. `mon_my` kini mengembalikan `alasan` per log; `mon_logs` memakai `SELECT l.*` sehingga alasan ikut terbawa untuk admin. Audit log mencatat `nilai_bool` + `alasan`.
- Frontend (`assets/js/monitoring.js`): tombol **Tidak** tidak lagi langsung menyimpan — klik membuka textarea "Alasan tidak mengerjakan (boleh kosong)" + tombol Simpan di bawahnya, fokus otomatis ke textarea. Tombol **Ya** tetap langsung tersimpan (alasan ikut terhapus). Bila jawaban tersimpan adalah Tidak, field alasan tampil terisi nilai lama dan bisa diedit ulang. Baris log tampil sebagai `Tidak — <alasan>`. Tombol "Simpan Tugas Hari Ini" (`monSaveAllDay`) ikut menyimpan Tidak+alasan yang belum tersimpan/diubah. Cache naik: `monitoring.js?v=59`, `CACHE_NAME` v61 (index.html + sw.js).
- TERUJI: `tests/monitoring_http_test.php` ditambah 6 uji alasan (Tidak+alasan tersimpan & tampil di mon_my; Ya membuang alasan; XSS pada alasan; Tidak tanpa alasan tetap diterima) — suite utama 104/104 lolos di salinan temp fresh; `tests/monitoring_verify_test.php` tetap lolos; jalur upgrade DB lama (001-003 sudah terpasang, 004 belum) terverifikasi dapat kolom `alasan` tanpa error. `tests/monitoring_test.php` tidak dijalankan (butuh `data/backup-20261218/` yang tidak ada di mesin ini). `php -l` + `node --check` lolos.
- PERINGATAN DEPLOY: migration 004 berjalan otomatis saat `db()` pertama dipanggil — backup DB produksi dulu sebelum upload `api/` (sesuai peringatan di atas).

## Update 25 Des 2026 - ambang sertifikat dari total seluruh program
- DIPERBAIKI: ambang sertifikat (default 75%) kini dinilai dari TOTAL seluruh tugas wajib harian selama program penuh (`tanggal_mulai` s/d `tanggal_selesai`), bukan hanya tugas sampai hari ini. Sebelumnya penyebut dipotong di `min(hari ini, tanggal_selesai)`, sehingga program 14 hari yang sempurna 6 hari pertama sudah 100% dan bisa unduh sertifikat. Kini yang sempurna 6/14 hari baru 43% dari total dan belum lolos; lolos hanya setelah mengumpulkan >= ambang dari total semua tugas.
- Backend (`api/monitoring.php`): `mon_certificate` selalu memakai rentang penuh program dan mengabaikan parameter `dari`/`sampai` dari klien (batas 730 hari); `mon_my` memakai penyebut yang sama; `mon_rekap` tetap melaporkan persen dalam rentang rekap terpilih, tetapi kini juga mengembalikan `cert_wajib_selesai`/`cert_wajib_diharapkan`/`cert_persen`/`cert_eligible` per santri + `cert_dari`/`cert_sampai` untuk gerbang kolom Sertifikat. Frontend (`assets/js/monitoring.js`, `app.js`): teks wali/dialog/rekap/setting menegaskan hitungan dari total program; `monCertShow` tidak lagi mengirim tanggal terpotong. Cache (setelah rebase ke remote: app v55/monitoring v62/shell v65): `app.js?v=56`, `monitoring.js?v=63`, `CACHE_NAME` v66.
- TERUJI: `tests/monitoring_http_test.php` diperbarui (program berjalan sempurna hari pertama = 3/93=3% belum eligible, parameter tanggal terpotong diabaikan server, `cert_*` rekap, program satu hari tuntas 1/1=100% eligible).

## Pertanyaan terbuka
- DB produksi portal: SQLite atau MySQL?
- Server web: Apache atau Nginx?
