#!/bin/bash
set -eo pipefail

# ==============================================================================
# Study Circle ERP — Database Disaster Recovery & Restore Script
# ==============================================================================
# Usage:
#   ./scripts/restore.sh /path/to/studycircle_backup_YYYYMMDD_HHMMSS.sql.gz
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

if [ -z "$1" ]; then
    echo "Usage: $0 <path_to_backup_file.sql.gz>"
    echo ""
    echo "Available backups in scripts/db-backups:"
    ls -lht "${SCRIPT_DIR}/db-backups"/*.sql.gz 2>/dev/null || echo "  (no backups found in default directory)"
    exit 1
fi

BACKUP_FILE="$1"

if [ ! -f "$BACKUP_FILE" ]; then
    echo "ERROR: Backup file '$BACKUP_FILE' does not exist."
    exit 1
fi

# Check if studycircle_db container is running
if ! docker ps --format '{{.Names}}' | grep -q "^studycircle_db$"; then
    echo "ERROR: Container 'studycircle_db' is not running. Please start docker compose first."
    exit 1
fi

if [ -f "${PROJECT_ROOT}/.env" ]; then
    export $(grep -v '^#' "${PROJECT_ROOT}/.env" | xargs -0 2>/dev/null || true)
fi

DB_USER="${POSTGRES_USER:-study}"
DB_NAME="${POSTGRES_DB:-studycircle}"

echo "==================================================================="
echo "  WARNING: THIS WILL OVERWRITE CURRENT DATABASE '${DB_NAME}'"
echo "  Target backup: $BACKUP_FILE"
echo "==================================================================="
read -p "Are you absolutely sure you want to proceed with restore? (type 'yes' to confirm): " CONFIRM

if [ "$CONFIRM" != "yes" ]; then
    echo "Restore cancelled by user."
    exit 0
fi

echo "Restoring database '${DB_NAME}' from '$BACKUP_FILE'..."
gunzip -c "$BACKUP_FILE" | docker exec -i studycircle_db psql -U "$DB_USER" -d "$DB_NAME"

echo "Running Alembic migrations to ensure schema consistency..."
docker exec studycircle_api alembic upgrade head

echo "=== Database Restore Complete! ==="
