# Study Circle CBSE Coaching ERP — Production Deployment & Operations Runbook

A guide for deploying, securing, and maintaining the **Study Circle Coaching Institute ERP** in production.

---

## 1. System Architecture

```
Internet (HTTPS :443 / :80)
           │
           ▼
┌─────────────────────────────────────────────────────────────┐
│  Nginx Reverse Proxy & Static SPA Web Server (studycircle_web)│
│  - Gzip compression, HTTP security headers                 │
│  - Immutable cache for /assets/                             │
│  - Single Page App routing fallback                         │
│  - 50MB request limit for OMR sheets & lecture notes        │
└──────────────┬──────────────────────────────────────────────┘
               │
      Internal Docker Network (studycircle_network)
               │
               ▼
┌─────────────────────────────────────────────────────────────┐
│  FastAPI Uvicorn ASGI Application Cluster (studycircle_api) │
│  - Non-root user (appuser) security                         │
│  - Multi-worker concurrency (Uvicorn workers)               │
│  - Automated Alembic migrations on startup                  │
│  - JWT Bearer auth, bcrypt, role-based branch scoping       │
│  - Dynamic database healthcheck (/api/health)               │
└──────────────┬──────────────────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────────────────────┐
│  PostgreSQL 16 Enterprise Database (studycircle_db)         │
│  - Persistent named volume (studycircle_pgdata)             │
│  - Connection pooling & automated healthcheck               │
│  - Timestamped Gzip backup & restore automation             │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Server Sizing & Prerequisites

### Minimum Requirements (Up to 1,000 active students)
- **CPU**: 2 vCPUs
- **RAM**: 4 GB RAM (2 GB minimum with 2GB swap)
- **Disk**: 40 GB SSD (NVMe preferred)
- **OS**: Ubuntu 22.04 LTS / 24.04 LTS, Debian 12, or macOS (development)
- **Software**: Docker Engine 24+ and Docker Compose v2.20+

---

## 3. Step-by-Step Production Deployment

### Step 1: Install Docker & Docker Compose on your Server (Ubuntu/Debian)
```bash
# Update and install dependencies
sudo apt-get update && sudo apt-get install -y curl git ufw

# Install official Docker engine
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Enable UFW firewall
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 8080/tcp
sudo ufw enable
```

### Step 2: Clone the Codebase
```bash
git clone <your-repository-url> /opt/studycircle
cd /opt/studycircle
```

### Step 3: Configure Production Environment Variables
Generate a cryptographically secure 64-character secret key and create your production `.env` file:

```bash
cp .env.example .env
```

Generate your random keys:
```bash
# Generate SECRET_KEY:
python3 -c "import secrets; print(secrets.token_urlsafe(48))"

# Generate DB_PASSWORD:
python3 -c "import secrets; print(secrets.token_hex(24))"
```

Edit `.env` using nano or vim:
```bash
nano .env
```

Ensure the following variables are configured:
```dotenv
APP_ENV=production
SECRET_KEY=<paste-your-generated-64-character-secret>
DB_PASSWORD=<paste-your-generated-db-password>
POSTGRES_DB=studycircle
POSTGRES_USER=study

# Web port exposed to host (use 80 if host port 80 is direct, or 8080 if behind host Nginx)
WEB_PORT=8080
WEB_CONCURRENCY=2

# CORS domains (your actual domain names)
CORS_ORIGINS=https://erp.studycircle.in,http://localhost:8080

# Central Admin (Superadmin) account details for first login:
INITIAL_SUPERADMIN_EMAIL=admin@studycircle.in
INITIAL_SUPERADMIN_PASSWORD=SetAStrongPassword123!
INITIAL_SUPERADMIN_NAME=Study Circle Central HQ
```

### Step 4: Build and Launch Production Containers
```bash
docker compose up -d --build
```

### Step 5: Verify Deployment & Health Check
```bash
# Check container statuses (all 3 should show "Up" and "healthy")
docker compose ps

# Inspect live logs
docker compose logs -f api

# Test the health endpoint
curl -i http://localhost:8080/api/health
```
Expected output:
```json
HTTP/1.1 200 OK
{"status":"ok","database":"connected","env":"production","service":"Study Circle ERP"}
```

---

## 4. Setting Up SSL/TLS (HTTPS)

### Option A: Cloudflare (Easiest & Most Recommended)
1. Point your domain (e.g. `erp.studycircle.in`) A record to your VPS IP in Cloudflare DNS.
2. Under **SSL/TLS** in Cloudflare dashboard, choose **Full** or **Flexible**.
3. Set `WEB_PORT=80` in `.env` (or proxy port 8080).
4. Cloudflare terminates HTTPS automatically, handles DDoS protection, and provides free edge caching.

### Option B: Host Nginx with Let's Encrypt (Certbot)
If you run host Nginx on port 80/443 pointing to container port 8080:

```nginx
# /etc/nginx/sites-available/studycircle.conf
server {
    server_name erp.studycircle.in;

    client_max_body_size 50M;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Enable site and request SSL certificate:
```bash
sudo ln -s /etc/nginx/sites-available/studycircle.conf /etc/nginx/sites-enabled/
sudo certbot --nginx -d erp.studycircle.in
```

---

## 5. Automated Database Backups & Disaster Recovery

Coaching records (student fees invoices, attendance history, question papers, admit cards) are backed up automatically using the included backup script.

### Manual Backup:
```bash
./scripts/backup.sh
```
This generates a timestamped, gzip-compressed dump in `scripts/db-backups/` and automatically prunes backups older than 30 days.

### Schedule Daily Backups (Cron):
Open crontab:
```bash
crontab -e
```
Add this line to run daily backups every night at 2:30 AM:
```cron
30 2 * * * /opt/studycircle/scripts/backup.sh >> /var/log/studycircle_backup.log 2>&1
```

### Disaster Recovery / Database Restore:
To restore from a backup file:
```bash
./scripts/restore.sh scripts/db-backups/studycircle_backup_YYYYMMDD_HHMMSS.sql.gz
```

---

## 6. Maintenance, Updates & Zero-Downtime Releases

### Updating to a New Version:
```bash
cd /opt/studycircle

# 1. Pull latest code
git pull origin main

# 2. Rebuild and launch updated containers
docker compose up -d --build

# 3. Check health and logs
docker compose ps
docker compose logs -f --tail=50
```
*Note: The backend `entrypoint.sh` automatically runs `alembic upgrade head` before serving traffic, ensuring database schema migrations are applied seamlessly with zero manual SQL commands.*

---

## 7. Production Security Checklist

- [x] `APP_ENV=production` set in `.env`.
- [x] `SECRET_KEY` is at least 64 random characters (enforced by startup validator).
- [x] Non-root user (`appuser`, UID 1000) runs Python container.
- [x] Multi-worker ASGI concurrency configured.
- [x] Database port `5432` is isolated within the internal Docker bridge network (`studycircle_net`) and not exposed to the public internet.
- [x] HTTP security headers (`nosniff`, `SAMEORIGIN`, `strict-origin-when-cross-origin`) enabled in both FastAPI and Nginx.
- [x] 50MB file size limit configured for study materials and OMR scans.
- [x] Docker container log rotation configured (`max-size: 10m`, `max-file: 3`) to prevent disk exhaustion.
- [x] Database healthcheck integrated into `/api/health`.
- [x] Automated backup and restore scripts tested and ready.
