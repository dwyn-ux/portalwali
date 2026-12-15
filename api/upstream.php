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

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_TIMEOUT => 12,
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
            return ['ok' => false, 'status' => 502, 'data' => null, 'error' => 'Gagal menghubungi server tujuan: ' . $curlErr];
        }
    } else {
        $ctxOpts = [
            'http' => [
                'method' => $method,
                'timeout' => 12,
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
        $host = (string)(parse_url($url, PHP_URL_HOST) ?: $url);
        error_log('[portalwali] upstream menolak akses HTTP ' . $status . ' dari ' . $host
            . ' — periksa PORTAL_WALI_KEY Portal vs kunci di server tujuan');
        $label = stripos($host, 'bendahara') !== false || stripos($url, 'p=wali') !== false
            ? 'server Keuangan'
            : 'server tujuan';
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
    if ($sub !== 'tahun' && $sid === '' && $nis === '') {
        return ['ok' => false, 'status' => 404, 'data' => null, 'error' => 'Santri belum terhubung ke aplikasi Keuangan.'];
    }
    $method = $postBody !== null ? 'POST' : 'GET';
    $request = function (array $idParams) use ($sub, $extraQuery, $postBody, $method): array {
        $params = array_merge(['p' => 'wali', 'sub' => $sub], $extraQuery, $idParams);
        return upstreamRequest($method, appendQuery(KEUANGAN_API_URL, $params), $postBody);
    };

    if ($sid !== '') {
        $res = $request(['santri_id' => $sid]);
        /* ID Keuangan tersimpan bisa basi (santri dihapus/dibuat ulang di
           Keuangan sehingga ID barunya berbeda) — Portal tetap menandainya
           terhubung, tapi menu Keuangan selalu 404. Satu-satunya pengenal
           lain yang dimiliki baris anak adalah NIS, jadi coba sekali lewat
           NIS sebelum menyerah. 404 berarti server tidak menemukan santri
           sama sekali pada percobaan pertama, jadi retry ini aman. */
        if (!$res['ok'] && (int)($res['status'] ?? 0) === 404 && $nis !== '' && $nis !== $sid) {
            $retry = $request(['nis' => $nis]);
            if ($retry['ok']) return $retry;
        }
        return $res;
    }
    return $request(['nis' => $nis]);
}
