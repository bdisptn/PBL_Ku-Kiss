<?php
// Membuka batch PO baru untuk periode pemesanan berikutnya.
function create_batch(array $admin): never
{
    csrf_check();
    $data = request_data();
    $name = valid_text($data['name'] ?? '', 'Nama batch', 100);
    $startDate = valid_text($data['start_date'] ?? '', 'Tanggal buka', 10);
    $endDate = valid_text($data['end_date'] ?? '', 'Tanggal tutup', 10);
    $start = DateTimeImmutable::createFromFormat('!Y-m-d', $startDate);
    $end = DateTimeImmutable::createFromFormat('!Y-m-d', $endDate);
    $today = new DateTimeImmutable('today');
    if (!$start || $start->format('Y-m-d') !== $startDate || !$end || $end->format('Y-m-d') !== $endDate) {
        throw new ApiException('Tanggal batch tidak valid.', 422);
    }
    if ($start < $today || $end < $start) {
        throw new ApiException(
            'Tanggal buka tidak boleh sebelum hari ini dan tanggal tutup tidak boleh sebelum tanggal buka.',
            422,
        );
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $pdo->exec('LOCK TABLE batch_po IN SHARE ROW EXCLUSIVE MODE');
        $overlap = $pdo->prepare(
            "SELECT 1 FROM batch_po
       WHERE status_batch = 'dibuka' AND tanggal_buka <= ? AND tanggal_tutup >= ?
       LIMIT 1",
        );
        $overlap->execute([$endDate, $startDate]);
        if ($overlap->fetchColumn()) {
            throw new ApiException('Jadwal batch ini bertabrakan dengan batch lain yang masih dibuka.', 409);
        }

        $stmt = $pdo->prepare(
            "INSERT INTO batch_po (id_admin, nama_batch, tanggal_buka, tanggal_tutup, status_batch)
       VALUES (?, ?, ?, ?, 'dibuka')",
        );
        $stmt->execute([$admin['id'], $name, $startDate, $endDate]);
        notify_customers(
            $pdo,
            'batch_opened',
            'Batch PO dibuka',
            'Batch "' . $name . '" dibuka pada ' . $startDate . ' sampai ' . $endDate . '.',
        );
        $pdo->commit();
    } catch (PDOException $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ($error->getCode() === '23505') {
            throw new ApiException('Nama batch sudah digunakan. Pilih nama lain.', 409);
        }
        throw $error;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }

    json_response(['message' => 'Batch PO berhasil dibuat dan dibuka.']);
}

// Membatalkan pesanan yang belum diverifikasi setelah batch ditutup.
function cancel_unverified_batch_orders(PDO $pdo, int $batchId, string $batchName): int
{
    $reason =
        'Batch PO "' .
        $batchName .
        '" ditutup sebelum pembayaran diverifikasi, sehingga pesanan dibatalkan otomatis.';
    $stmt = $pdo->prepare(
        "UPDATE pesanan
         SET status_pesanan = 'Dibatalkan', alasan_pembatalan = ?
         WHERE id_batch = ?
           AND status_pembayaran = 'Belum Dibayar'
           AND status_pesanan NOT IN ('Dibatalkan', 'Pesanan telah diambil', 'Selesai')
         RETURNING id_pesanan, id_pelanggan",
    );
    $stmt->execute([$reason, $batchId]);
    $cancelledOrders = $stmt->fetchAll();
    foreach ($cancelledOrders as $order) {
        notify_customer(
            $pdo,
            (int) $order['id_pelanggan'],
            (int) $order['id_pesanan'],
            'order_cancelled',
            'Pesanan dibatalkan otomatis',
            'Pesanan #' . $order['id_pesanan'] . ' dibatalkan. ' . $reason,
        );
    }
    return count($cancelledOrders);
}

// Menutup batch lewat tanggal saat ada permintaan API berikutnya.
function close_expired_batches(PDO $pdo): void
{
    $expiredBatch = $pdo
        ->query(
            "SELECT 1 FROM batch_po
             WHERE status_batch = 'dibuka' AND tanggal_tutup < CURRENT_DATE
             LIMIT 1",
        )
        ->fetchColumn();
    if (!$expiredBatch) {
        return;
    }

    $pdo->beginTransaction();
    try {
        $batches = $pdo
            ->query(
                "SELECT id_batch, nama_batch, tanggal_tutup
                 FROM batch_po
                 WHERE status_batch = 'dibuka' AND tanggal_tutup < CURRENT_DATE
                 ORDER BY id_batch
                 FOR UPDATE",
            )
            ->fetchAll();
        $closeBatch = $pdo->prepare(
            "UPDATE batch_po SET status_batch = 'ditutup'
             WHERE id_batch = ? AND status_batch = 'dibuka' AND tanggal_tutup < CURRENT_DATE",
        );
        foreach ($batches as $batch) {
            $closeBatch->execute([$batch['id_batch']]);
            if ($closeBatch->rowCount() < 1) {
                continue;
            }
            cancel_unverified_batch_orders($pdo, (int) $batch['id_batch'], $batch['nama_batch']);
            notify_customers(
                $pdo,
                'batch_closed',
                'Batch PO ditutup otomatis',
                'Batch "' .
                    $batch['nama_batch'] .
                    '" ditutup otomatis setelah tanggal tutup ' .
                    $batch['tanggal_tutup'] .
                    '.',
            );
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
}

// Menutup batch PO aktif agar pesanan baru tidak masuk ke periode tersebut.
function close_batch(): never
{
    csrf_check();
    $data = request_data();
    $id = positive_int($data['id'] ?? null, 'ID batch');
    if ($id < 1) {
        throw new ApiException('ID batch tidak valid.', 422);
    }

    $pdo = db();
    $cancelledOrders = 0;
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            "SELECT nama_batch AS name, tanggal_buka AS start_date, tanggal_tutup AS end_date
       FROM batch_po WHERE id_batch = ? AND status_batch = 'dibuka'
       FOR UPDATE",
        );
        $stmt->execute([$id]);
        $batch = $stmt->fetch();
        if (!$batch) {
            $exists = $pdo->prepare('SELECT 1 FROM batch_po WHERE id_batch = ?');
            $exists->execute([$id]);
            if (!$exists->fetchColumn()) {
                throw new ApiException('Batch PO tidak ditemukan.', 404);
            }
            throw new ApiException('Batch PO ini sudah ditutup atau tidak dapat ditutup.', 409);
        }
        $pdo->prepare(
            "UPDATE batch_po SET status_batch = 'ditutup'
       WHERE id_batch = ?",
        )->execute([$id]);
        $cancelledOrders = cancel_unverified_batch_orders($pdo, $id, $batch['name']);
        notify_customers(
            $pdo,
            'batch_closed',
            'Batch PO ditutup',
            'Batch "' .
                $batch['name'] .
                '" ditutup. Periode batch: ' .
                $batch['start_date'] .
                ' sampai ' .
                $batch['end_date'] .
                '.',
        );
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
    json_response([
        'message' =>
            'Batch PO berhasil ditutup. ' .
            $cancelledOrders .
            ' pesanan dengan pembayaran belum diverifikasi dibatalkan otomatis.',
    ]);
}

// Membuat catatan pengeluaran bahan dari kebutuhan resep satu batch, hanya sekali.
function purchase_batch_ingredients(): never
{
    csrf_check();
    $batchId = positive_int(request_data()['batch_id'] ?? null, 'ID batch');
    if ($batchId < 1) {
        throw new ApiException('ID batch tidak valid.', 422);
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $batchStmt = $pdo->prepare(
            'SELECT nama_batch AS name, status_batch AS status,
                    bahan_baku_dibelanjakan_pada AS purchased_at
             FROM batch_po WHERE id_batch = ? FOR UPDATE',
        );
        $batchStmt->execute([$batchId]);
        $batch = $batchStmt->fetch();
        if (!$batch) {
            throw new ApiException('Batch PO tidak ditemukan.', 404);
        }
        if ($batch['status'] === 'dibuka') {
            throw new ApiException('Belanja bahan hanya dapat dikonfirmasi untuk batch yang sudah ditutup.', 409);
        }
        if ($batch['purchased_at'] !== null) {
            throw new ApiException('Belanja bahan untuk batch ini sudah pernah dicatat.', 409);
        }

        $orderRecipesStmt = $pdo->prepare(
            "WITH order_quantities AS (
                SELECT detail.id_produk AS product_id, detail.nama_produk AS product_name,
                       SUM(detail.jumlah)::NUMERIC AS ordered_quantity
                FROM pesanan order_record
                JOIN detail_pesanan detail ON detail.id_pesanan = order_record.id_pesanan
                WHERE order_record.id_batch = ?
                  AND order_record.status_pembayaran = 'Lunas'
                  AND order_record.status_pesanan <> 'Dibatalkan'
                  AND order_record.status_refund <> 'Selesai'
                GROUP BY detail.id_produk, detail.nama_produk
             )
             SELECT ordered.product_id, ordered.product_name, ordered.ordered_quantity,
                    recipe.id_resep AS recipe_id, recipe.hasil_cookie AS yield_count,
                    recipe.is_dummy,
                    recipe_detail.id_detail_resep AS recipe_detail_id,
                    recipe_detail.id_bahan AS ingredient_id,
                    recipe_detail.jumlah_bahan AS batch_quantity,
                    recipe_detail.harga_bahan AS batch_cost,
                    ingredient.nama_bahan AS ingredient_name, ingredient.satuan AS unit
             FROM order_quantities ordered
             LEFT JOIN resep_produk recipe ON recipe.id_produk = ordered.product_id
             LEFT JOIN detail_resep recipe_detail ON recipe_detail.id_resep = recipe.id_resep
             LEFT JOIN bahan_baku ingredient ON ingredient.id_bahan = recipe_detail.id_bahan
             ORDER BY ordered.product_name, ingredient.nama_bahan",
        );
        $orderRecipesStmt->execute([$batchId]);
        $rows = $orderRecipesStmt->fetchAll();
        if (!$rows) {
            throw new ApiException('Belum ada pesanan lunas yang dapat dihitung untuk batch ini.', 409);
        }

        $products = [];
        foreach ($rows as $row) {
            $productId = (int) $row['product_id'];
            if (!isset($products[$productId])) {
                $isDummy = $row['is_dummy'] === true
                    || $row['is_dummy'] === 1
                    || in_array(strtolower((string) $row['is_dummy']), ['1', 't', 'true'], true);
                $products[$productId] = [
                    'name' => $row['product_name'],
                    'quantity' => (float) $row['ordered_quantity'],
                    'recipe_id' => $row['recipe_id'] === null ? null : (int) $row['recipe_id'],
                    'yield_count' => $row['yield_count'] === null ? 0 : (int) $row['yield_count'],
                    'is_dummy' => $isDummy,
                    'ingredients' => [],
                ];
            }
            if ($row['ingredient_id'] !== null) {
                $products[$productId]['ingredients'][] = [
                    'id' => (int) $row['ingredient_id'],
                    'name' => $row['ingredient_name'],
                    'unit' => $row['unit'],
                    'quantity' => (float) $row['batch_quantity'],
                    'cost' => (float) $row['batch_cost'],
                ];
            }
        }

        $incomplete = [];
        foreach ($products as $product) {
            if (
                $product['recipe_id'] === null
                || $product['yield_count'] < 1
                || $product['is_dummy']
                || !$product['ingredients']
            ) {
                $incomplete[] = $product['name'];
            }
        }
        if ($incomplete) {
            throw new ApiException(
                'Belanja dibatalkan. Lengkapi resep asli terlebih dahulu untuk: ' . implode(', ', $incomplete) . '.',
                409,
            );
        }

        $materials = [];
        foreach ($products as $product) {
            foreach ($product['ingredients'] as $ingredient) {
                if (!in_array($ingredient['unit'], ['gram', 'ml', 'pcs'], true)) {
                    throw new ApiException(
                        'Satuan bahan ' . $ingredient['name'] . ' belum valid. Perbarui data bahan baku terlebih dahulu.',
                        409,
                    );
                }
                $id = $ingredient['id'];
                if (!isset($materials[$id])) {
                    $materials[$id] = [
                        'id' => $id,
                        'name' => $ingredient['name'],
                        'unit' => $ingredient['unit'],
                        'quantity' => 0.0,
                        'cost' => 0.0,
                    ];
                }
                if ($materials[$id]['unit'] !== $ingredient['unit']) {
                    throw new ApiException('Satuan bahan berubah saat menghitung kebutuhan belanja.', 409);
                }
                $materials[$id]['quantity'] +=
                    ($ingredient['quantity'] / $product['yield_count']) * $product['quantity'];
                $materials[$id]['cost'] +=
                    ($ingredient['cost'] / $product['yield_count']) * $product['quantity'];
            }
        }

        ksort($materials);
        $totalCost = 0.0;
        foreach ($materials as $material) {
            $requiredQuantity = $material['quantity'];
            $purchaseQuantity = $material['unit'] === 'pcs'
                ? (float) ceil($requiredQuantity - 0.00000001)
                : round($requiredQuantity, 4);
            $unitCost = $requiredQuantity > 0 ? $material['cost'] / $requiredQuantity : 0;
            $purchaseCost = round(
                $material['cost'] + max(0, $purchaseQuantity - $requiredQuantity) * $unitCost,
                2,
                PHP_ROUND_HALF_UP,
            );
            if (
                !is_finite($purchaseQuantity)
                || !is_finite($purchaseCost)
                || $purchaseQuantity <= 0
                || $purchaseQuantity > 9999999999.9999
                || $purchaseCost < 0
                || $purchaseCost > 9999999999.99
            ) {
                throw new ApiException('Jumlah atau biaya belanja bahan melewati batas penyimpanan.', 422);
            }
            $totalCost += $purchaseCost;
        }

        if (!is_finite($totalCost) || $totalCost < 0 || $totalCost > 9999999999.99) {
            throw new ApiException('Total biaya belanja melewati batas penyimpanan.', 422);
        }
        $expenseInsert = $pdo->prepare(
            "INSERT INTO pengeluaran
                (id_batch, id_bahan, jenis_pengeluaran, keterangan, total_pengeluaran,
                 jumlah_bahan, satuan_bahan, is_belanja_rekap, tanggal_pengeluaran)
             VALUES (?, NULL, 'Bahan Baku', ?, ?, NULL, NULL, TRUE, CURRENT_DATE)",
        );
        $expenseInsert->execute([
            $batchId,
            'Rekap Bahan Baku Batch ' . $batch['name'],
            number_format($totalCost, 2, '.', ''),
        ]);

        $pdo->prepare(
            'UPDATE batch_po SET bahan_baku_dibelanjakan_pada = CURRENT_TIMESTAMP
             WHERE id_batch = ? AND bahan_baku_dibelanjakan_pada IS NULL',
        )->execute([$batchId]);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }

    json_response([
        'message' => 'Belanja bahan berhasil dicatat dalam satu pengeluaran rekap untuk batch ini.',
        'total_amount' => round($totalCost, 2),
    ]);
}
