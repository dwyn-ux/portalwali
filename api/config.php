<?php
/**
 * Portal Wali Gabungan — Konfigurasi inti, CORS, HMAC auth & rate limiter.
 */

ini_set('display_errors', '0');
ini_set('display_startup_errors', '0');
ini_set('log_errors', '1');
ini_set('error_log', __DIR__ . '/error.log');
error_reporting(E_ALL);

function loadEnvMap(): array {
    $env = [];
    $envFile = __DIR__ . '/.env';
    if (!is_file($envFile)) return $env;
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) return $env;
    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) continue;
        [$k, $v] = explode('=', $line, 2);
        $v = trim($v);
        $len = strlen($v);
        if ($len >= 2 && (($v[0] === '"' && $v[$len - 1] === '"') || ($v[0] === "'" && $v[$len - 1] === "'"))) {
            $v = substr($v, 1, -1);
        }
        $env[trim($k)] = $v;
    }
    return $env;
}

$ENV_MAP = loadEnvMap();

function cfg(string $key, string $default = ''): string {
    global $ENV_MAP;
    if (isset($ENV_MAP[$key]) && $ENV_MAP[$key] !== '') return $ENV_MAP[$key];
    $sys = getenv($key);
    return ($sys !== false && $sys !== '') ? (string)$sys : $default;
}

$tz = cfg('APP_TIMEZONE', 'Asia/Jakarta');
if ($tz !== '') {
    try { date_default_timezone_set($tz); } catch (Throwable $e) { date_default_timezone_set('Asia/Jakarta'); }
}

define('PORTAL_DATA_DIR', dirname(__DIR__) . '/data');
define('PORTAL_DB_PATH', PORTAL_DATA_DIR . '/portalwali.sqlite');
define('TAHFIDZ_API_URL', rtrim(cfg('TAHFIDZ_API_URL', 'https://tahfidz2.ponpesashiddiq.or.id/api/index.php'), '/'));
define('KEUANGAN_API_URL', rtrim(cfg('KEUANGAN_API_URL', 'https://bendahara.ponpesashiddiq.or.id/api.php'), '/'));
define('PORTAL_WALI_KEY', cfg('PORTAL_WALI_KEY', ''));
define('DEFAULT_WALI_PASSWORD', cfg('DEFAULT_WALI_PASSWORD', '12345678'));

$secret = cfg('APP_SECRET');
if (strlen($secret) < 32) {
    $secretFile = __DIR__ . '/.secret';
    if (is_file($secretFile)) $secret = trim((string)@file_get_contents($secretFile));
    if (strlen($secret) < 32) {
        $secret = bin2hex(random_bytes(32));
        @file_put_contents($secretFile, $secret, LOCK_EX);
    }
}
define('APP_SECRET', $secret);

/* ---------------- CORS & Security Headers ---------------- */
$allowedOrigins = array_filter(array_map('trim', explode(',', cfg('CORS_ALLOW_ORIGIN'))));
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '') {
    if (!empty($allowedOrigins) && in_array($origin, $allowedOrigins, true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Access-Control-Allow-Headers: Content-Type, Authorization');
        header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
        header('Vary: Origin');
    } elseif (!empty($allowedOrigins)) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['error' => 'Origin not allowed'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: strict-origin-when-cross-origin');

function send($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function err(string $msg, int $code = 400, ?string $errCode = null): void {
    $body = ['error' => $msg];
    // Kode mesin hanya untuk kegagalan sesi Portal sendiri (requireAuth).
    // Frontend HANYA logout pada 401 berkode ini — 401 dari server upstream
    // (mis. kunci Keuangan tidak cocok) tidak boleh mengakhiri sesi wali.
    if ($errCode !== null && $errCode !== '') $body['code'] = $errCode;
    send($body, $code);
}

function body(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') return [];
    $d = json_decode($raw, true);
    return is_array($d) ? $d : [];
}

function b64u_enc(string $s): string {
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function b64u_dec(string $s): string {
    $pad = strlen($s) % 4;
    if ($pad) $s .= str_repeat('=', 4 - $pad);
    $res = base64_decode(strtr($s, '-_', '+/'), true);
    return $res === false ? '' : $res;
}

function makeToken(array $user, int $ttlSeconds = 604800): string {
    $payload = [
        'uid' => (string)$user['id'],
        'role' => (string)$user['role'],
        'iat' => time(),
        'exp' => time() + $ttlSeconds,
    ];
    $seg = b64u_enc(json_encode($payload, JSON_UNESCAPED_UNICODE));
    $sig = b64u_enc(hash_hmac('sha256', $seg, APP_SECRET, true));
    return $seg . '.' . $sig;
}

function verifyToken(string $token): ?array {
    $parts = explode('.', $token);
    if (count($parts) !== 2) return null;
    [$seg, $sig] = $parts;
    $expected = b64u_enc(hash_hmac('sha256', $seg, APP_SECRET, true));
    if (!hash_equals($expected, $sig)) return null;
    $payload = json_decode(b64u_dec($seg), true);
    if (!is_array($payload) || empty($payload['uid']) || ($payload['exp'] ?? 0) < time()) return null;
    return $payload;
}

function bearerToken(): string {
    $hdr = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/Bearer\s+(\S+)/i', $hdr, $m)) return $m[1];
    return '';
}

function normalizePhone(string $raw): string {
    $digits = preg_replace('/[^0-9]/', '', $raw);
    if ($digits === null || $digits === '') return '';
    if (str_starts_with($digits, '0')) return '62' . substr($digits, 1);
    if (str_starts_with($digits, '8')) return '62' . $digits;
    return $digits;
}

function uid(string $prefix): string {
    return $prefix . '_' . bin2hex(random_bytes(8));
}
