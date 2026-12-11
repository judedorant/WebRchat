#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ $# != 1 || ! -d "$1" ]]; then
  printf 'Usage: bash scripts/backup-production.sh EXISTING_BACKUP_DIRECTORY\n' >&2
  exit 2
fi
repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
backup_dir="$(cd -- "$1" && pwd -P)"
case "$backup_dir/" in "$repo_dir/"*) printf 'Choose a directory outside the checkout.\n' >&2; exit 2;; esac
cd -- "$repo_dir"
compose=(docker compose -f compose.production.yaml)
staging="$(mktemp -d "$backup_dir/.webrchat-backup.XXXXXXXX")"
trap 'rm -f -- "$staging/database.sql" "$staging/private-storage.tar" "$staging/SHA256SUMS"; rmdir -- "$staging" 2>/dev/null || true' EXIT

# Pause application writes at the ingress before running this command. Keep MySQL and backend available.
"${compose[@]}" exec -T mysql sh -ec '
  export MYSQL_PWD="$MYSQL_PASSWORD"
  exec mysqldump --user="$MYSQL_USER" --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF "$MYSQL_DATABASE"
' > "$staging/database.sql"
"${compose[@]}" exec -T backend tar -C /var/www/html/storage/app -cf - private > "$staging/private-storage.tar"
test -s "$staging/database.sql"
tar -tf "$staging/private-storage.tar" >/dev/null
(cd "$staging" && sha256sum database.sql private-storage.tar > SHA256SUMS)
destination="$backup_dir/webrchat-$(date -u +%Y%m%dT%H%M%SZ)-${staging##*.}"
mv -- "$staging" "$destination"
trap - EXIT
printf 'Backup saved to %s\n' "$destination"
