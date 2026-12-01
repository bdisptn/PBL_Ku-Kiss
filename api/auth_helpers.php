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
