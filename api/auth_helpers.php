<?php
// Menyimpan riwayat percobaan masuk untuk membantu membatasi penyalahgunaan login.
function record_login_attempt(string $identifier, bool $successful): void
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    if (!filter_var($ip, FILTER_VALIDATE_IP)) {
        $ip = 'unknown';
    }

    $stmt = db()->prepare('INSERT INTO login_percobaan (identifier, ip, berhasil) VALUES (?, ?, ?)');
    $stmt->bindValue(1, $identifier, PDO::PARAM_STR);
    $stmt->bindValue(2, $ip, PDO::PARAM_STR);
    $stmt->bindValue(3, $successful, PDO::PARAM_BOOL);
    $stmt->execute();
}

function validated_recovery_pin(mixed $value): string
{
    if (!is_string($value) || !preg_match('/^[0-9]{6}$/D', $value)) {
        json_response(['error' => 'PIN pemulihan harus terdiri dari tepat 6 digit angka.'], 422);
    }
    return $value;
}

function lock_pin_recovery_attempts(string $username, string $ip): void
{
    foreach (['pin-recovery:account:' . $username, 'pin-recovery:ip:' . $ip] as $lockKey) {
        db()->prepare('SELECT pg_advisory_xact_lock(hashtext(?))')->execute([$lockKey]);
    }
}

function pin_recovery_ip(): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    return filter_var($ip, FILTER_VALIDATE_IP) ? $ip : 'unknown';
}

function pin_recovery_attempts_exceeded(string $username, string $ip): bool
{
    $stmt = db()->prepare(
        'SELECT COUNT(*) FROM percobaan_pin_pemulihan
         WHERE berhasil = FALSE
           AND waktu > CURRENT_TIMESTAMP - INTERVAL \'15 minutes\'
           AND (lower(username) = ? OR ip = ?)',
    );
    $stmt->execute([$username, $ip]);
    return (int) $stmt->fetchColumn() >= 5;
}

function record_pin_recovery_attempt(string $username, string $ip, bool $successful): void
{
    $stmt = db()->prepare('INSERT INTO percobaan_pin_pemulihan (username, ip, berhasil) VALUES (?, ?, ?)');
    $stmt->bindValue(1, $username, PDO::PARAM_STR);
    $stmt->bindValue(2, $ip, PDO::PARAM_STR);
    $stmt->bindValue(3, $successful, PDO::PARAM_BOOL);
    $stmt->execute();
}
