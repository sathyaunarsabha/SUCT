#!/usr/bin/env bash
# Start all three parts for local testing:
#   WhatsApp service  http://localhost:8001  (API docs at /docs)
#   Donation backend  http://localhost:8000  (API docs at /docs)
#   React frontend    http://localhost:5173  (donate page; /admin for staff)
# Ctrl+C stops everything.
# The two Python programs restart by themselves when you save a .py file, events.json or .env;
# the React page reloads by itself when you save a file in src/.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VENV="${VENV:-$HOME/.venvs/whatsapp-poc}"

if [ ! -x "$VENV/bin/uvicorn" ]; then
  echo "Python venv not found at $VENV. Create it with:"
  echo "  python3 -m venv $VENV && $VENV/bin/pip install -r $ROOT/requirements.txt"
  exit 1
fi
for svc in whatsapp-service donation-app/backend; do
  if [ ! -f "$ROOT/$svc/.env" ]; then
    cp "$ROOT/$svc/.env.example" "$ROOT/$svc/.env"
    echo "Created $svc/.env from .env.example"
  fi
done
if [ ! -d "$ROOT/donation-app/frontend/node_modules" ]; then
  (cd "$ROOT/donation-app/frontend" && npm install)
fi

pids=()
cleanup() { kill "${pids[@]}" 2>/dev/null || true; }
trap cleanup EXIT INT TERM

(cd "$ROOT/whatsapp-service" && exec "$VENV/bin/uvicorn" app.main:app --port 8001 \
  --reload --reload-include events.json --reload-include .env) & pids+=($!)
(cd "$ROOT/donation-app/backend" && exec "$VENV/bin/uvicorn" app.main:app --port 8000 \
  --reload --reload-include .env) & pids+=($!)
(cd "$ROOT/donation-app/frontend" && exec npx vite --port 5173 --strictPort) & pids+=($!)

echo
echo "Donate page:  http://localhost:5173"
echo "Admin page:   http://localhost:5173/admin"
echo "API docs:     http://localhost:8001/docs (WhatsApp)  http://localhost:8000/docs (donations)"
wait
