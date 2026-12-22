# Portal Wali Santri Terpadu (`portalwali`)

Satu aplikasi web/PWA untuk wali santri agar dapat memantau **Tahfidz** (`tahfidz2.ponpesashiddiq.or.id`) dan **Keuangan** (`bendahara.ponpesashiddiq.or.id`) dalam satu login, dengan isolasi data ketat per anak.

## Stack
- **Backend:** PHP 8+ & SQLite (PDO) + Server-to-Server REST API (`cURL`)
- **Frontend:** Vanilla HTML/CSS/JS + PWA (`manifest.json` & `sw.js`) — tanpa build step, siap deploy di VPS maupun shared hosting.

## Keamanan & Isolasi Data
1. Wali login sekali di Portal Wali (`POST api/index.php?action=login`, mendukung username atau No. WA).
2. Setiap permintaan data (`overview`, `tahfidz`, `keuangan`, `keuangan_kepulangan`) **wajib memverifikasi di backend** (`assertWaliOwnsChild`) bahwa `child_id` benar-benar milik `wali_id` yang sedang login. Akses lintas anak ditolak `403 Forbidden`.
3. Komunikasi dari Portal Wali ke server Tahfidzku dan server Keuangan dilakukan **server-to-server** menggunakan header rahasia `X-Portal-Key`, sehingga browser wali tidak pernah memegang kunci atau token internal kedua sistem.

## Cara Setup
1. Salin `api/.env.example` menjadi `api/.env` di `portalwali`.
2. Buat kunci rahasia acak (minimal 32 karakter), misalnya:
   ```bash
   php -r "echo bin2hex(random_bytes(32)) . PHP_EOL;"
   ```
3. Pasang nilai `PORTAL_WALI_KEY` yang **sama** di:
   - `/root/portalwali/api/.env` (`PORTAL_WALI_KEY=...`)
   - `/root/tahfidz/api/.env` (`PORTAL_WALI_KEY=...`, atau file `/root/tahfidz/api/.portal_key`)
   - Di server Keuangan, salah satu: **Pengaturan → 🔗 Kunci Portal Wali** (isi kunci yang sama), file `/root/Keuangan/data/.portal_key` (isi teks kuncinya saja), file `/root/Keuangan/.env` berisi `PORTAL_WALI_KEY=...`, atau env server `PORTAL_WALI_KEY`. Perhatian: `getenv()` tidak membaca file `.env` — aplikasi Keuangan membaca baris `PORTAL_WALI_KEY` dari `.env` di foldernya sendiri, jadi menaruhnya di `.env` folder Keuangan aman; menaruhnya hanya di `.env` folder lain tidak terbaca.
4. Login sebagai admin di Portal Wali (`ADMIN_USERNAME` / `ADMIN_PASSWORD` dari `api/.env`), lalu buka tab **Sinkronisasi Santri** untuk mencocokkan santri dari Tahfidzku & Keuangan berdasarkan **NIS** dan membuat akun wali otomatis.

## Toggle Fitur Frontend Wali (Admin)
Di tab **Pengaturan → Fitur yang Tampil di Frontend Wali**, admin bisa mengaktifkan/nonaktifkan per fitur: modul Tahfidz & Keuangan, seksi Beranda (saldo, tagihan bulan berjalan, ringkasan Tahfidz), 11 submenu Tahfidz, dan 6 menu Keuangan (termasuk per akun Mutasi dan Kartu Kepulangan). Katalog resminya `waliFeatureCatalog()` di `api/db.php` (cerminnya `WALI_FEATURES` di `assets/js/app.js`), tersimpan sebagai `feat_<kunci>` = `1`/`0` di `app_settings` (default semua aktif).

- Fitur mati **disembunyikan di UI dan ditolak di API** untuk akun wali (`403 feature_disabled`, bukan logout); submenu Tahfidz yang mati ikut dicabut datanya dari payload, dan penulisan rencana/angsuran kepulangan ikut ditolak.
- Fitur anak mengikuti modul induknya (mis. semua menu Keuangan mati bila modul Keuangan mati). Tab **Beranda** dan **Akun** sengaja tidak bisa dimatikan agar wali tidak terkunci dari aplikasi.
- Perubahan langsung berlaku: wali melihatnya setelah memuat ulang aplikasi (tombol refresh di topbar menyegarkan daftar fitur dari `me`), dan pratinjau admin mengikuti aturan yang sama. Akun admin selalu lolos di API agar pratinjau tetap bisa memuat data.

## Grafik Perkembangan Monitoring
Di dalam detail program (admin) dan tab Monitoring (wali) ada menu **Grafik Perkembangan** (`mon_grafik`, rentang maksimal 92 hari) dengan empat tampilan: **Harian** (garis persen hari itu + kumulatif), **Per Kelas**, **Per Santri**, dan **Per Tugas** — masing-masing selalu disertai tabel datanya. Metriknya sama dengan rekap/sertifikat: hanya tugas wajib berfrekuensi harian yang ada lognya, dihitung dari jadwal yang berlaku pada tiap tanggal; hari tanpa tugas wajib berlaku dilewati. Admin melihat agregat semua peserta; wali hanya grafik anaknya sendiri (harian & per tugas), dan tampilannya bisa dimatikan lewat toggle `monitoring_grafik` (induknya `monitoring`) di Pengaturan.
