<?php
// Menyimpan perubahan data profil pelanggan.
function update_profile(array $user): never
{
    csrf_check();
    $data = $_POST ?: request_data();
    $name = valid_text($data['name'] ?? '', 'Nama', 100);
    if ($user['role'] === 'admin') {
        db()
            ->prepare('UPDATE pengguna SET nama = ? WHERE id_pengguna = ? AND role = \'admin\'')
            ->execute([$name, $user['id']]);
        $_SESSION['user'] = user_record((int) $user['id'], 'admin');
        json_response(['user' => $_SESSION['user'], 'message' => 'Profil berhasil disimpan.']);
    }
    $phone = valid_text($data['phone'] ?? '', 'Nomor handphone', 20, false);
    $photoPath = uploaded_image('photo', 'public/uploads/profiles');
    $existing = user_record((int) $user['id'], 'customer');
    $username = $existing['username'];
    if (array_key_exists('username', $data)) {
        $username = strtolower(valid_text($data['username'], 'Username', 50));
        if (!preg_match('/^[a-z0-9._-]+$/', $username)) {
            if ($photoPath) {
                remove_public_upload($photoPath);
            }
            throw new ApiException('Username hanya boleh berisi huruf, angka, titik, garis bawah, dan tanda hubung.', 422);
        }
        $usernameCheck = db()->prepare(
            'SELECT 1 FROM pengguna WHERE role = \'customer\' AND lower(username) = lower(?) AND id_pengguna <> ?',
        );
        $usernameCheck->execute([$username, $user['id']]);
        if ($usernameCheck->fetchColumn()) {
            if ($photoPath) {
                remove_public_upload($photoPath);
            }
            throw new ApiException('Username sudah digunakan. Pilih username lain.', 409);
        }
    }
    $nextPhoto = $photoPath ?? $existing['photo_path'];
    try {
        db()
            ->prepare(
                'UPDATE pengguna SET nama = ?, username = ?, no_telp = ?, foto = ?
         WHERE id_pengguna = ? AND role = \'customer\'',
            )
            ->execute([$name, $username, $phone, $nextPhoto, $user['id']]);
    } catch (Throwable $error) {
        if ($photoPath) {
            remove_public_upload($photoPath);
        }
        if ($error instanceof PDOException && $error->getCode() === '23505') {
            throw new ApiException('Username sudah digunakan. Pilih username lain.', 409);
        }
        throw $error;
    }
    if ($photoPath && $existing['photo_path'] !== $photoPath) {
        remove_public_upload($existing['photo_path']);
    }
    $_SESSION['user'] = user_record((int) $user['id'], 'customer');
    json_response(['user' => $_SESSION['user'], 'message' => 'Profil berhasil disimpan.']);
}

// Memeriksa password saat ini sebelum menyimpan hash password yang baru.
function change_password(array $user): never
{
    csrf_check();
    $data = request_data();
    $current = $data['current_password'] ?? '';
    $next = $data['new_password'] ?? '';
    if (
        !is_string($current) ||
        !is_string($next) ||
        strlen($current) > 200 ||
        strlen($next) < 10 ||
        strlen($next) > 200
    ) {
        json_response(['error' => 'Password baru harus terdiri dari 10 sampai 200 karakter.'], 422);
    }
    $stmt = db()->prepare('SELECT password FROM pengguna WHERE id_pengguna = ? AND role = ?');
    $stmt->execute([$user['id'], $user['role']]);
    $hash = $stmt->fetchColumn();
    if (!$hash || !password_verify($current, $hash)) {
        json_response(['error' => 'Password saat ini tidak sesuai.'], 422);
    }
    db()
        ->prepare('UPDATE pengguna SET password = ? WHERE id_pengguna = ? AND role = ?')
        ->execute([password_hash($next, PASSWORD_DEFAULT), $user['id'], $user['role']]);
    session_regenerate_id(true);
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    json_response(['csrf' => $_SESSION['csrf'], 'message' => 'Password berhasil diperbarui.']);
}

// Menghapus foto profil pelanggan dan membersihkan file lama bila ada.
function delete_profile_photo(array $user): never
{
    csrf_check();
    if ($user['role'] !== 'customer') {
        json_response(['error' => 'Foto profil hanya tersedia untuk akun pelanggan.'], 403);
    }
    $existing = user_record((int) $user['id'], 'customer');
    db()
        ->prepare('UPDATE pengguna SET foto = NULL WHERE id_pengguna = ? AND role = \'customer\'')
        ->execute([$user['id']]);
    remove_public_upload($existing['photo_path']);
    $_SESSION['user'] = user_record((int) $user['id'], 'customer');
    json_response(['user' => $_SESSION['user'], 'message' => 'Foto profil berhasil dihapus.']);
}
