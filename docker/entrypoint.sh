#!/bin/sh
set -eu

# Siapkan database sebelum Apache berjalan. Set RUN_MIGRATIONS=0 untuk melewati.
if [ "${RUN_MIGRATIONS:-1}" = "1" ]; then
    php /var/www/html/scripts/migrate.php || echo "[migrate] GAGAL; aplikasi tetap dijalankan, periksa log di atas" >&2
fi

exec docker-php-entrypoint "$@"
