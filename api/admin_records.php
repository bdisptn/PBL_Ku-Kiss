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

// Mengubah ketersediaan produk tanpa menghapus data atau riwayat pesanan.
function set_product_availability(): never
{
    csrf_check();
    $data = request_data();
    $id = positive_int($data['id'] ?? null, 'ID produk');
    $active = $data['active'] ?? null;
    if ($id < 1 || !is_bool($active)) {
        json_response(['error' => 'Status ketersediaan produk tidak valid.'], 422);
    }

    $stmt = db()->prepare('UPDATE produk SET aktif = ? WHERE id_produk = ?');
    $stmt->bindValue(1, $active, PDO::PARAM_BOOL);
    $stmt->bindValue(2, $id, PDO::PARAM_INT);
    $stmt->execute();
    if ($stmt->rowCount() < 1) {
        $exists = db()->prepare('SELECT 1 FROM produk WHERE id_produk = ?');
        $exists->execute([$id]);
        if (!$exists->fetchColumn()) {
            throw new ApiException('Produk tidak ditemukan.', 404);
        }
    }
    json_response([
        'message' => $active ? 'Produk ditampilkan pada katalog.' : 'Produk disembunyikan dari katalog.',
    ]);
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

// Menyimpan pengeluaran dengan kuantitas dan satuan yang sesuai dengan bahan baku.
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
    $unit = $data['unit'] ?? null;
    if (!is_string($unit) || !in_array($unit, ['gram', 'pcs', 'ml'], true)) {
        json_response(['error' => 'Pilih satuan bahan baku yang valid.'], 422);
    }
    $quantityValue = $data['quantity'] ?? null;
    if (!is_int($quantityValue) && !is_float($quantityValue) && !is_string($quantityValue)) {
        json_response(['error' => 'Jumlah bahan tidak valid.'], 422);
    }
    $quantityString = trim((string) $quantityValue);
    if (!preg_match('/^[0-9]{1,10}(?:\.[0-9]{1,2})?$/D', $quantityString)) {
        json_response(['error' => 'Jumlah bahan harus lebih dari nol dan maksimal dua angka desimal.'], 422);
    }
    $quantity = (float) $quantityString;
    if (!is_finite($quantity) || $quantity <= 0 || ($unit === 'pcs' && floor($quantity) !== $quantity)) {
        json_response(['error' => 'Jumlah pcs harus bilangan bulat dan semua jumlah harus lebih dari nol.'], 422);
    }
    $amount = positive_int($data['amount'] ?? null, 'Jumlah');
    if ($amount < 1) {
        json_response(['error' => 'Jumlah pengeluaran harus lebih dari nol.'], 422);
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $ingredientStmt = $pdo->prepare(
            'SELECT nama_bahan AS name, satuan AS unit FROM bahan_baku WHERE id_bahan = ? FOR UPDATE',
        );
        $ingredientStmt->execute([$ingredientId]);
        $ingredient = $ingredientStmt->fetch();
        if (!$ingredient) {
            throw new ApiException('Bahan baku tidak ditemukan.', 404);
        }
        if ($ingredient['unit'] !== null && $ingredient['unit'] !== $unit) {
            throw new ApiException('Satuan pengeluaran harus sama dengan satuan pada bahan baku.', 409);
        }
        if ($ingredient['unit'] === null) {
            $pdo->prepare('UPDATE bahan_baku SET satuan = ? WHERE id_bahan = ?')->execute([$unit, $ingredientId]);
            $pdo->prepare(
                'UPDATE pengeluaran SET satuan_bahan = ? WHERE id_bahan = ? AND satuan_bahan IS NULL',
            )->execute([$unit, $ingredientId]);
        }

        if ($id > 0) {
            $existingStmt = $pdo->prepare(
                'SELECT id_bahan AS ingredient_id, satuan_bahan AS unit
                 FROM pengeluaran WHERE id_pengeluaran = ? FOR UPDATE',
            );
            $existingStmt->execute([$id]);
            $existing = $existingStmt->fetch();
            if (!$existing) {
                throw new ApiException('Catatan pengeluaran tidak ditemukan.', 404);
            }
            if ($existing['ingredient_id'] !== null && (int) $existing['ingredient_id'] !== $ingredientId) {
                throw new ApiException('Bahan baku pada catatan pengeluaran tidak dapat diganti.', 409);
            }
            if ($existing['unit'] !== null && $existing['unit'] !== $unit) {
                throw new ApiException('Satuan catatan lama tidak sesuai dengan satuan bahan baku.', 409);
            }
            $stmt = $pdo->prepare(
                'UPDATE pengeluaran
                 SET id_bahan = ?, tanggal_pengeluaran = ?, keterangan = ?, total_pengeluaran = ?,
                     jumlah_bahan = ?, satuan_bahan = ?
                 WHERE id_pengeluaran = ?',
            );
            $stmt->execute([$ingredientId, $date, $ingredient['name'], $amount, $quantityString, $unit, $id]);
            $expenseId = $id;
        } else {
            $batchStmt = $pdo->query(
                "SELECT id_batch FROM batch_po
                 WHERE status_batch = 'dibuka'
                   AND tanggal_buka <= CURRENT_DATE
                   AND tanggal_tutup >= CURRENT_DATE
                 ORDER BY tanggal_buka DESC, id_batch DESC
                 LIMIT 1 FOR UPDATE",
            );
            $batchId = $batchStmt->fetchColumn();
            $batchId = $batchId === false ? null : (int) $batchId;
            $stmt = $pdo->prepare(
                'INSERT INTO pengeluaran
                    (id_batch, id_bahan, tanggal_pengeluaran, keterangan, total_pengeluaran, jumlah_bahan, satuan_bahan)
                 VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id_pengeluaran',
            );
            $stmt->bindValue(1, $batchId, $batchId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
            $stmt->bindValue(2, $ingredientId, PDO::PARAM_INT);
            $stmt->bindValue(3, $date, PDO::PARAM_STR);
            $stmt->bindValue(4, $ingredient['name'], PDO::PARAM_STR);
            $stmt->bindValue(5, $amount, PDO::PARAM_INT);
            $stmt->bindValue(6, $quantityString, PDO::PARAM_STR);
            $stmt->bindValue(7, $unit, PDO::PARAM_STR);
            $stmt->execute();
            $expenseId = (int) $stmt->fetchColumn();
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
    json_response([
        'expense_id' => $expenseId,
        'message' => $id > 0 ? 'Pengeluaran berhasil diperbarui.' : 'Pengeluaran berhasil disimpan.',
    ]);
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

// Menambah/mengubah bahan baku tanpa mengubah satuan yang sudah dipakai.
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
    $unit = $data['unit'] ?? null;
    if (!is_string($unit) || !in_array($unit, ['gram', 'pcs', 'ml'], true)) {
        json_response(['error' => 'Satuan bahan baku tidak valid.'], 422);
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        if ($id > 0) {
            $existingStmt = $pdo->prepare('SELECT satuan AS unit FROM bahan_baku WHERE id_bahan = ? FOR UPDATE');
            $existingStmt->execute([$id]);
            $existing = $existingStmt->fetch();
            if (!$existing) {
                throw new ApiException('Bahan baku tidak ditemukan.', 404);
            }
            if ($existing['unit'] !== null && $existing['unit'] !== $unit) {
                $hasExpenses = $pdo->prepare('SELECT 1 FROM pengeluaran WHERE id_bahan = ? LIMIT 1');
                $hasExpenses->execute([$id]);
                if ($hasExpenses->fetchColumn()) {
                    throw new ApiException('Satuan tidak dapat diubah setelah bahan memiliki catatan pengeluaran.', 409);
                }
            }
            $historyStmt = $pdo->prepare(
                'SELECT satuan_bahan AS unit FROM pengeluaran WHERE id_bahan = ? AND satuan_bahan IS NOT NULL',
            );
            $historyStmt->execute([$id]);
            foreach ($historyStmt->fetchAll(PDO::FETCH_COLUMN) as $historicalUnit) {
                if ($historicalUnit !== $unit) {
                    throw new ApiException('Satuan tidak dapat diubah karena riwayat pengeluaran sudah menggunakan satuan lain.', 409);
                }
            }
            $stmt = $pdo->prepare(
                'UPDATE bahan_baku SET nama_bahan = ?, tersedia = ?, satuan = ? WHERE id_bahan = ?',
            );
            $stmt->bindValue(1, $name, PDO::PARAM_STR);
            $stmt->bindValue(2, $available, PDO::PARAM_BOOL);
            $stmt->bindValue(3, $unit, PDO::PARAM_STR);
            $stmt->bindValue(4, $id, PDO::PARAM_INT);
            $stmt->execute();
            $pdo->prepare(
                'UPDATE pengeluaran SET satuan_bahan = ? WHERE id_bahan = ? AND satuan_bahan IS NULL',
            )->execute([$unit, $id]);
        } else {
            $stmt = $pdo->prepare('INSERT INTO bahan_baku (nama_bahan, tersedia, satuan) VALUES (?, ?, ?)');
            $stmt->bindValue(1, $name, PDO::PARAM_STR);
            $stmt->bindValue(2, $available, PDO::PARAM_BOOL);
            $stmt->bindValue(3, $unit, PDO::PARAM_STR);
            $stmt->execute();
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
    json_response(['message' => 'Bahan baku berhasil disimpan.']);
}
