#!/usr/bin/env bash
# Boots the server and asserts it serves the homepage and 404s cleanly.
set -euo pipefail
PORT="${PORT:-3111}"
# Replay only: an inherited live configuration must not make this check call a paid model.
PORT=$PORT GENERATION_MODE="" node server.js &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT

for _ in $(seq 1 40); do
  curl -fsS "http://127.0.0.1:$PORT/" >/dev/null 2>&1 && break
  sleep 0.25
done

code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/")
[ "$code" = "200" ] || { echo "homepage returned $code, expected 200"; exit 1; }
echo "homepage: 200"

missing=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/definitely-not-here")
[ "$missing" = "404" ] || { echo "missing path returned $missing, expected 404"; exit 1; }
echo "unknown path: 404"

answer=$(curl -s -X POST -H 'content-type: application/json' \
  -d '{"question":"How did LUNA die?"}' "http://127.0.0.1:$PORT/ask")
case "$answer" in
  *'"mode":"replay"'*'Tombstone(\"luna\"'*) echo "ask: replay answer" ;;
  *) echo "ask returned an unexpected answer: $answer"; exit 1 ;;
esac

echo "smoke test passed"
