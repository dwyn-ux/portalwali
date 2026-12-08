#!/usr/bin/env bash
set -euo pipefail

PORTAL_DIR="$(cd "$(dirname "$0")" && pwd)"
TAHFIDZ_DIR="${TAHFIDZ_DIR:-/root/tahfidz}"
KEUANGAN_DIR="${KEUANGAN_DIR:-/root/Keuangan}"

PORT_PORTAL="${PORT_PORTAL:-8080}"
PORT_TAHFIDZ="${PORT_TAHFIDZ:-8081}"
PORT_KEUANGAN="${PORT_KEUANGAN:-8082}"

ENV_FILE="$PORTAL_DIR/api/.env"
if [ ! -f "$ENV_FILE" ]; then
  PORTAL_KEY="$(php -r 'echo bin2hex(random_bytes(32));')"
  APP_SEC="$(php -r 'echo bin2hex(random_bytes(32));')"
  cat > "$ENV_FILE" <<EOF
TAHFIDZ_API_URL=http://127.0.0.1:$PORT_TAHFIDZ/api/index.php
KEUANGAN_API_URL=http://127.0.0.1:$PORT_KEUANGAN/api.php
PORTAL_WALI_KEY=$PORTAL_KEY
APP_SECRET=$APP_SEC
APP_TIMEZONE=Asia/Jakarta
CORS_ALLOW_ORIGIN=
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin123
DEFAULT_WALI_PASSWORD=12345678
EOF
  printf '%s' "$PORTAL_KEY" > "$TAHFIDZ_DIR/api/.portal_key"
  mkdir -p "$KEUANGAN_DIR/data"
  printf '%s' "$PORTAL_KEY" > "$KEUANGAN_DIR/data/.portal_key"
  echo "[setup] api/.env dan .portal_key dibuat otomatis."
fi

php -S 127.0.0.1:"$PORT_TAHFIDZ" -t "$TAHFIDZ_DIR" > /tmp/portalwali-tahfidz.log 2>&1 &
PID_T=$!
php -S 127.0.0.1:"$PORT_KEUANGAN" -t "$KEUANGAN_DIR" > /tmp/portalwali-keuangan.log 2>&1 &
PID_K=$!
php -S 0.0.0.0:"$PORT_PORTAL" -t "$PORTAL_DIR" > /tmp/portalwali-web.log 2>&1 &
PID_P=$!

cleanup() {
  echo ""
  echo "[stop] Menghentikan server lokal..."
  kill "$PID_T" "$PID_K" "$PID_P" 2>/dev/null || true
}
trap cleanup INT TERM EXIT

echo "=================================================="
echo "  Portal Wali : http://127.0.0.1:$PORT_PORTAL"
echo "  Tahfidzku   : http://127.0.0.1:$PORT_TAHFIDZ"
echo "  Keuangan    : http://127.0.0.1:$PORT_KEUANGAN"
echo "  Login Admin : admin / admin123"
echo "  Tekan Ctrl+C untuk berhenti."
echo "=================================================="

wait "$PID_P"
