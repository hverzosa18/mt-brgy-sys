#!/usr/bin/env sh
# Barangay IS backup (spec §12.10): PostgreSQL dump + uploaded files.
#   ./scripts/backup.sh                 # writes backups/brgy-db-<stamp>.dump and brgy-uploads-<stamp>.tar.gz
#   KEEP_DAYS=30 ./scripts/backup.sh    # retention (default 14 days)
#   BACKUP_S3_URI=s3://bucket/brgy ./scripts/backup.sh   # also copy off-site (needs the aws CLI)
# Schedule nightly with cron, e.g.:  15 2 * * *  cd /srv/mt-brgy-sys && ./scripts/backup.sh >> backups/backup.log 2>&1
set -eu
cd "$(dirname "$0")/.."

KEEP_DAYS="${KEEP_DAYS:-14}"
OUT_DIR="${BACKUP_DIR:-backups}"
STAMP="$(date +%Y%m%d-%H%M%S)"
DB_FILE="$OUT_DIR/brgy-db-$STAMP.dump"
FILES_FILE="$OUT_DIR/brgy-uploads-$STAMP.tar.gz"
mkdir -p "$OUT_DIR"

echo "[backup] dumping database…"
# Dump inside the container (custom format, compressed) and copy it out — no binary data through a pipe.
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner -f /tmp/brgy-backup.dump'
docker compose exec -T db pg_restore --list /tmp/brgy-backup.dump > /dev/null   # verify it is readable
docker compose cp db:/tmp/brgy-backup.dump "$DB_FILE"
docker compose exec -T db rm -f /tmp/brgy-backup.dump

if [ -d server/uploads ]; then
  echo "[backup] archiving uploaded files…"
  tar -czf "$FILES_FILE" -C server uploads
fi

if [ -n "${BACKUP_S3_URI:-}" ]; then
  echo "[backup] copying to $BACKUP_S3_URI…"
  aws s3 cp "$DB_FILE" "$BACKUP_S3_URI/"
  [ -f "$FILES_FILE" ] && aws s3 cp "$FILES_FILE" "$BACKUP_S3_URI/"
fi

find "$OUT_DIR" -maxdepth 1 -type f -name 'brgy-*' -mtime +"$KEEP_DAYS" -print -delete | sed 's/^/[backup] removed old /'
echo "[backup] done: $DB_FILE ($(du -h "$DB_FILE" | cut -f1))"
