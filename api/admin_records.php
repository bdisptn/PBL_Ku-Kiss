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

// Mengunci batch dan memastikan pengeluaran masih berada dalam masa pengerjaan.
function lock_active_expense_batch(PDO $pdo, int $batchId): void
{
    $stmt = $pdo->prepare(
        "SELECT 1 FROM batch_po
         WHERE id_batch = ? AND status_batch IN ('dibuka', 'ditutup', 'diproduksi')
         FOR UPDATE",
    );
    $stmt->execute([$batchId]);
    if (!$stmt->fetchColumn()) {
        throw new ApiException('Pengeluaran hanya dapat dicatat selama batch PO belum selesai.', 409);
    }
}

function lock_latest_expense_batch(PDO $pdo): void
{
    $stmt = $pdo->query(
        'SELECT status_batch FROM batch_po
         ORDER BY tanggal_buka DESC, id_batch DESC
         LIMIT 1 FOR UPDATE',
    );
    if ($stmt->fetchColumn() === 'selesai') {
        throw new ApiException('Pengeluaran baru tidak dapat dicatat karena batch PO terbaru sudah selesai.', 409);
    }
}

// Menyimpan biaya bahan baku maupun pengeluaran operasional lainnya.
function save_expense(): never
{
    csrf_check();
    $data = request_data();
    $id = positive_int($data['id'] ?? 0, 'ID pengeluaran');
    $type = $data['type'] ?? null;
    $allowedTypes = ['Operasional', 'Tenaga Kerja', 'Bahan Baku', 'Dana Darurat'];
    if (!is_string($type) || !in_array($type, $allowedTypes, true)) {
        json_response(['error' => 'Pilih jenis pengeluaran yang valid.'], 422);
    }
    $date = valid_text($data['expense_date'] ?? '', 'Tanggal', 10);
    $parsed = DateTime::createFromFormat('!Y-m-d', $date);
    if (!$parsed || $parsed->format('Y-m-d') !== $date) {
        json_response(['error' => 'Tanggal pengeluaran tidak valid.'], 422);
    }
    $amount = positive_int($data['amount'] ?? null, 'Jumlah');
    if ($amount < 1) {
        json_response(['error' => 'Jumlah pengeluaran harus lebih dari nol.'], 422);
    }

    $ingredientId = null;
    $quantityString = null;
    $unit = null;
    $description = '';
    if ($type === 'Bahan Baku') {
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
        if (!preg_match('/^[0-9]{1,10}(?:\.[0-9]{1,4})?$/D', $quantityString)) {
            json_response(['error' => 'Jumlah bahan harus lebih dari nol dan maksimal empat angka desimal.'], 422);
        }
        $quantity = (float) $quantityString;
        if (!is_finite($quantity) || $quantity <= 0 || ($unit === 'pcs' && floor($quantity) !== $quantity)) {
            json_response(['error' => 'Jumlah pcs harus bilangan bulat dan semua jumlah harus lebih dari nol.'], 422);
        }
    } else {
        $description = valid_text($data['description'] ?? '', 'Keterangan pengeluaran', 150);
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $batchId = null;
        if ($id < 1) {
            $batchId = positive_int($data['batch_id'] ?? null, 'Batch PO');
            if ($batchId < 1) {
                throw new ApiException('Pilih batch PO yang belum selesai untuk mencatat pengeluaran.', 409);
            }
            lock_latest_expense_batch($pdo);
            lock_active_expense_batch($pdo, $batchId);
        }

        $ingredient = null;
        if ($type === 'Bahan Baku') {
            $ingredientStmt = $pdo->prepare(
                'SELECT nama_bahan AS name, satuan AS unit, jumlah_stok AS stock
                 FROM bahan_baku WHERE id_bahan = ? FOR UPDATE',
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
            $description = $ingredient['name'];
        }

        if ($id > 0) {
            $existingStmt = $pdo->prepare(
                'SELECT id_batch AS batch_id, id_bahan AS ingredient_id, satuan_bahan AS unit,
                        jenis_pengeluaran AS type, jumlah_bahan AS quantity,
                        id_pesanan AS order_id,
                        CASE WHEN is_belanja_rekap IS TRUE THEN 1 ELSE 0 END AS batch_purchase
                 FROM pengeluaran WHERE id_pengeluaran = ? FOR UPDATE',
            );
            $existingStmt->execute([$id]);
            $existing = $existingStmt->fetch();
            if (!$existing) {
                throw new ApiException('Catatan pengeluaran tidak ditemukan.', 404);
            }
            if ((int) $existing['batch_purchase'] === 1) {
                throw new ApiException('Catatan yang dibuat dari rekap belanja tidak dapat diedit.', 409);
            }
            if ($existing['type'] === 'Refund' || $existing['order_id'] !== null) {
                throw new ApiException('Catatan refund dibuat otomatis dan tidak dapat diedit.', 409);
            }
            if ($existing['batch_id'] === null) {
                throw new ApiException('Catatan tanpa batch PO tidak dapat diedit.', 409);
            }
            lock_active_expense_batch($pdo, (int) $existing['batch_id']);
            if ($existing['type'] !== $type) {
                throw new ApiException('Jenis pengeluaran yang sudah dicatat tidak dapat diubah.', 409);
            }
            if ($type === 'Bahan Baku') {
                if ($existing['ingredient_id'] !== null && (int) $existing['ingredient_id'] !== $ingredientId) {
                    throw new ApiException('Bahan baku pada catatan pengeluaran tidak dapat diganti.', 409);
                }
                if ($existing['unit'] !== null && $existing['unit'] !== $unit) {
                    throw new ApiException('Satuan catatan lama tidak sesuai dengan satuan bahan baku.', 409);
                }
            }
            $stmt = $pdo->prepare(
                'UPDATE pengeluaran
                 SET id_bahan = ?, jenis_pengeluaran = ?, tanggal_pengeluaran = ?, keterangan = ?,
                     total_pengeluaran = ?, jumlah_bahan = ?, satuan_bahan = ?
                 WHERE id_pengeluaran = ?',
            );
            $stmt->execute([$ingredientId, $type, $date, $description, $amount, $quantityString, $unit, $id]);
            $expenseId = $id;
            $stockDelta = $type === 'Bahan Baku'
                ? $quantity - (
                    (int) $existing['ingredient_id'] === $ingredientId
                        ? (float) ($existing['quantity'] ?? 0)
                        : 0
                )
                : 0;
        } else {
            $stmt = $pdo->prepare(
                'INSERT INTO pengeluaran
                    (id_batch, id_bahan, jenis_pengeluaran, tanggal_pengeluaran, keterangan,
                     total_pengeluaran, jumlah_bahan, satuan_bahan)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id_pengeluaran',
            );
            $stmt->bindValue(1, $batchId, $batchId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
            $stmt->bindValue(2, $ingredientId, $ingredientId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
            $stmt->bindValue(3, $type, PDO::PARAM_STR);
            $stmt->bindValue(4, $date, PDO::PARAM_STR);
            $stmt->bindValue(5, $description, PDO::PARAM_STR);
            $stmt->bindValue(6, $amount, PDO::PARAM_INT);
            $stmt->bindValue(7, $quantityString, $quantityString === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
            $stmt->bindValue(8, $unit, $unit === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
            $stmt->execute();
            $expenseId = (int) $stmt->fetchColumn();
            $stockDelta = $type === 'Bahan Baku' ? $quantity : 0;
        }

        if ($type === 'Bahan Baku' && $stockDelta !== 0.0) {
            $updatedStock = (float) $ingredient['stock'] + $stockDelta;
            if ($updatedStock < -0.00000001 || !is_finite($updatedStock)) {
                throw new ApiException('Stok bahan tidak mencukupi untuk perubahan catatan pengeluaran ini.', 409);
            }
            $pdo->prepare(
                'UPDATE bahan_baku SET jumlah_stok = ?, tersedia = ? WHERE id_bahan = ?',
            )->execute([
                number_format(max(0, $updatedStock), 4, '.', ''),
                $updatedStock > 0,
                $ingredientId,
            ]);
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
    if ($resource === 'expense') {
        $batchPurchase = db()->prepare(
            'SELECT 1 FROM pengeluaran WHERE id_pengeluaran = ? AND is_belanja_rekap IS TRUE',
        );
        $batchPurchase->execute([$id]);
        if ($batchPurchase->fetchColumn()) {
            throw new ApiException('Catatan hasil Belanja sekarang tidak dapat dihapus.', 409);
        }
        $refundExpense = db()->prepare(
            "SELECT 1 FROM pengeluaran
             WHERE id_pengeluaran = ? AND (jenis_pengeluaran = 'Refund' OR id_pesanan IS NOT NULL)",
        );
        $refundExpense->execute([$id]);
        if ($refundExpense->fetchColumn()) {
            throw new ApiException('Catatan refund dibuat otomatis dan tidak dapat dihapus.', 409);
        }
    }
    if ($resource === 'ingredient') {
        $recipeUsage = db()->prepare('SELECT 1 FROM detail_resep WHERE id_bahan = ? LIMIT 1');
        $recipeUsage->execute([$id]);
        if ($recipeUsage->fetchColumn()) {
            throw new ApiException('Bahan baku masih digunakan dalam resep. Hapus atau ubah resep terlebih dahulu.', 409);
        }
    }
    [$tableName, $idColumn] = $table;
    if ($resource === 'expense') {
        $pdo = db();
        $pdo->beginTransaction();
        try {
            $expenseStmt = $pdo->prepare(
                'SELECT id_bahan AS ingredient_id, jumlah_bahan AS quantity,
                        jenis_pengeluaran AS type, id_pesanan AS order_id
                 FROM pengeluaran WHERE id_pengeluaran = ? FOR UPDATE',
            );
            $expenseStmt->execute([$id]);
            $expense = $expenseStmt->fetch();
            if (!$expense) {
                throw new ApiException('Data tidak ditemukan.', 404);
            }
            if ($expense['type'] === 'Refund' || $expense['order_id'] !== null) {
                throw new ApiException('Catatan refund dibuat otomatis dan tidak dapat dihapus.', 409);
            }
            if ($expense['ingredient_id'] !== null && $expense['quantity'] !== null) {
                $ingredientStmt = $pdo->prepare(
                    'SELECT jumlah_stok AS stock FROM bahan_baku WHERE id_bahan = ? FOR UPDATE',
                );
                $ingredientStmt->execute([(int) $expense['ingredient_id']]);
                $ingredient = $ingredientStmt->fetch();
                if ($ingredient && (float) $ingredient['stock'] + 0.00000001 < (float) $expense['quantity']) {
                    throw new ApiException(
                        'Catatan tidak dapat dihapus karena stok saat ini sudah menggunakan bahan tersebut.',
                        409,
                    );
                }
                if ($ingredient) {
                    $remainingStock = max(0, (float) $ingredient['stock'] - (float) $expense['quantity']);
                    $pdo->prepare(
                        'UPDATE bahan_baku SET jumlah_stok = ?, tersedia = ? WHERE id_bahan = ?',
                    )->execute([
                        number_format($remainingStock, 4, '.', ''),
                        $remainingStock > 0,
                        (int) $expense['ingredient_id'],
                    ]);
                }
            }
            $stmt = $pdo->prepare("DELETE FROM $tableName WHERE $idColumn = ?");
            $stmt->execute([$id]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }
    } else {
        $stmt = db()->prepare("DELETE FROM $tableName WHERE $idColumn = ?");
        $stmt->execute([$id]);
        if ($stmt->rowCount() < 1) {
            json_response(['error' => 'Data tidak ditemukan.'], 404);
        }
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
    $unit = $data['unit'] ?? null;
    if (!is_string($unit) || !in_array($unit, ['gram', 'pcs', 'ml'], true)) {
        json_response(['error' => 'Satuan bahan baku tidak valid.'], 422);
    }
    $stockValue = $data['stock_quantity'] ?? null;
    if (!is_int($stockValue) && !is_float($stockValue) && !is_string($stockValue)) {
        json_response(['error' => 'Jumlah stok tidak valid.'], 422);
    }
    $stockString = trim((string) $stockValue);
    if (!preg_match('/^[0-9]{1,10}(?:\.[0-9]{1,4})?$/D', $stockString)) {
        json_response(['error' => 'Jumlah stok harus nol atau lebih dan maksimal empat angka desimal.'], 422);
    }
    $stockQuantity = (float) $stockString;
    if (
        !is_finite($stockQuantity)
        || $stockQuantity > 9999999999.9999
        || ($unit === 'pcs' && floor($stockQuantity) !== $stockQuantity)
    ) {
        json_response(['error' => 'Stok pcs harus bilangan bulat dan semua stok harus dalam batas penyimpanan.'], 422);
    }
    $expectedStockValue = $data['expected_stock_quantity'] ?? null;
    if (!is_int($expectedStockValue) && !is_float($expectedStockValue) && !is_string($expectedStockValue)) {
        json_response(['error' => 'Stok awal formulir tidak valid. Muat ulang data bahan baku.'], 422);
    }
    $expectedStockString = trim((string) $expectedStockValue);
    if (!preg_match('/^[0-9]{1,10}(?:\.[0-9]{1,4})?$/D', $expectedStockString)) {
        json_response(['error' => 'Stok awal formulir tidak valid. Muat ulang data bahan baku.'], 422);
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        if ($id > 0) {
            $existingStmt = $pdo->prepare(
                'SELECT satuan AS unit, jumlah_stok AS stock FROM bahan_baku WHERE id_bahan = ? FOR UPDATE',
            );
            $existingStmt->execute([$id]);
            $existing = $existingStmt->fetch();
            if (!$existing) {
                throw new ApiException('Bahan baku tidak ditemukan.', 404);
            }
            if (abs((float) $existing['stock'] - (float) $expectedStockString) > 0.00000001) {
                throw new ApiException('Stok bahan berubah sejak formulir dibuka. Muat ulang data dan coba kembali.', 409);
            }
            if ($existing['unit'] !== null && $existing['unit'] !== $unit) {
                if ((float) $existing['stock'] > 0) {
                    throw new ApiException('Satuan tidak dapat diubah selama bahan masih memiliki stok.', 409);
                }
                $hasExpenses = $pdo->prepare('SELECT 1 FROM pengeluaran WHERE id_bahan = ? LIMIT 1');
                $hasExpenses->execute([$id]);
                $hasRecipes = $pdo->prepare(
                    'SELECT 1 FROM detail_resep WHERE id_bahan = ? LIMIT 1',
                );
                $hasRecipes->execute([$id]);
                if ($hasExpenses->fetchColumn() || $hasRecipes->fetchColumn()) {
                    throw new ApiException('Satuan tidak dapat diubah setelah bahan memiliki catatan pengeluaran atau resep.', 409);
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
                'UPDATE bahan_baku SET nama_bahan = ?, tersedia = ?,
                 satuan = ?, jumlah_stok = ?
                 WHERE id_bahan = ?',
            );
            $stmt->bindValue(1, $name, PDO::PARAM_STR);
            $stmt->bindValue(2, $stockQuantity > 0, PDO::PARAM_BOOL);
            $stmt->bindValue(3, $unit, PDO::PARAM_STR);
            $stmt->bindValue(4, $stockString, PDO::PARAM_STR);
            $stmt->bindValue(5, $id, PDO::PARAM_INT);
            $stmt->execute();
            $pdo->prepare(
                'UPDATE pengeluaran SET satuan_bahan = ? WHERE id_bahan = ? AND satuan_bahan IS NULL',
            )->execute([$unit, $id]);
        } else {
            $stmt = $pdo->prepare(
                'INSERT INTO bahan_baku (nama_bahan, tersedia, satuan, jumlah_stok)
                 VALUES (?, ?, ?, ?)',
            );
            $stmt->bindValue(1, $name, PDO::PARAM_STR);
            $stmt->bindValue(2, $stockQuantity > 0, PDO::PARAM_BOOL);
            $stmt->bindValue(3, $unit, PDO::PARAM_STR);
            $stmt->bindValue(4, $stockString, PDO::PARAM_STR);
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

// Menyimpan komposisi resep satu batch dan jumlah cookies hasilnya.
function save_recipe(): never
{
    csrf_check();
    $data = request_data();
    $productId = positive_int($data['product_id'] ?? null, 'Produk');
    $yieldCount = positive_int($data['yield_count'] ?? null, 'Hasil cookies', 100000);
    $items = $data['ingredients'] ?? null;
    if ($productId < 1 || $yieldCount < 1 || !is_array($items) || !array_is_list($items) || count($items) < 1 || count($items) > 100) {
        json_response(['error' => 'Data resep tidak valid. Tambahkan 1 sampai 100 bahan dan jumlah hasil yang valid.'], 422);
    }

    $validatedItems = [];
    $seen = [];
    foreach ($items as $item) {
        if (!is_array($item)) {
            json_response(['error' => 'Komposisi resep tidak valid.'], 422);
        }
        $ingredientId = positive_int($item['ingredient_id'] ?? null, 'Bahan baku');
        $unit = $item['unit'] ?? null;
        $quantityValue = $item['quantity'] ?? null;
        $costValue = $item['batch_cost'] ?? null;
        if (
            $ingredientId < 1 ||
            isset($seen[$ingredientId]) ||
            !is_string($unit) ||
            !in_array($unit, ['gram', 'pcs', 'ml'], true) ||
            (!is_int($quantityValue) && !is_float($quantityValue) && !is_string($quantityValue)) ||
            (!is_int($costValue) && !is_float($costValue) && !is_string($costValue))
        ) {
            json_response(['error' => 'Bahan, jumlah, atau harga resep tidak valid.'], 422);
        }
        $quantityString = trim((string) $quantityValue);
        $costString = trim((string) $costValue);
        if (
            !preg_match('/^[0-9]{1,10}(?:\.[0-9]{1,2})?$/D', $quantityString) ||
            !preg_match('/^[0-9]{1,10}(?:\.[0-9]{1,2})?$/D', $costString)
        ) {
            json_response(['error' => 'Jumlah dan harga bahan maksimal dua angka desimal.'], 422);
        }
        $quantity = (float) $quantityString;
        if (!is_finite($quantity) || $quantity <= 0 || ($unit === 'pcs' && floor($quantity) !== $quantity)) {
            json_response(['error' => 'Jumlah bahan harus lebih dari nol; jumlah pcs harus bilangan bulat.'], 422);
        }
        $seen[$ingredientId] = true;
        $validatedItems[] = [
            'ingredient_id' => $ingredientId,
            'quantity' => $quantityString,
            'batch_cost' => $costString,
            'unit' => $unit,
        ];
    }
    usort($validatedItems, static fn(array $left, array $right): int => $left['ingredient_id'] <=> $right['ingredient_id']);

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $productStmt = $pdo->prepare('SELECT 1 FROM produk WHERE id_produk = ? FOR UPDATE');
        $productStmt->execute([$productId]);
        if (!$productStmt->fetchColumn()) {
            throw new ApiException('Produk tidak ditemukan.', 404);
        }

        $ingredientStmt = $pdo->prepare('SELECT satuan AS unit FROM bahan_baku WHERE id_bahan = ? FOR UPDATE');
        $expenseUnitsStmt = $pdo->prepare(
            'SELECT satuan_bahan FROM pengeluaran WHERE id_bahan = ? AND satuan_bahan IS NOT NULL',
        );
        $setIngredientUnit = $pdo->prepare('UPDATE bahan_baku SET satuan = ? WHERE id_bahan = ?');
        $setLegacyExpenseUnits = $pdo->prepare(
            'UPDATE pengeluaran SET satuan_bahan = ? WHERE id_bahan = ? AND satuan_bahan IS NULL',
        );
        foreach ($validatedItems as $item) {
            $ingredientStmt->execute([$item['ingredient_id']]);
            $ingredient = $ingredientStmt->fetch();
            if (!$ingredient) {
                throw new ApiException('Bahan baku tidak ditemukan.', 404);
            }
            if ($ingredient['unit'] !== null && $ingredient['unit'] !== $item['unit']) {
                throw new ApiException('Satuan resep harus sama dengan satuan pada bahan baku.', 409);
            }
            $expenseUnitsStmt->execute([$item['ingredient_id']]);
            foreach ($expenseUnitsStmt->fetchAll(PDO::FETCH_COLUMN) as $expenseUnit) {
                if ($expenseUnit !== $item['unit']) {
                    throw new ApiException('Satuan resep tidak sesuai dengan riwayat pengeluaran bahan.', 409);
                }
            }
            if ($ingredient['unit'] === null) {
                $setIngredientUnit->execute([$item['unit'], $item['ingredient_id']]);
                $setLegacyExpenseUnits->execute([$item['unit'], $item['ingredient_id']]);
            }
        }

        $recipeStmt = $pdo->prepare(
            'INSERT INTO resep_produk (id_produk, hasil_cookie, is_dummy)
             VALUES (?, ?, FALSE)
             ON CONFLICT (id_produk) DO UPDATE
             SET hasil_cookie = EXCLUDED.hasil_cookie, is_dummy = FALSE
             RETURNING id_resep',
        );
        $recipeStmt->execute([$productId, $yieldCount]);
        $recipeId = (int) $recipeStmt->fetchColumn();
        $pdo->prepare('DELETE FROM detail_resep WHERE id_resep = ?')->execute([$recipeId]);
        $insert = $pdo->prepare(
            'INSERT INTO detail_resep (id_resep, id_bahan, jumlah_bahan, harga_bahan) VALUES (?, ?, ?, ?)',
        );
        foreach ($validatedItems as $item) {
            $insert->execute([$recipeId, $item['ingredient_id'], $item['quantity'], $item['batch_cost']]);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }

    json_response(['message' => 'Resep berhasil disimpan.']);
}

// Menghapus resep dan seluruh detail komposisi satu produk.
function delete_recipe(): never
{
    csrf_check();
    $productId = positive_int(request_data()['product_id'] ?? null, 'Produk');
    if ($productId < 1) {
        json_response(['error' => 'Produk tidak valid.'], 422);
    }
    db()->prepare('DELETE FROM resep_produk WHERE id_produk = ?')->execute([$productId]);
    json_response(['message' => 'Resep berhasil dihapus.']);
}
