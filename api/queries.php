<?php
// Katalog pelanggan hanya menampilkan produk aktif; admin dapat melihat semuanya.
function product_list(bool $includeInactive = false): array
{
    $sql = 'SELECT p.id_produk AS id, p.kode_produk AS code, p.nama_produk AS name,
            p.deskripsi AS description, p.harga AS price,
            p.gambar AS image_path, c.id_kategori AS category_id,
            c.nama_kategori AS category_name, p.aktif AS active
     FROM produk p LEFT JOIN kategori c ON c.id_kategori = p.id_kategori
     ';
    if (!$includeInactive) {
        $sql .= 'WHERE p.aktif = TRUE ';
    }
    $sql .= 'ORDER BY p.id_produk';
    $products = db()->query($sql)->fetchAll();
    foreach ($products as &$product) {
        $product['active'] = $product['active'] === true
            || $product['active'] === 1
            || in_array(strtolower((string) $product['active']), ['1', 't', 'true'], true);
    }
    unset($product);
    return $products;
}

// Produk terlaris pada batch tertutup terakhir yang memiliki penjualan lunas.
function popular_product_list(bool $cookiesOnly = false): array
{
    $cookieFilter = $cookiesOnly
        ? "AND p.aktif = TRUE AND c.nama_kategori = 'Cookies'"
        : '';

    return db()
        ->query(
            "WITH batch_product_sales AS (
                 SELECT b.id_batch AS batch_id, b.nama_batch AS batch_name,
                        b.tanggal_buka AS batch_start_date,
                        p.id_produk AS id, p.kode_produk AS code, p.nama_produk AS name,
                        p.deskripsi AS description, p.harga AS price, p.gambar AS image_path,
                        c.id_kategori AS category_id, c.nama_kategori AS category_name,
                        p.aktif AS active, SUM(detail.jumlah)::INTEGER AS sold_quantity
                 FROM batch_po b
                 JOIN pesanan order_record ON order_record.id_batch = b.id_batch
                 JOIN detail_pesanan detail ON detail.id_pesanan = order_record.id_pesanan
                 JOIN produk p ON p.id_produk = detail.id_produk
                 LEFT JOIN kategori c ON c.id_kategori = p.id_kategori
                 WHERE b.status_batch IN ('ditutup', 'diproduksi', 'selesai')
                   AND order_record.status_pembayaran = 'Lunas'
                   AND order_record.status_pesanan <> 'Dibatalkan'
                   AND order_record.status_refund <> 'Selesai'
                   {$cookieFilter}
                 GROUP BY b.id_batch, b.nama_batch, b.tanggal_buka, p.id_produk, c.id_kategori
             ),
             latest_batch_with_sales AS (
                 SELECT batch_id, batch_name
                 FROM batch_product_sales
                 GROUP BY batch_id, batch_name, batch_start_date
                 ORDER BY batch_start_date DESC, batch_id DESC
                 LIMIT 1
             )
             SELECT sales.id, sales.code, sales.name, sales.description, sales.price,
                    sales.image_path, sales.category_id, sales.category_name, sales.active,
                    sales.sold_quantity, sales.batch_id, sales.batch_name
             FROM batch_product_sales sales
             JOIN latest_batch_with_sales latest USING (batch_id, batch_name)
             ORDER BY sales.sold_quantity DESC, sales.name, sales.id",
        )
        ->fetchAll();
}

// Best Seller pelanggan tetap hanya menampilkan cookies yang aktif.
function popular_cookie_list(): array
{
    return popular_product_list(true);
}

// Daftar kategori yang ditampilkan pada katalog dan formulir produk.
function category_list(): array
{
    return db()
        ->query(
            'SELECT id_kategori AS id, kode_kategori AS code, nama_kategori AS name
     FROM kategori ORDER BY nama_kategori',
        )
        ->fetchAll();
}

// Status bahan baku untuk halaman pengelolaan admin.
function ingredient_list(): array
{
    $items = db()
        ->query(
            'SELECT id_bahan AS id, nama_bahan AS name, jumlah_stok AS stock_quantity,
                    jumlah_stok > 0 AS available, satuan AS unit
     FROM bahan_baku ORDER BY nama_bahan',
        )
        ->fetchAll();
    foreach ($items as &$item) {
        $item['id'] = (int) $item['id'];
        $item['stock_quantity'] = (float) $item['stock_quantity'];
        $item['available'] = filter_var($item['available'], FILTER_VALIDATE_BOOLEAN);
    }
    unset($item);
    return $items;
}

// Komposisi resep per batch; takaran dan biaya per cookie dihitung di frontend.
function recipe_list(): array
{
    $rows = db()
        ->query(
            'SELECT recipe.id_resep AS id, recipe.id_produk AS product_id,
                    product.nama_produk AS product_name, recipe.hasil_cookie AS yield_count,
                    recipe.is_dummy, detail.id_bahan AS ingredient_id,
                    ingredient.nama_bahan AS ingredient_name, ingredient.satuan AS unit,
                    detail.jumlah_bahan AS quantity, detail.harga_bahan AS batch_cost
             FROM resep_produk recipe
             JOIN produk product ON product.id_produk = recipe.id_produk
             LEFT JOIN detail_resep detail ON detail.id_resep = recipe.id_resep
             LEFT JOIN bahan_baku ingredient ON ingredient.id_bahan = detail.id_bahan
             ORDER BY product.id_produk, ingredient.nama_bahan',
        )
        ->fetchAll();
    $recipesById = [];
    foreach ($rows as $row) {
        $id = (int) $row['id'];
        if (!isset($recipesById[$id])) {
            $recipesById[$id] = [
                'id' => $id,
                'product_id' => (int) $row['product_id'],
                'product_name' => $row['product_name'],
                'yield_count' => (int) $row['yield_count'],
                'is_dummy' => $row['is_dummy'] === true
                    || $row['is_dummy'] === 1
                    || in_array(strtolower((string) $row['is_dummy']), ['1', 't', 'true'], true),
                'ingredients' => [],
            ];
        }
        if ($row['ingredient_id'] !== null) {
            $recipesById[$id]['ingredients'][] = [
                'ingredient_id' => (int) $row['ingredient_id'],
                'ingredient_name' => $row['ingredient_name'],
                'unit' => $row['unit'],
                'quantity' => (float) $row['quantity'],
                'batch_cost' => (float) $row['batch_cost'],
            ];
        }
    }
    return array_values($recipesById);
}

// Wilayah beserta tarif ongkir yang tersedia untuk checkout.
function delivery_area_list(): array
{
    return db()
        ->query(
            'SELECT id_wilayah AS id, nama_wilayah AS name, ongkir AS shipping_fee
     FROM wilayah_ongkir WHERE aktif = TRUE ORDER BY nama_wilayah',
        )
        ->fetchAll();
}

// Daftar periode Open PO untuk pilihan dan ringkasan admin.
function batch_list(): array
{
    return db()
        ->query(
            'SELECT id_batch AS id, nama_batch AS name, tanggal_buka AS start_date,
            tanggal_tutup AS end_date, status_batch AS status,
            bahan_baku_dibelanjakan_pada AS materials_purchased_at,
            stok_bahan_diproses_pada AS inventory_processed_at
     FROM batch_po ORDER BY tanggal_buka DESC, id_batch DESC',
        )
        ->fetchAll();
}

// Batch Open PO yang sedang berlaku untuk ditampilkan pada halaman pelanggan.
function active_batch_info(): ?array
{
    $batch = db()
        ->query(
            "SELECT id_batch AS id, nama_batch AS name, tanggal_buka AS start_date,
            tanggal_tutup AS end_date
     FROM batch_po
     WHERE status_batch = 'dibuka'
       AND tanggal_buka <= CURRENT_DATE
       AND tanggal_tutup >= CURRENT_DATE
     ORDER BY tanggal_buka DESC, id_batch DESC
     LIMIT 1",
        )
        ->fetch();
    return $batch ?: null;
}

// Menentukan apakah periode batch PO pertama sudah dimulai.
function has_started_batch(): bool
{
    return filter_var(
        db()->query('SELECT EXISTS (SELECT 1 FROM batch_po WHERE tanggal_buka <= CURRENT_DATE)')->fetchColumn(),
        FILTER_VALIDATE_BOOLEAN,
    );
}

// Rekap jumlah produk pada tiap batch berdasarkan pesanan yang tercatat.
function batch_product_recap(): array
{
    return db()
        ->query(
            "SELECT b.id_batch AS batch_id, d.id_produk AS product_id,
            d.nama_produk AS product_name, SUM(d.jumlah) AS quantity
     FROM pesanan o
     JOIN batch_po b ON b.id_batch = o.id_batch
     JOIN detail_pesanan d ON d.id_pesanan = o.id_pesanan
     WHERE o.status_pembayaran = 'Lunas'
       AND o.status_pesanan <> 'Dibatalkan'
       AND o.status_refund <> 'Selesai'
     GROUP BY b.id_batch, d.id_produk, d.nama_produk
     ORDER BY b.id_batch DESC, d.nama_produk",
        )
        ->fetchAll();
}

// Snapshot stok yang dipakai dan jumlah yang perlu dibeli saat batch ditutup.
function batch_material_recap(): array
{
    $items = db()
        ->query(
            'SELECT id_batch AS batch_id, id_bahan AS ingredient_id,
                    kebutuhan_awal AS required_quantity, stok_digunakan AS stock_used,
                    jumlah_dibeli AS purchase_quantity, biaya_per_satuan AS unit_cost,
                    biaya_pembelian AS purchase_cost, satuan_bahan AS unit
             FROM rekap_bahan_batch ORDER BY id_batch DESC, id_bahan',
        )
        ->fetchAll();
    foreach ($items as &$item) {
        $item['batch_id'] = (int) $item['batch_id'];
        $item['ingredient_id'] = (int) $item['ingredient_id'];
        $item['required_quantity'] = (float) $item['required_quantity'];
        $item['stock_used'] = (float) $item['stock_used'];
        $item['purchase_quantity'] = (float) $item['purchase_quantity'];
        $item['unit_cost'] = (float) $item['unit_cost'];
        $item['purchase_cost'] = (float) $item['purchase_cost'];
    }
    unset($item);
    return $items;
}

// Membentuk riwayat pesanan; admin melihat semua, pelanggan hanya miliknya.
function order_list(?int $customerId): array
{
    $sql = "SELECT o.id_pesanan AS id, o.metode_pengambilan AS fulfillment,
                 COALESCE(o.alamat_pengiriman, '') AS address,
                 o.total_harga - o.ongkir AS subtotal, o.ongkir AS shipping_fee,
                 o.total_harga AS total, o.bukti_pembayaran AS proof_path,
                 CASE o.status_pembayaran
                   WHEN 'Belum Dibayar' THEN 'Menunggu Verifikasi'
                   WHEN 'Ditolak' THEN 'Ditolak'
                   ELSE o.status_pembayaran
                 END AS payment_status,
                 o.status_pesanan AS status, o.tanggal_pesan AS created_at,
                 o.status_refund AS refund_status, o.refund_diproses_pada AS refund_completed_at,
                 o.id_batch AS batch_id, b.nama_batch AS batch_name,
                 COALESCE(o.tanggal_ambil, b.tanggal_tutup) AS scheduled_date,
                 o.alasan_penolakan AS payment_reason,
                 o.alasan_pembatalan AS cancellation_reason,
                 CASE WHEN o.alasan_pembatalan IS NOT NULL THEN 'customer' ELSE '' END AS cancelled_by,
                 o.bukti_sebelum_path AS evidence_before_path,
                 CASE WHEN o.metode_pengambilan = 'delivery' THEN o.bukti_sesudah_path END AS evidence_after_path,
                 CASE WHEN EXISTS (
                   SELECT 1 FROM feedback f WHERE f.id_pesanan = o.id_pesanan
                 ) THEN 1 ELSE 0 END AS has_feedback,
                 p.nama AS customer_name, p.email AS customer_email,
                 COALESCE(p.no_telp, '') AS customer_phone
          FROM pesanan o
          JOIN pengguna p ON p.id_pengguna = o.id_pelanggan AND p.role = 'customer'
          JOIN batch_po b ON b.id_batch = o.id_batch";
    if ($customerId !== null) {
        $sql .= ' WHERE o.id_pelanggan = :user_id';
    }
    $sql .= ' ORDER BY o.tanggal_pesan DESC';
    $stmt = db()->prepare($sql);
    $stmt->execute($customerId === null ? [] : ['user_id' => $customerId]);
    $orders = $stmt->fetchAll();
    $itemsByOrder = [];
    if ($orders) {
        $ids = array_map(static fn($order) => (int) $order['id'], $orders);
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $itemStmt = db()->prepare(
            "SELECT d.id_pesanan AS order_id, d.nama_produk AS product_name,
              d.jumlah AS quantity, d.harga_satuan AS unit_price
       FROM detail_pesanan d
       WHERE d.id_pesanan IN ($placeholders) ORDER BY d.id_detail",
        );
        $itemStmt->execute($ids);
        foreach ($itemStmt->fetchAll() as $item) {
            $itemsByOrder[(int) $item['order_id']][] = [
                'name' => $item['product_name'],
                'quantity' => (int) $item['quantity'],
                'unit_price' => (int) $item['unit_price'],
            ];
        }
    }
    foreach ($orders as &$order) {
        $order['items'] = $itemsByOrder[(int) $order['id']] ?? [];
        $order['id'] = (int) $order['id'];
        $order['batch_id'] = (int) $order['batch_id'];
        $order['subtotal'] = (int) $order['subtotal'];
        $order['shipping_fee'] = (int) $order['shipping_fee'];
        $order['total'] = (int) $order['total'];
        $order['has_feedback'] = (bool) $order['has_feedback'];
    }
    unset($order);
    return $orders;
}
