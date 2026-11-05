<?php

function upload_gambar_produk(array $file): array
{
    $max_size = 5 * 1024 * 1024;
    $allowed_types = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        return ['ok' => false, 'nama_file' => '', 'pesan' => 'Unggahan gambar gagal.'];
    }

    if (($file['size'] ?? 0) > $max_size) {
        return ['ok' => false, 'nama_file' => '', 'pesan' => 'Ukuran gambar maksimal 5 MB.'];
    }

    $tmp_name = $file['tmp_name'] ?? '';
    if (!is_string($tmp_name) || !is_uploaded_file($tmp_name)) {
        return ['ok' => false, 'nama_file' => '', 'pesan' => 'File gambar tidak valid.'];
    }

    $file_info = new finfo(FILEINFO_MIME_TYPE);
    $mime_type = $file_info->file($tmp_name);
    if (!is_string($mime_type) || !isset($allowed_types[$mime_type])) {
        return ['ok' => false, 'nama_file' => '', 'pesan' => 'Format gambar harus JPG, PNG, atau WebP.'];
    }

    $upload_dir = __DIR__ . '/../public/uploads/products';
    if (!is_dir($upload_dir) && !mkdir($upload_dir, 0755, true) && !is_dir($upload_dir)) {
        return ['ok' => false, 'nama_file' => '', 'pesan' => 'Folder unggahan tidak dapat dibuat.'];
    }

    $file_name = bin2hex(random_bytes(16)) . '.' . $allowed_types[$mime_type];
    if (!move_uploaded_file($tmp_name, $upload_dir . DIRECTORY_SEPARATOR . $file_name)) {
        return ['ok' => false, 'nama_file' => '', 'pesan' => 'Gambar tidak dapat disimpan.'];
    }

    return ['ok' => true, 'nama_file' => $file_name, 'pesan' => ''];
}
