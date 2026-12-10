<?php
declare(strict_types=1);

/*
 * Menyiapkan database saat container aplikasi dijalankan.
 *
 * Urutan:
 *   1. database/migrations/000_legacy_account_conversion.sql (sekali)
 *   2. database/schema.sql (diulang hanya jika isi file berubah)
 *   3. file lain di database/migrations/*.sql (sekali per file, urut nama)
 *   4. database/seed.sql (hanya jika tabel produk masih kosong)
 *
 * Riwayat disimpan di tabel schema_migrations. Skrip memakai advisory lock
 * sehingga beberapa replika yang start bersamaan tidak berjalan paralel.
 */

$root = dirname(__DIR__);

// Sudah tercakup oleh schema.sql, atau berupa data yang butuh langkah manual.
const SKIPPED_MIGRATIONS = [
    '20261204_order_status_steps.sql',
    '20261205_cookie_recipes.sql', // butuh bahan baku yang diisi admin lebih dulu
    '20261206_batch_inventory.sql',
    '20261206_batch_inventory_stock.sql',
];

function log_line(string $message): void
{
    fwrite(STDOUT, '[migrate] ' . $message . PHP_EOL);
}

function connect(array $config): PDO
{
    $dsn = sprintf('pgsql:host=%s;port=%d;dbname=%s', $config['host'], $config['port'], $config['name']);
    $lastError = '';
    for ($attempt = 1; $attempt <= 30; $attempt++) {
        try {
            return new PDO($dsn, $config['user'], $config['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        } catch (PDOException $error) {
            $lastError = $error->getMessage();
            log_line("database belum siap (percobaan $attempt/30)");
            sleep(2);
        }
    }
    throw new RuntimeException('Tidak dapat terhubung ke database: ' . $lastError);
}

function run_file(PDO $pdo, string $path): void
{
    try {
        $pdo->exec((string) file_get_contents($path));
    } catch (Throwable $error) {
        try {
            $pdo->exec('ROLLBACK');
        } catch (Throwable) {
        }
        throw $error;
    }
}

$config = (require $root . '/config/config.php')['database'];
$pdo = connect($config);

$pdo->exec('SELECT pg_advisory_lock(727001)');
try {
    $pdo->exec('CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )');

    $applied = array_flip($pdo->query('SELECT name FROM schema_migrations')->fetchAll(PDO::FETCH_COLUMN));
    $record = $pdo->prepare('INSERT INTO schema_migrations (name) VALUES (?) ON CONFLICT DO NOTHING');

    $steps = [];
    $legacy = $root . '/database/migrations/000_legacy_account_conversion.sql';
    if (is_file($legacy)) {
        $steps[] = ['000_legacy_account_conversion.sql', $legacy];
    }
    $schema = $root . '/database/schema.sql';
    $steps[] = ['schema.sql@' . substr(hash_file('sha256', $schema), 0, 16), $schema];

    $migrations = glob($root . '/database/migrations/*.sql') ?: [];
    sort($migrations);
    foreach ($migrations as $file) {
        $name = basename($file);
        if ($name === '000_legacy_account_conversion.sql' || in_array($name, SKIPPED_MIGRATIONS, true)) {
            continue;
        }
        $steps[] = [$name, $file];
    }

    foreach ($steps as [$name, $file]) {
        if (isset($applied[$name])) {
            continue;
        }
        log_line("menjalankan $name");
        run_file($pdo, $file);
        $record->execute([$name]);
    }

    $hasProducts = (int) $pdo->query('SELECT COUNT(*) FROM produk')->fetchColumn() > 0;
    if (!$hasProducts) {
        log_line('menjalankan seed.sql (tabel produk kosong)');
        run_file($pdo, $root . '/database/seed.sql');
    }

    log_line('selesai');
} finally {
    $pdo->exec('SELECT pg_advisory_unlock(727001)');
}
