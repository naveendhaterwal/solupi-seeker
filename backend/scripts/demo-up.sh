#!/usr/bin/env bash
# One command for a demo: backend on :4000 + a public Cloudflare quick tunnel to it.
# Prints the public URL to put in the app (Profile → Server). Ctrl-C stops both.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p logs

PORT=4000
BACKEND_LOG=logs/demo-backend.log
TUNNEL_LOG=logs/demo-tunnel.log
pids=()
cleanup() { for p in "${pids[@]:-}"; do kill "$p" 2>/dev/null || true; done; }
trap cleanup EXIT INT TERM

if curl -fsS "http://localhost:$PORT/health" >/dev/null 2>&1; then
  echo "Backend already running on :$PORT"
else
  echo "Starting backend on :$PORT (log: $BACKEND_LOG)"
  PORT=$PORT npm start >"$BACKEND_LOG" 2>&1 &
  pids+=($!)
  for _ in $(seq 1 60); do curl -fsS "http://localhost:$PORT/health" >/dev/null 2>&1 && break; sleep 1; done
  curl -fsS "http://localhost:$PORT/health" >/dev/null || { echo "Backend didn't start; see $BACKEND_LOG"; exit 1; }
fi

echo "Opening Cloudflare tunnel (log: $TUNNEL_LOG)"
cloudflared tunnel --no-autoupdate --url "http://localhost:$PORT" >"$TUNNEL_LOG" 2>&1 &
pids+=($!)

url=""
for _ in $(seq 1 60); do
  url=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$TUNNEL_LOG" | head -1 || true)
  [ -n "$url" ] && break
  sleep 1
done
[ -n "$url" ] || { echo "Tunnel didn't start; see $TUNNEL_LOG"; exit 1; }

# The hostname takes a few seconds to resolve after it's issued.
for _ in $(seq 1 30); do curl -fsS "$url/health" >/dev/null 2>&1 && break; sleep 2; done
echo "$url" > logs/demo-url.txt

echo
echo "  SolUPI is live at:  $url"
echo "  Health:             $(curl -fsS "$url/health" >/dev/null 2>&1 && echo ok || echo 'not answering yet')"
echo "  If it changed, enter it in the app: Profile → Server."
echo
echo "Keep this window open during the demo. Ctrl-C stops the backend and the tunnel."
wait
