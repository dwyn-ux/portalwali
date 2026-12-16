<?php
/**
 * Portal Wali Gabungan — Server-to-Server HTTP client untuk Tahfidzku & Keuangan.
 */

function upstreamRequest(string $method, string $url, ?array $jsonBody = null): array {
    if (PORTAL_WALI_KEY === '' || strlen(PORTAL_WALI_KEY) < 16) {
        return ['ok' => false, 'status' => 500, 'data' => null, 'error' => 'PORTAL_WALI_KEY belum dikonfigurasi di api/.env'];
    }

    $headers = [
        'Accept: application/json',
        'X-Portal-Key: ' . PORTAL_WALI_KEY,
    ];
    $payload = null;
    if ($jsonBody !== null) {
        $payload = json_encode($jsonBody, JSON_UNESCAPED_UNICODE);
        $headers[] = 'Content-Type: application/json';
    }

    /* Label server tujuan untuk pesan kesalahan yang ramah wali. */
    $host = (string)(parse_url($url, PHP_URL_HOST) ?: $url);
    $label = stripos($host, 'bendahara') !== false || stripos($url, 'p=wali') !== false
        ? 'server Keuangan'
        : 'server tujuan';

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            /* Timeout koneksi 10 dtk: DNS resolving di server produksi
               terbukti bisa melebihi 4 dtk ("Resolving timed out after
               4001 milliseconds") sehingga menu sesekali gagal 502. */
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
        ];
        if ($payload !== null) $opts[CURLOPT_POSTFIELDS] = $payload;
        if (defined('CURLSSLOPT_NATIVE_CA')) $opts[CURLOPT_SSL_OPTIONS] = CURLSSLOPT_NATIVE_CA;
        curl_setopt_array($ch, $opts);
        $raw = curl_exec($ch);
        $curlErr = curl_error($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        if (PHP_VERSION_ID < 80000) {
            curl_close($ch);
        }

        if ($raw === false) {
            error_log('[portalwali] upstream tidak terjangkau dari ' . $host . ': ' . $curlErr);
            return ['ok' => false, 'status' => 502, 'data' => null, 'error' => 'Koneksi ke ' . $label . ' gagal atau terlalu lambat. Coba lagi sebentar — bila terus berulang, hubungi admin pondok.'];
        }
    } else {
        $ctxOpts = [
            'http' => [
                'method' => $method,
                'timeout' => 30,
                'ignore_errors' => true,
                'header' => implode("\r\n", $headers),
            ],
        ];
        if ($payload !== null) $ctxOpts['http']['content'] = $payload;
        $raw = @file_get_contents($url, false, stream_context_create($ctxOpts));
        $respHeaders = function_exists('http_get_last_response_headers')
            ? (http_get_last_response_headers() ?: [])
            : ($http_response_header ?? []);
        $status = 0;
        if (isset($respHeaders[0]) && preg_match('/\s(\d{3})\s/', $respHeaders[0], $m)) {
            $status = (int)$m[1];
        }
        if ($raw === false) {
            return ['ok' => false, 'status' => 502, 'data' => null, 'error' => 'Gagal menghubungi server tujuan'];
        }
    }

    $decoded = json_decode((string)$raw, true);
    if ($status >= 200 && $status < 300 && is_array($decoded)) {
        return ['ok' => true, 'status' => $status, 'data' => $decoded, 'error' => null];
    }

    $errMsg = is_array($decoded) && !empty($decoded['error'])
        ? (string)$decoded['error']
        : ('Upstream error HTTP ' . $status);

    /* 401/403 dari server upstream adalah kegagalan kunci server-to-server
       (X-Portal-Key), BUKAN sesi wali di Portal. Jangan pernah meneruskannya
       apa adanya ke browser: frontend lama logout pada setiap HTTP 401,
       sehingga menu Keuangan yang upstream-nya menolak kunci langsung
       mengeluarkan wali. Petakan ke 502 + pesan yang bisa ditindaklanjuti
       admin, dan catat status asli ke log server. */
    if ($status === 401 || $status === 403) {
        error_log('[portalwali] upstream menolak akses HTTP ' . $status . ' dari ' . $host
            . ' — periksa PORTAL_WALI_KEY Portal vs kunci di server tujuan');
        return [
            'ok' => false,
            'status' => 502,
            'upstream_status' => $status,
            'data' => $decoded,
            'error' => 'Koneksi ke ' . $label . ' ditolak (kunci server belum cocok). '
                . 'Data ' . ($label === 'server Keuangan' ? 'keuangan' : 'tahfidz')
                . ' belum bisa dimuat — hubungi admin pondok.',
        ];
    }

    return ['ok' => false, 'status' => $status ?: 502, 'data' => $decoded, 'error' => $errMsg];
}

function appendQuery(string $baseUrl, array $params): string {
    $clean = array_filter($params, fn($v) => $v !== '' && $v !== null);
    if (!$clean) return $baseUrl;
    $sep = str_contains($baseUrl, '?') ? '&' : '?';
    return $baseUrl . $sep . http_build_query($clean);
}

function fetchTahfidzSantriList(): array {
    return upstreamRequest('GET', appendQuery(TAHFIDZ_API_URL, ['action' => 'portal_santri_list']));
}

function fetchTahfidzWaliData(array $child): array {
    $sid = trim((string)($child['tahfidz_santri_id'] ?? ''));
    $nis = trim((string)($child['nis'] ?? ''));
    if ($sid === '' && $nis === '') {
        return ['ok' => false, 'status' => 404, 'data' => null, 'error' => 'Santri belum terhubung ke aplikasi Tahfidz.'];
    }
    $params = ['action' => 'portal_wali_data'];
    if ($sid !== '') $params['santri_id'] = $sid;
    if ($nis !== '') $params['nis'] = $nis;
    return upstreamRequest('GET', appendQuery(TAHFIDZ_API_URL, $params));
}

function fetchKeuanganSantriList(): array {
    return upstreamRequest('GET', appendQuery(KEUANGAN_API_URL, ['p' => 'wali', 'sub' => 'santri-list']));
}

function fetchKeuanganWali(array $child, string $sub, array $extraQuery = [], ?array $postBody = null): array {
    $sid = trim((string)($child['keuangan_santri_id'] ?? ''));
    $nis = trim((string)($child['nis'] ?? ''));
    $method = $postBody !== null ? 'POST' : 'GET';
    $request = function (array $idParams) use ($sub, $extraQuery, $postBody, $method): array {
        $params = array_merge(['p' => 'wali', 'sub' => $sub], $extraQuery, $idParams);
        return upstreamRequest($method, appendQuery(KEUANGAN_API_URL, $params), $postBody);
    };

    if ($sub !== 'tahun' && $sid === '' && $nis === '') {
        /* Tanpa ID/NIS tersimpan pun nama santri bisa mempertemukannya di
           daftar Keuangan (kecocokan unik) — coba itu sebelum menyerah. */
        $foundId = findKeuanganSantriIdForChild($child);
        if ($foundId === '') {
            return ['ok' => false, 'status' => 404, 'data' => null, 'error' => 'Santri belum terhubung ke aplikasi Keuangan.'];
        }
        $sid = $foundId;
    }

    /* Urutan pengenal yang dicoba: ID Keuangan tersimpan, lalu NIS. ID
       tersimpan bisa basi (santri dihapus/dibuat ulang di Keuangan) — Portal
       tetap menandainya terhubung, tapi pencarian lewat ID selalu 404,
       sehingga NIS wajib dicoba sebelum menyerah. */
    $attempts = [];
    if ($sid !== '') $attempts[] = ['santri_id' => $sid];
    if ($nis !== '' && $nis !== $sid) $attempts[] = ['nis' => $nis];
    if (!$attempts) return $request([]); // hanya sub=tahun tanpa pengenal

    $firstRes = null;
    foreach ($attempts as $idParams) {
        $res = $request($idParams);
        if ($res['ok']) return $res;
        $firstRes ??= $res;
        /* Kegagalan selain 404 (timeout, kunci ditolak) bersifat
           infrastruktur: mencoba pengenal lain tidak akan menolong. */
        if ((int)($res['status'] ?? 0) !== 404) return $res;
    }

    /* Semua pengenal tersimpan ditolak Keuangan (404). Terakhir, cari ID yang
       benar di daftar santri Keuangan lewat NIS (termasuk beda format nol di
       depan) atau nama unik — menolong baris anak yang ID/NIS-nya basi atau
       salah format, tanpa mengubah data apa pun. */
    $foundId = findKeuanganSantriIdForChild($child);
    if ($foundId !== '' && $foundId !== $sid) {
        $retry = $request(['santri_id' => $foundId]);
        if ($retry['ok']) {
            error_log('[portalwali] keuangan rescue: child ' . ($child['id'] ?? '?') . ' ketemu via daftar santri, id=' . $foundId);
            return $retry;
        }
    }
    return $firstRes;
}

/* Kunci pencocokan santri antar-server: huruf kecil, tanda baca/spasi
   berlebih disamakan — sama seperti normalizeName() di index.php. */
function portalMatchKey(string $v): string {
    $s = strtolower(trim($v));
    $s = preg_replace('/[^a-z0-9]+/', ' ', $s);
    return trim((string)preg_replace('/\s+/', ' ', (string)$s));
}

/* Cari ID santri di daftar Keuangan yang cocok unik dengan baris anak
   Portal berdasarkan NIS (persis, lalu tanpa nol di depan) atau nama.
   Mengembalikan '' bila tidak ada kecocokan unik. */
function findKeuanganSantriIdForChild(array $child): string {
    $res = fetchKeuanganSantriList();
    if (!$res['ok'] || !is_array($res['data']['list'] ?? null)) return '';
    $list = $res['data']['list'];

    $uniqueId = function (array $matches): string {
        return count($matches) === 1 ? (string)$matches[0]['id'] : '';
    };

    $nis = trim((string)($child['nis'] ?? ''));
    if ($nis !== '') {
        $exact = [];
        $norm = [];
        $nisNorm = ctype_digit($nis) ? (ltrim($nis, '0') ?: '0') : null;
        foreach ($list as $k) {
            $kNis = trim((string)($k['nis'] ?? ''));
            if ($kNis === '') continue;
            if (strtolower($kNis) === strtolower($nis)) $exact[] = $k;
            if ($nisNorm !== null && ctype_digit($kNis) && (ltrim($kNis, '0') ?: '0') === $nisNorm) $norm[] = $k;
        }
        if (($id = $uniqueId($exact)) !== '') return $id;
        if (($id = $uniqueId($norm)) !== '') return $id;
    }

    $namaKey = portalMatchKey((string)($child['nama_santri'] ?? ''));
    if ($namaKey !== '') {
        $byName = [];
        foreach ($list as $k) {
            if (portalMatchKey((string)($k['nama'] ?? '')) === $namaKey) $byName[] = $k;
        }
        if (($id = $uniqueId($byName)) !== '') return $id;
    }
    return '';
}
