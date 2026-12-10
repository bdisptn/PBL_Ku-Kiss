#!/bin/sh
set -eu

# Simpan upload di volume (default /data) supaya tidak hilang saat deploy.
# Jika direktori volume tidak ada, upload tetap memakai disk container.
APP_DIR=/var/www/html
DATA_DIR="${UPLOADS_DIR:-/data}"
if [ -d "$DATA_DIR" ]; then
    for target in public/uploads storage/evidence storage/feedback storage/payments; do
        persistent="$DATA_DIR/$target"
        mkdir -p "$persistent"
        if [ ! -L "$APP_DIR/$target" ]; then
            rm -rf "$APP_DIR/$target"
            ln -s "$persistent" "$APP_DIR/$target"
        fi
    done
    mkdir -p "$DATA_DIR/public/uploads/products" "$DATA_DIR/public/uploads/profiles"
    chown -R www-data:www-data "$DATA_DIR"
    find "$DATA_DIR" -type d -exec chmod 0750 {} \;
fi

# Siapkan database sebelum Apache berjalan. Set RUN_MIGRATIONS=0 untuk melewati.
if [ "${RUN_MIGRATIONS:-1}" = "1" ]; then
    php /var/www/html/scripts/migrate.php || echo "[migrate] GAGAL; aplikasi tetap dijalankan, periksa log di atas" >&2
fi

# Pastikan hanya satu MPM (prefork) yang aktif saat runtime, lalu cetak status untuk diagnosis.
for f in /etc/apache2/mods-enabled/mpm_*; do
    case "$f" in
        */mpm_prefork.*) ;;
        *) [ -e "$f" ] || [ -L "$f" ] && rm -f "$f" ;;
    esac
done
[ -e /etc/apache2/mods-enabled/mpm_prefork.load ] || a2enmod mpm_prefork >/dev/null 2>&1 || true
echo "[apache] mods-enabled MPM: $(ls /etc/apache2/mods-enabled | grep -i mpm | tr '\n' ' ')" >&2
echo "[apache] loaded MPM: $(apache2ctl -M 2>/dev/null | grep -i mpm | tr '\n' ' ')" >&2
grep -rIl "LoadModule mpm_" /etc/apache2 2>/dev/null | sed 's/^/[apache] LoadModule mpm in: /' >&2 || true

exec docker-php-entrypoint "$@"
