<?php
// Menambah atau memperbarui produk beserta gambar dan kategorinya.
function save_product(): never
{
    csrf_check();
    $id = positive_int($_POST['id'] ?? 0, 'ID produk');
    $code = valid_text($_POST['code'] ?? '', 'Kode produk', 30);
    $name = valid_text($_POST['name'] ?? '', 'Nama produk', 100);
    $description = valid_text($_POST['description'] ?? '', 'Deskripsi', 2000, false);
    $price = positive_int($_POST['price'] ?? null, 'Harga');
    $categoryId = positive_int($_POST['category_id'] ?? null, 'Kategori');
    if ($price < 1 || $categoryId < 1) {
        json_response(['error' => 'Harga dan kategori harus diisi dengan benar.'], 422);
    }

    $pdo = db();
    $existing = null;
    if ($id > 0) {
        $stmt = $pdo->prepare('SELECT gambar AS image_path FROM produk WHERE id_produk = ?');
        $stmt->execute([$id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            json_response(['error' => 'Produk tidak ditemukan.'], 404);
        }
    }
    $imagePath = uploaded_image('image', 'public/uploads/products') ?? ($existing['image_path'] ?? null);
    try {
        if ($id > 0) {
            $stmt = $pdo->prepare(
                'UPDATE produk SET kode_produk = ?, nama_produk = ?, deskripsi = ?, harga = ?,
                           id_kategori = ?, gambar = ? WHERE id_produk = ?',
            );
            $stmt->execute([$code, $name, $description, $price, $categoryId, $imagePath, $id]);
        } else {
            $stmt = $pdo->prepare(
                'INSERT INTO produk (kode_produk, nama_produk, deskripsi, harga, id_kategori, gambar)
         VALUES (?, ?, ?, ?, ?, ?)',
            );
            $stmt->execute([$code, $name, $description, $price, $categoryId, $imagePath]);
        }
    } catch (Throwable $error) {
        if ($imagePath && $imagePath !== ($existing['image_path'] ?? null)) {
            remove_public_upload($imagePath);
        }
        throw $error;
    }
    if ($existing && $imagePath !== $existing['image_path']) {
        remove_public_upload($existing['image_path']);
    }
    json_response(['message' => 'Produk berhasil disimpan.']);
}

// Menyimpan kategori produk baru atau perubahan nama kategori.
function save_category(): never
{
    csrf_check();
    $data = request_data();
    $id = positive_int($data['id'] ?? 0, 'ID kategori');
    $name = valid_text($data['name'] ?? '', 'Nama kategori', 100);
    $code = strtoupper(valid_text($data['code'] ?? '', 'Kode kategori', 20));
    if ($id > 0) {
        $stmt = db()->prepare('UPDATE kategori SET kode_kategori = ?, nama_kategori = ? WHERE id_kategori = ?');
        $stmt->execute([$code, $name, $id]);
    } else {
        $stmt = db()->prepare('INSERT INTO kategori (kode_kategori, nama_kategori) VALUES (?, ?)');
        $stmt->execute([$code, $name]);
    }
    json_response(['message' => 'Kategori berhasil disimpan.']);
}

// Mencatat pengeluaran pada batch aktif dan bahan baku terdaftar.
function save_expense(): never
{
    csrf_check();
    $data = request_data();
    $id = positive_int($data['id'] ?? 0, 'ID pengeluaran');
    $date = valid_text($data['expense_date'] ?? '', 'Tanggal', 10);
    $parsed = DateTime::createFromFormat('!Y-m-d', $date);
    if (!$parsed || $parsed->format('Y-m-d') !== $date) {
        json_response(['error' => 'Tanggal pengeluaran tidak valid.'], 422);
    }
    $ingredientId = positive_int($data['ingredient_id'] ?? null, 'Bahan baku');
    if ($ingredientId < 1) {
        json_response(['error' => 'Pilih bahan baku yang terdaftar.'], 422);
    }
    $ingredientStmt = db()->prepare('SELECT nama_bahan FROM bahan_baku WHERE id_bahan = ?');
    $ingredientStmt->execute([$ingredientId]);
    $description = $ingredientStmt->fetchColumn();
    if (!is_string($description)) {
        throw new ApiException('Bahan baku tidak ditemukan.', 404);
    }
    $amount = positive_int($data['amount'] ?? null, 'Jumlah');
    if ($amount < 1) {
        json_response(['error' => 'Jumlah pengeluaran harus lebih dari nol.'], 422);
    }
    if ($id > 0) {
        $stmt = db()->prepare(
            'UPDATE pengeluaran SET id_bahan = ?, tanggal_pengeluaran = ?, keterangan = ?, total_pengeluaran = ?
       WHERE id_pengeluaran = ?',
        );
        $stmt->execute([$ingredientId, $date, $description, $amount, $id]);
        if ($stmt->rowCount() < 1) {
            $exists = db()->prepare('SELECT 1 FROM pengeluaran WHERE id_pengeluaran = ?');
            $exists->execute([$id]);
            if (!$exists->fetchColumn()) {
                throw new ApiException('Catatan pengeluaran tidak ditemukan.', 404);
            }
        }
    } else {
        $batchId = db()
            ->query(
                "SELECT id_batch FROM batch_po ORDER BY
         CASE status_batch WHEN 'dibuka' THEN 0 ELSE 1 END,
         tanggal_buka DESC, id_batch DESC LIMIT 1",
            )
            ->fetchColumn();
        if (!$batchId) {
            json_response(['error' => 'Buat batch PO terlebih dahulu sebelum mencatat pengeluaran.'], 409);
        }
        $stmt = db()->prepare(
            'INSERT INTO pengeluaran (id_batch, id_bahan, tanggal_pengeluaran, keterangan, total_pengeluaran)
       VALUES (?, ?, ?, ?, ?)',
        );
        $stmt->execute([$batchId, $ingredientId, $date, $description, $amount]);
    }
    json_response(['message' => 'Pengeluaran berhasil disimpan.']);
}

// Menghapus data admin berdasarkan jenis sumber daya yang diizinkan.
function delete_record(string $resource): never
{
    csrf_check();
    $data = request_data();
    $id = positive_int($data['id'] ?? null, 'ID');
    if ($id < 1) {
        json_response(['error' => 'ID tidak valid.'], 422);
    }
    $table = match ($resource) {
        'product' => ['produk', 'id_produk'],
        'category' => ['kategori', 'id_kategori'],
        'expense' => ['pengeluaran', 'id_pengeluaran'],
        'ingredient' => ['bahan_baku', 'id_bahan'],
        default => json_response(['error' => 'Aksi tidak ditemukan.'], 404),
    };
    [$tableName, $idColumn] = $table;
    $stmt = db()->prepare("DELETE FROM $tableName WHERE $idColumn = ?");
    $stmt->execute([$id]);
    if ($stmt->rowCount() < 1) {
        json_response(['error' => 'Data tidak ditemukan.'], 404);
    }
    json_response(['message' => 'Data berhasil dihapus.']);
}

// Menambah/mengubah nama dan ketersediaan bahan baku.
function save_ingredient(): never
{
    csrf_check();
    $data = request_data();
    $id = positive_int($data['id'] ?? 0, 'ID bahan baku');
    $name = valid_text($data['name'] ?? '', 'Nama bahan baku', 100);
    $available = $data['available'] ?? null;
    if (!is_bool($available)) {
        json_response(['error' => 'Status ketersediaan bahan baku tidak valid.'], 422);
    }

    if ($id > 0) {
        $stmt = db()->prepare('UPDATE bahan_baku SET nama_bahan = ?, tersedia = ? WHERE id_bahan = ?');
        $stmt->bindValue(1, $name, PDO::PARAM_STR);
        $stmt->bindValue(2, $available, PDO::PARAM_BOOL);
        $stmt->bindValue(3, $id, PDO::PARAM_INT);
        $stmt->execute();
        if ($stmt->rowCount() < 1) {
            $exists = db()->prepare('SELECT 1 FROM bahan_baku WHERE id_bahan = ?');
            $exists->execute([$id]);
            if (!$exists->fetchColumn()) {
                throw new ApiException('Bahan baku tidak ditemukan.', 404);
            }
        }
    } else {
        $stmt = db()->prepare('INSERT INTO bahan_baku (nama_bahan, tersedia) VALUES (?, ?)');
        $stmt->bindValue(1, $name, PDO::PARAM_STR);
        $stmt->bindValue(2, $available, PDO::PARAM_BOOL);
        $stmt->execute();
    }
    json_response(['message' => 'Bahan baku berhasil disimpan.']);
}
