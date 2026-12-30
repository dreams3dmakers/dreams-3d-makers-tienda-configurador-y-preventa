#!/bin/bash
# Copies the site files and the database, and proves that the copy can be restored.
# Usage:  DB_CNF=/path/my.cnf ./backup.sh SITE_FOLDER DATABASE OUTPUT_FOLDER
#         DB_CNF=/path/my.cnf ./backup.sh --check COPY_FOLDER EMPTY_TEST_DATABASE
# my.cnf holds [client] host, user and password. Keep it outside public_html with permissions 600.
set -euo pipefail
: "${DB_CNF:?Set DB_CNF}"
sums() { # Tables with their row count and checksum
  mysql --defaults-extra-file="$DB_CNF" -N -B "$1" -e "SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE' ORDER BY 1" | while read -r t; do
    echo "$t $(mysql --defaults-extra-file="$DB_CNF" -N -B "$1" -e "SELECT COUNT(*) FROM \`$t\`") $(mysql --defaults-extra-file="$DB_CNF" -N -B "$1" -e "CHECKSUM TABLE \`$t\`" | cut -f2)"; done; }
if [ "${1:-}" = --check ]; then
  copy=$2; test_db=$3
  (cd "$copy" && sha256sum -c SHA256SUMS)
  [ -z "$(sums "$test_db")" ] || { echo "The test database is not empty. Nothing was changed."; exit 1; }
  gunzip -c "$copy/database.sql.gz" | mysql --defaults-extra-file="$DB_CNF" "$test_db"
  diff <(sums "$test_db") "$copy/tables.txt" && echo "Database: restored and identical ($(wc -l < "$copy/tables.txt") tables)"
  folder=$(mktemp -d); trap 'rm -rf "$folder"' EXIT
  tar -xzf "$copy/files.tar.gz" -C "$folder"
  (cd "$folder" && find . -type f -print0 | sort -z | xargs -0 sha256sum) | diff - "$copy/files.txt" && echo "Files: restored and identical ($(wc -l < "$copy/files.txt") files)"
  exit
fi
site=$1; db=$2; copy="$3/$(date -u +%Y%m%d-%H%M%S)"; umask 077; mkdir -p "$copy"
(cd "$site" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$copy/files.txt"
tar -czf "$copy/files.tar.gz" -C "$site" .
sums "$db" > "$copy/tables.txt"
mysqldump --defaults-extra-file="$DB_CNF" --single-transaction --routines --triggers --no-tablespaces "$db" | gzip > "$copy/database.sql.gz"
gzip -t "$copy/database.sql.gz"; tar -tzf "$copy/files.tar.gz" >/dev/null
(cd "$copy" && sha256sum files.tar.gz files.txt database.sql.gz tables.txt > SHA256SUMS)
echo "$copy"
