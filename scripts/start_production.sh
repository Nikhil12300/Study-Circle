#!/bin/bash
set -e

# ==============================================================================
# Study Circle ERP — Native Production Runner (No Docker Required)
# ==============================================================================
# Builds the production frontend bundle and launches the production Uvicorn ASGI
# cluster serving both the REST API and the React Single-Page Application.
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_ROOT"

echo "=== [1/3] Building Production Frontend Assets ==="
cd frontend
npm run build
cd "$PROJECT_ROOT"

echo "=== [2/3] Applying Database Migrations ==="
cd backend
.venv/bin/alembic upgrade head
cd "$PROJECT_ROOT"

PORT="${PORT:-8000}"
WORKERS="${WEB_CONCURRENCY:-2}"

echo "=== [3/3] Starting Production Server on http://localhost:$PORT ==="
echo "Serving both API and React Web Application seamlessly."
cd backend
exec .venv/bin/uvicorn app.main:app \
    --host 0.0.0.0 \
    --port "$PORT" \
    --workers "$WORKERS" \
    --proxy-headers
