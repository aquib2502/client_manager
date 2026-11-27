#!/bin/sh
# Daily database backup for the VPS. Keeps 14 days of compressed dumps.
# Installed in deployer's crontab:  15 2 * * * /home/deployer/app/stack/insurance-crm/deploy/backup-db.sh
# Restore: gunzip -c FILE | docker exec -i crm-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
set -eu
DIR="${BACKUP_DIR:-/home/deployer/crm-data/backups}"
mkdir -p "$DIR"
FILE="$DIR/crm-$(date +%Y-%m-%d).sql.gz"
docker exec crm-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' | gzip > "$FILE.tmp"
mv "$FILE.tmp" "$FILE"
find "$DIR" -name 'crm-*.sql.gz' -mtime +14 -delete
