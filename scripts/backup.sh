#!/bin/bash
set -eo pipefail

# ==============================================================================
# Study Circle ERP — Automated PostgreSQL Database Backup Script
# ==============================================================================
# Usage:
#   ./scripts/backup.sh
# Can be added to crontab for automated daily backups:
#   0 2 * * * /path/to/Study\ Circle/scripts/backup.sh >> /var/log/studycircle_backup.log 2>&1
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
BACKUP_DIR="${SCRIPT_DIR}/db-backups"
TIMESTAMP="$(date +'%Y%m%d_%H%M%S')"
BACKUP_FILE="${BACKUP_DIR}/studycircle_backup_${TIMESTAMP}.sql.gz"
RETENTION_DAYS=30

mkdir -p "$BACKUP_DIR"

echo "=== [$(date)] Starting Study Circle PostgreSQL Backup ==="

# Check if studycircle_db container is running
if ! docker ps --format '{{.Names}}' | grep -q "^studycircle_db$"; then
    echo "ERROR: Container 'studycircle_db' is not running. Aborting backup."
    exit 1
fi

# Load DB_USER and DB_NAME from .env if available, else defaults
if [ -f "${PROJECT_ROOT}/.env" ]; then
    export $(grep -v '^#' "${PROJECT_ROOT}/.env" | xargs -0 2>/dev/null || true)
fi

DB_USER="${POSTGRES_USER:-study}"
DB_NAME="${POSTGRES_DB:-studycircle}"

echo "Dumping database '${DB_NAME}' as user '${DB_USER}'..."
docker exec studycircle_db pg_dump -U "$DB_USER" -d "$DB_NAME" --clean --if-exists | gzip > "$BACKUP_FILE"

FILESIZE=$(ls -lh "$BACKUP_FILE" | awk '{print $5}')
echo "Backup completed successfully!"
echo "Saved to: $BACKUP_FILE ($FILESIZE)"

# Clean up backups older than RETENTION_DAYS
echo "Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -name "studycircle_backup_*.sql.gz" -type f -mtime +${RETENTION_DAYS} -delete

echo "=== [$(date)] Backup and Maintenance Complete ==="
