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
            'SELECT id_bahan AS id, nama_bahan AS name, tersedia AS available, satuan AS unit
     FROM bahan_baku ORDER BY nama_bahan',
        )
        ->fetchAll();
    foreach ($items as &$item) {
        $item['id'] = (int) $item['id'];
        $item['available'] = filter_var($item['available'], FILTER_VALIDATE_BOOLEAN);
    }
    unset($item);
    return $items;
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
            tanggal_tutup AS end_date, status_batch AS status
     FROM batch_po ORDER BY tanggal_buka DESC, id_batch DESC',
        )
        ->fetchAll();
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
     WHERE o.status_pembayaran = 'Lunas' AND o.status_refund <> 'Selesai'
     GROUP BY b.id_batch, d.id_produk, d.nama_produk
     ORDER BY b.id_batch DESC, d.nama_produk",
        )
        ->fetchAll();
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
