#!/bin/sh
set -e

echo "=== Study Circle ERP Backend Starting ==="

# Wait for PostgreSQL to be ready if DATABASE_URL starts with postgres
if echo "$DATABASE_URL" | grep -q "^postgres"; then
    echo "Waiting for PostgreSQL database to be reachable..."
    python3 - << 'EOF'
import os
import sys
import time
from sqlalchemy import create_engine, text

url = os.environ.get("DATABASE_URL", "")
max_retries = 30
retry_interval = 1.0

for attempt in range(1, max_retries + 1):
    try:
        engine = create_engine(url, pool_pre_ping=True)
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        print(f"Database reachable on attempt {attempt}!")
        sys.exit(0)
    except Exception as exc:
        print(f"Attempt {attempt}/{max_retries}: Database not ready yet ({exc}). Waiting {retry_interval}s...")
        time.sleep(retry_interval)

print("ERROR: Database connection timed out after 30 attempts.")
sys.exit(1)
EOF
fi

# Run database migrations
echo "Applying Alembic database migrations (upgrade head)..."
alembic upgrade head
echo "Database migrations applied successfully."

# Optional: Create initial superadmin if environment variables are provided
if [ -n "$INITIAL_SUPERADMIN_EMAIL" ] && [ -n "$INITIAL_SUPERADMIN_PASSWORD" ]; then
    echo "Checking initial central admin account ($INITIAL_SUPERADMIN_EMAIL)..."
    python3 - << 'EOF'
import os
import sys
from sqlalchemy import select, func
from app.database import SessionLocal
from app import models as m
from app.security import hash_password

email = os.environ.get("INITIAL_SUPERADMIN_EMAIL", "").strip().lower()
password = os.environ.get("INITIAL_SUPERADMIN_PASSWORD", "")
name = os.environ.get("INITIAL_SUPERADMIN_NAME", "Central HQ Administrator").strip()

if email and password:
    with SessionLocal() as db:
        existing = db.scalar(select(m.User).where(func.lower(m.User.email) == email))
        if not existing:
            user = m.User(
                email=email,
                password_hash=hash_password(password),
                full_name=name,
                role=m.Role.super_admin.value,
                is_active=True,
            )
            db.add(user)
            db.commit()
            print(f"Initial superadmin user '{email}' created.")
        else:
            print(f"Superadmin user '{email}' already exists.")
EOF
fi

# Optional: Seed initial demo data
if [ "$SEED_ON_STARTUP" = "true" ]; then
    echo "SEED_ON_STARTUP is enabled. Running seed script..."
    python3 -m app.seed || echo "Seed completed or skipped."
fi

WORKERS="${WEB_CONCURRENCY:-2}"
PORT="${PORT:-8000}"

echo "Launching Uvicorn with $WORKERS worker(s) on port $PORT..."
exec uvicorn app.main:app \
    --host 0.0.0.0 \
    --port "$PORT" \
    --workers "$WORKERS" \
    --proxy-headers \
    --forwarded-allow-ips='*'
