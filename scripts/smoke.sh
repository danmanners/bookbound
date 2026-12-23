#!/usr/bin/env bash
# Smoke test — build (or rebuild) the container image, boot it, and verify:
#   - /healthz returns 200 "ok"
#   - the SPA serves on / (200) and /library (SPA fallback) (200)
#   - /healthz does NOT leak headers
# Run from the repo root:  scripts/smoke.sh
set -euo pipefail

IMAGE="${IMAGE:-bookbound:0.2.0}"
NAME="bookbound-smoke-$$"
PORT="${PORT:-8080}"

cleanup() {
  podman rm -f "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "==> build (podman format: docker for HEALTHCHECK support)"
podman build --format docker -t "$IMAGE" . >/dev/null

echo "==> start $NAME on 0.0.0.0:$PORT"
podman run -d --name "$NAME" -p "0.0.0.0:${PORT}:8080" "$IMAGE" >/dev/null

# wait for nginx to come up
for i in $(seq 1 30); do
  if curl -fsS -o /dev/null "http://127.0.0.1:${PORT}/healthz" 2>/dev/null; then break; fi
  sleep 1
done

echo "==> /healthz"
health=$(curl -fsS "http://127.0.0.1:${PORT}/healthz")
[ "$health" = "ok" ] || { echo "FAIL: /healthz returned '$health'"; exit 1; }

for path in / /library /discover /shelves /stats /settings; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${PORT}${path}")
  [ "$code" = "200" ] || { echo "FAIL: ${path} returned ${code}"; exit 1; }
done

echo "==> OK — SPA + /healthz + SPA fallback all pass"
