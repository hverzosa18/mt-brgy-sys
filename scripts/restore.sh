#!/usr/bin/env sh
# Restore a backup made by backup.sh. REPLACES the current database (and uploads, if given).
#   ./scripts/restore.sh backups/brgy-db-20261010-021500.dump [backups/brgy-uploads-20261010-021500.tar.gz] [--yes]
set -eu
cd "$(dirname "$0")/.."

DB_FILE="${1:-}"
FILES_FILE=""
YES=""
for arg in "$@"; do
  case "$arg" in
    --yes) YES=1 ;;
    *.tar.gz) FILES_FILE="$arg" ;;
  esac
done
[ -n "$DB_FILE" ] && [ -f "$DB_FILE" ] || { echo "usage: $0 <db.dump> [uploads.tar.gz] [--yes]" >&2; exit 1; }

if [ -z "$YES" ]; then
  printf 'This replaces ALL current data with %s. Type "restore" to continue: ' "$DB_FILE"
  read -r answer
  [ "$answer" = "restore" ] || { echo "cancelled"; exit 1; }
fi

echo "[restore] stopping the API so nothing writes during the restore…"
docker compose stop server

docker compose cp "$DB_FILE" db:/tmp/brgy-restore.dump
# --clean drops and recreates objects; one transaction, so a failure leaves the old data untouched.
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction --exit-on-error /tmp/brgy-restore.dump'
docker compose exec -T db rm -f /tmp/brgy-restore.dump

if [ -n "$FILES_FILE" ]; then
  echo "[restore] restoring uploaded files…"
  [ -d server/uploads ] && mv server/uploads "server/uploads.before-restore-$(date +%Y%m%d-%H%M%S)"
  tar -xzf "$FILES_FILE" -C server
fi

docker compose start server
echo "[restore] done."
