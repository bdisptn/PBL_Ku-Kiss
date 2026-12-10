#!/bin/sh
# Menjalankan database/schema.sql, seed.sql, lalu database/migrations/*.sql secara berurutan.
# Setiap file hanya dijalankan sekali; riwayatnya dicatat di tabel schema_migrations.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"

if [ "${SKIP_DB_MIGRATIONS:-0}" = "1" ]; then
    echo "[migrate] SKIP_DB_MIGRATIONS=1, migrasi dilewati."
    exit 0
fi

# Akun pemilik tabel (migrasi) boleh berbeda dari akun aplikasi (DB_USER).
export PGHOST="${DB_HOST:-127.0.0.1}"
export PGPORT="${DB_PORT:-5432}"
export PGDATABASE="${DB_NAME:-${POSTGRES_DB:-Ku_Kiss}}"
export PGUSER="${MIGRATE_DB_USER:-${POSTGRES_USER:-${DB_USER:-}}}"
export PGPASSWORD="${MIGRATE_DB_PASSWORD:-${POSTGRES_PASSWORD:-${DB_PASSWORD:-}}}"
APP_USER="${DB_USER:-}"

PSQL="psql --no-psqlrc --quiet --set=ON_ERROR_STOP=1"

# Tunggu database siap (maks. ~60 detik).
i=0
until pg_isready -q; do
    i=$((i + 1))
    if [ "$i" -ge 30 ]; then
        echo "[migrate] Database $PGHOST:$PGPORT tidak merespons." >&2
        exit 1
    fi
    sleep 2
done

$PSQL -c "CREATE TABLE IF NOT EXISTS schema_migrations (
    filename TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)"

apply() {
    file="$1"
    name="${file#"$ROOT"/}"
    done_already="$(printf '%s\n' "SELECT 1 FROM schema_migrations WHERE filename = :'name'" | $PSQL -At -v name="$name")"
    if [ -n "$done_already" ]; then
        echo "[migrate] lewati  $name"
        return 0
    fi
    echo "[migrate] jalankan $name"
    if ! $PSQL -f "$file"; then
        # Migrasi resep butuh data bahan baku yang diisi admin lewat aplikasi.
        # Jika belum ada, jangan hentikan migrasi lain; dicoba lagi pada start berikutnya.
        case "$name" in
            *_cookie_recipes.sql)
                echo "[migrate] PERINGATAN: $name dilewati (bahan baku belum lengkap), akan dicoba lagi saat start berikutnya." >&2
                return 0
                ;;
        esac
        echo "[migrate] GAGAL: $name" >&2
        return 1
    fi
    printf '%s\n' "INSERT INTO schema_migrations (filename) VALUES (:'name')" | $PSQL -v name="$name"
}

apply "$ROOT/database/schema.sql"
apply "$ROOT/database/seed.sql"
for f in "$ROOT"/database/migrations/*.sql; do
    [ -e "$f" ] && apply "$f"
done

# Beri akun aplikasi hak akses ke tabel yang baru dibuat (jika role-nya ada).
if [ -n "$APP_USER" ]; then
    $PSQL -v app_user="$APP_USER" -v owner_user="$PGUSER" -v db="$PGDATABASE" <<'SQL'
SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user') AS role_ok \gset
\if :role_ok
GRANT CONNECT ON DATABASE :"db" TO :"app_user";
GRANT USAGE ON SCHEMA public TO :"app_user";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"app_user";
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO :"app_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_user" IN SCHEMA public
    GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO :"app_user";
\endif
SQL
fi

echo "[migrate] selesai."
