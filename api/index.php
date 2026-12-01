<?php
declare(strict_types=1);

require __DIR__ . '/bootstrap.php';
require __DIR__ . '/queries.php';
require __DIR__ . '/notifications.php';
require __DIR__ . '/admin_records.php';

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

// Menyediakan ringkasan dashboard admin dari transaksi dan data operasional.
function admin_summary(array $admin): array
{
    $orders = order_list(null);
    $expenses = db()
        ->query(
            'SELECT id_pengeluaran AS id, id_bahan AS ingredient_id,
            tanggal_pengeluaran AS expense_date,
            COALESCE(keterangan, \'\') AS description, total_pengeluaran AS amount
     FROM pengeluaran ORDER BY tanggal_pengeluaran DESC, id_pengeluaran DESC',
        )
        ->fetchAll();
    $products = product_list();
    $feedback = db()->prepare(
        'SELECT f.id_feedback AS id, COALESCE(p.nama, p.username) AS customer_name,
            f.id_pesanan AS order_id, f.pesan AS message,
            f.lampiran_path AS attachment_path, f.tanggal_feedback AS created_at,
            n.id_notifikasi AS notification_id, n.dibaca_pada AS read_at
     FROM feedback f
     JOIN pelanggan p ON p.id_pelanggan = f.id_pelanggan
     LEFT JOIN notifikasi_aplikasi n
       ON n.id_feedback = f.id_feedback AND n.id_admin = ?
     ORDER BY f.tanggal_feedback DESC, f.id_feedback DESC',
    );
    $feedback->execute([$admin['id']]);
    $feedback = $feedback->fetchAll();
    foreach ($feedback as &$item) {
        $path = $item['attachment_path'];
        $item['has_attachment'] = is_string($path) && $path !== '';
        $extension = $item['has_attachment'] ? strtolower(pathinfo($path, PATHINFO_EXTENSION)) : '';
        $item['attachment_type'] = in_array($extension, ['mp4', 'webm', 'mov'], true) ? 'video' : 'image';
        unset($item['attachment_path']);
        $item['id'] = (int) $item['id'];
        if ($item['order_id'] !== null) {
            $item['order_id'] = (int) $item['order_id'];
        }
        if ($item['notification_id'] !== null) {
            $item['notification_id'] = (int) $item['notification_id'];
        }
    }
    unset($item);
    foreach ($expenses as &$expense) {
        $expense['id'] = (int) $expense['id'];
        $expense['ingredient_id'] = $expense['ingredient_id'] === null ? null : (int) $expense['ingredient_id'];
        $expense['amount'] = (int) $expense['amount'];
    }
    unset($expense);
    return [
        'orders' => $orders,
        'expenses' => $expenses,
        'products' => $products,
        'categories' => category_list(),
        'ingredients' => ingredient_list(),
        'batches' => batch_list(),
        'batch_product_recap' => batch_product_recap(),
        'feedback' => $feedback,
        'notifications' => notification_list($admin),
    ];
}

// Memvalidasi dan menerima lampiran feedback pelanggan.
function feedback_attachment(): ?string
{
    if (!isset($_FILES['attachment']) || $_FILES['attachment']['error'] === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    $file = $_FILES['attachment'];
    if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
        json_response(['error' => 'Lampiran gagal diunggah. Silakan coba lagi.'], 422);
    }
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $types = [
        'image/jpeg' => ['jpg', 1024 * 1024],
        'image/png' => ['png', 1024 * 1024],
        'image/webp' => ['webp', 1024 * 1024],
        'video/mp4' => ['mp4', 2 * 1024 * 1024],
        'video/webm' => ['webm', 2 * 1024 * 1024],
        'video/quicktime' => ['mov', 2 * 1024 * 1024],
    ];
    if (!isset($types[$mime]) || $file['size'] <= 0 || $file['size'] > $types[$mime][1]) {
        json_response(['error' => 'Pilih foto JPG/PNG/WebP (maks. 1 MB) atau video MP4/WebM/MOV (maks. 2 MB).'], 422);
    }
    if (str_starts_with($mime, 'image/')) {
        $image = @getimagesize($file['tmp_name']);
        if (!$image || $image['mime'] !== $mime) {
            json_response(['error' => 'File foto tidak valid.'], 422);
        }
    }
    $folder = 'storage/feedback';
    $directory = dirname(__DIR__) . '/' . $folder;
    if (!is_dir($directory) && !mkdir($directory, 0750, true) && !is_dir($directory)) {
        error_log("KU-KISS: gagal membuat direktori upload $directory");
        json_response(['error' => 'Penyimpanan lampiran tidak tersedia.'], 500);
    }
    $name = bin2hex(random_bytes(20)) . '.' . $types[$mime][0];
    if (!move_uploaded_file($file['tmp_name'], $directory . '/' . $name)) {
        error_log("KU-KISS: gagal menyimpan lampiran di $directory");
        json_response(['error' => 'Lampiran gagal disimpan.'], 500);
    }
    return $folder . '/' . $name;
}

// Menyimpan feedback pelanggan, lampiran privat, dan notifikasi admin.
function create_feedback(array $user): never
{
    csrf_check();
    $data = $_POST ?: request_data();
    $message = valid_text($data['message'] ?? '', 'Pesan feedback', 2000);
    $orderId = null;
    if (isset($data['order_id']) && $data['order_id'] !== '' && $data['order_id'] !== null) {
        $orderId = positive_int($data['order_id'], 'ID pesanan');
        if ($orderId < 1) {
            json_response(['error' => 'ID pesanan tidak valid.'], 422);
        }
        $stmt = db()->prepare(
            'SELECT status_pesanan, bukti_sesudah_path
       FROM pesanan WHERE id_pesanan = ? AND id_pelanggan = ?',
        );
        $stmt->execute([$orderId, $user['id']]);
        $order = $stmt->fetch();
        if (!$order) {
            json_response(['error' => 'Pesanan tidak ditemukan untuk akun ini.'], 404);
        }
        if ($order['status_pesanan'] !== 'Selesai' || !$order['bukti_sesudah_path']) {
            throw new ApiException(
                'Feedback pesanan dapat dikirim setelah pesanan selesai dan bukti pengiriman diunggah admin.',
                409,
            );
        }
    }
    $attachment = feedback_attachment();
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            'INSERT INTO feedback (id_pelanggan, id_pesanan, pesan, lampiran_path)
       VALUES (?, ?, ?, ?) RETURNING id_feedback',
        );
        $stmt->execute([$user['id'], $orderId, $message, $attachment]);
        $feedbackId = (int) $stmt->fetchColumn();
        notify_admins(
            $pdo,
            $orderId,
            $feedbackId,
            'feedback',
            'Feedback pelanggan baru',
            'Feedback baru dari ' . ($user['name'] ?? 'pelanggan') . '.',
        );
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ($attachment) {
            remove_private_upload($attachment);
        }
        throw $error;
    }
    json_response(['message' => 'Feedback berhasil dikirim ke admin.'], 201);
}

// Membatalkan pesanan sesuai hak pemilik dan aturan waktu; pesanan lunas
// otomatis masuk antrean refund, tetapi pengembalian dana tetap dilakukan manual.
function cancel_order(array $user): never
{
    csrf_check();
    $data = request_data();
    $id = positive_int($data['id'] ?? null, 'ID pesanan');
    if ($id < 1) {
        throw new ApiException('ID pesanan tidak valid.', 422);
    }
    $reason = valid_text($data['reason'] ?? '', 'Alasan pembatalan', 300);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            'SELECT o.status_pesanan AS status, o.status_pembayaran AS payment_status,
              COALESCE(o.tanggal_ambil, b.tanggal_tutup) AS scheduled_date
       FROM pesanan o JOIN batch_po b ON b.id_batch = o.id_batch
       WHERE o.id_pesanan = ? AND o.id_pelanggan = ? FOR UPDATE OF o',
        );
        $stmt->execute([$id, $user['id']]);
        $order = $stmt->fetch();
        if (!$order) {
            throw new ApiException('Pesanan tidak ditemukan.', 404);
        }
        if (in_array($order['status'], ['Selesai', 'Dibatalkan'], true)) {
            throw new ApiException('Pesanan ini tidak dapat dibatalkan.', 409);
        }
        $scheduledDate = DateTimeImmutable::createFromFormat('!Y-m-d', (string) $order['scheduled_date']);
        if (!$scheduledDate) {
            throw new ApiException('Jadwal pesanan belum tersedia. Hubungi admin untuk bantuan.', 409);
        }
        $deadlineDate = $scheduledDate->modify('-3 days');
        if (new DateTimeImmutable('today') > $deadlineDate) {
            throw new ApiException('Batas pembatalan H-3 telah terlewati.', 409);
        }
        $pdo->prepare(
            "UPDATE pesanan
       SET status_pesanan = 'Dibatalkan', alasan_pembatalan = ?,
           status_refund = CASE WHEN status_pembayaran = 'Lunas' THEN 'Menunggu' ELSE status_refund END,
           refund_diproses_pada = NULL
       WHERE id_pesanan = ?",
        )->execute([$reason, $id]);
        notify_admins(
            $pdo,
            $id,
            null,
            'order_cancelled',
            'Pesanan dibatalkan pelanggan',
            'Pesanan #' . $id . ' dibatalkan: ' . $reason,
        );
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
    json_response(['message' => 'Pesanan berhasil dibatalkan.']);
}

// Menyimpan bukti foto sebelum/sesudah pengantaran untuk pesanan tertentu.
function save_order_evidence(): never
{
    csrf_check();
    $id = positive_int($_POST['order_id'] ?? null, 'ID pesanan');
    $stage = $_POST['stage'] ?? '';
    if ($id < 1 || !in_array($stage, ['before', 'after'], true)) {
        throw new ApiException('Pesanan atau tahap bukti tidak valid.', 422);
    }
    $path = uploaded_image('image', 'storage/evidence', true, 1024 * 1024, 'Foto bukti wajib diunggah.');
    $column = $stage === 'before' ? 'bukti_sebelum_path' : 'bukti_sesudah_path';
    $stmt = db()->prepare('SELECT ' . $column . ' FROM pesanan WHERE id_pesanan = ?');
    $stmt->execute([$id]);
    $oldPath = $stmt->fetchColumn();
    if ($oldPath === false) {
        remove_private_upload($path);
        throw new ApiException('Pesanan tidak ditemukan.', 404);
    }
    try {
        db()
            ->prepare('UPDATE pesanan SET ' . $column . ' = ? WHERE id_pesanan = ?')
            ->execute([$path, $id]);
    } catch (Throwable $error) {
        remove_private_upload($path);
        throw $error;
    }
    if (is_string($oldPath) && $oldPath !== $path) {
        remove_private_upload($oldPath);
    }
    json_response(['message' => 'Bukti foto berhasil diunggah.']);
}

// Menayangkan bukti pesanan setelah memastikan pemohon berhak melihatnya.
function order_evidence(array $user): never
{
    $id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
    $stage = $_GET['stage'] ?? '';
    if (!$id || !in_array($stage, ['before', 'after'], true)) {
        json_response(['error' => 'Pesanan atau tahap bukti tidak valid.'], 422);
    }
    $column = $stage === 'before' ? 'bukti_sebelum_path' : 'bukti_sesudah_path';
    $stmt = db()->prepare('SELECT id_pelanggan, ' . $column . ' AS image_path FROM pesanan WHERE id_pesanan = ?');
    $stmt->execute([$id]);
    $order = $stmt->fetch();
    if (!$order || ($user['role'] !== 'admin' && (int) $order['id_pelanggan'] !== (int) $user['id'])) {
        json_response(['error' => 'Bukti pesanan tidak ditemukan.'], 404);
    }
    $path = (string) $order['image_path'];
    if (!preg_match('#^storage/evidence/[a-f0-9]{40}\.(jpg|png|webp)$#', $path)) {
        json_response(['error' => 'Bukti pesanan tidak tersedia.'], 404);
    }
    $file = dirname(__DIR__) . '/' . $path;
    if (!is_file($file)) {
        json_response(['error' => 'File bukti pesanan tidak tersedia.'], 404);
    }
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file);
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
        error_log("KU-KISS: tipe bukti pesanan tidak valid untuk pesanan $id");
        json_response(['error' => 'File bukti pesanan tidak valid.'], 500);
    }
    header('Content-Type: ' . $mime);
    header('Content-Disposition: inline; filename="bukti-pesanan-' . (int) $id . '"');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    readfile($file);
    exit();
}

// Menayangkan lampiran feedback melalui endpoint yang memeriksa hak akses.
function feedback_attachment_view(): never
{
    $id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
    if (!$id) {
        json_response(['error' => 'ID feedback tidak valid.'], 422);
    }
    $stmt = db()->prepare('SELECT lampiran_path FROM feedback WHERE id_feedback = ?');
    $stmt->execute([$id]);
    $path = $stmt->fetchColumn();
    if (!is_string($path) || !preg_match('#^storage/feedback/[a-f0-9]{40}\.(jpg|png|webp|mp4|webm|mov)$#', $path)) {
        json_response(['error' => 'Lampiran feedback tidak ditemukan.'], 404);
    }
    $file = dirname(__DIR__) . '/' . $path;
    if (!is_file($file)) {
        json_response(['error' => 'File lampiran tidak tersedia.'], 404);
    }
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file);
    if (
        !in_array($mime, ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'], true)
    ) {
        error_log("KU-KISS: tipe lampiran feedback tidak valid untuk feedback $id");
        json_response(['error' => 'File lampiran tidak valid.'], 500);
    }
    header('Content-Type: ' . $mime);
    header('Content-Disposition: inline; filename="feedback-' . (int) $id . '"');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    readfile($file);
    exit();
}

// Checkout membuat pesanan dan detailnya dalam transaksi database, termasuk
// validasi batch, produk, metode pengambilan, ongkir, dan bukti pembayaran.
function order_create(array $user): never
{
    csrf_check();
    $rawItems = json_decode((string) ($_POST['items'] ?? ''), true);
    if (!is_array($rawItems) || count($rawItems) < 1 || count($rawItems) > 50) {
        json_response(['error' => 'Keranjang tidak valid.'], 422);
    }
    $validatedItems = [];
    $seen = [];
    foreach ($rawItems as $item) {
        if (!is_array($item)) {
            json_response(['error' => 'Item pesanan tidak valid.'], 422);
        }
        $productId = positive_int($item['id'] ?? null, 'Produk');
        $quantity = positive_int($item['quantity'] ?? null, 'Jumlah', 100);
        if ($productId < 1 || $quantity < 1 || isset($seen[$productId])) {
            json_response(['error' => 'Item atau jumlah pesanan tidak valid.'], 422);
        }
        $seen[$productId] = true;
        $validatedItems[] = ['id' => $productId, 'quantity' => $quantity];
    }
    $mode = $_POST['mode'] ?? '';
    if (!in_array($mode, ['delivery', 'pickup'], true)) {
        json_response(['error' => 'Metode pengambilan tidak valid.'], 422);
    }
    $shipping = 0;
    $districtId = null;
    $address = '';
    if ($mode === 'delivery') {
        $districtId = positive_int($_POST['district_id'] ?? null, 'Wilayah');
        if ($districtId < 1) {
            json_response(['error' => 'Pilih wilayah pengantaran yang tersedia.'], 422);
        }
        $districtStmt = db()->prepare(
            'SELECT nama_wilayah AS name, ongkir AS shipping_fee
       FROM wilayah_ongkir WHERE id_wilayah = ? AND aktif = TRUE',
        );
        $districtStmt->execute([$districtId]);
        $district = $districtStmt->fetch();
        if (!$district) {
            json_response(
                ['error' => 'Wilayah pengantaran tidak tersedia. Muat ulang halaman lalu pilih wilayah lain.'],
                409,
            );
        }
        $shipping = (int) $district['shipping_fee'];
        $streetAddress = valid_text($_POST['address'] ?? '', 'Alamat', 900);
        $address = $district['name'] . "\n" . $streetAddress;
    }
    $proofPath = uploaded_image('proof', 'storage/payments', true);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $items = [];
        $subtotal = 0;
        foreach ($validatedItems as $item) {
            $productId = $item['id'];
            $quantity = $item['quantity'];
            $stmt = $pdo->prepare(
                'SELECT id_produk AS id, nama_produk AS name, harga AS price
         FROM produk WHERE id_produk = ? FOR UPDATE',
            );
            $stmt->execute([$productId]);
            $product = $stmt->fetch();
            if (!$product) {
                throw new ApiException('Salah satu produk sudah tidak tersedia.', 409);
            }
            $items[] = ['product' => $product, 'quantity' => $quantity];
            $subtotal += (int) $product['price'] * $quantity;
        }

        $batchStmt = $pdo->query(
            "SELECT id_batch FROM batch_po
       WHERE status_batch = 'dibuka' AND tanggal_buka <= CURRENT_DATE AND tanggal_tutup >= CURRENT_DATE
       ORDER BY tanggal_buka DESC, id_batch DESC
       LIMIT 1 FOR UPDATE",
        );
        $batchId = $batchStmt->fetchColumn();
        if (!$batchId) {
            throw new ApiException(
                'Pemesanan sedang tidak dibuka. Silakan coba lagi saat ada batch PO yang aktif.',
                409,
            );
        }

        $orderCode = 'K' . date('ymdHis') . strtoupper(bin2hex(random_bytes(3)));
        $stmt = $pdo->prepare(
            'INSERT INTO pesanan
         (kode_pesanan, id_pelanggan, id_admin, id_batch, id_wilayah, metode_pengambilan,
          status_pesanan, status_pembayaran, metode_pembayaran, total_harga,
          alamat_pengiriman, ongkir, bukti_pembayaran)
       VALUES (?, ?, NULL, ?, ?, ?, \'Diproses\', \'Belum Dibayar\', \'QRIS\', ?, ?, ?, ?)
       RETURNING id_pesanan',
        );
        $stmt->execute([
            $orderCode,
            $user['id'],
            $batchId,
            $districtId,
            $mode,
            $subtotal + $shipping,
            $address,
            $shipping,
            $proofPath,
        ]);
        $orderId = (int) $stmt->fetchColumn();
        $insertItem = $pdo->prepare(
            'INSERT INTO detail_pesanan (id_pesanan, id_produk, jumlah, subtotal) VALUES (?, ?, ?, ?)',
        );
        foreach ($items as $item) {
            $product = $item['product'];
            $quantity = $item['quantity'];
            $insertItem->execute([$orderId, $product['id'], $quantity, (int) $product['price'] * $quantity]);
        }
        notify_admins(
            $pdo,
            $orderId,
            null,
            'order_created',
            'Pesanan baru',
            'Pesanan #' . $orderId . ' menunggu verifikasi pembayaran.',
        );
        $pdo->commit();
        json_response(
            ['message' => 'Pesanan berhasil dibuat dan menunggu verifikasi pembayaran.', 'order_id' => $orderId],
            201,
        );
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ($proofPath) {
            $fullPath = dirname(__DIR__) . '/' . $proofPath;
            if (is_file($fullPath) && !unlink($fullPath)) {
                error_log("KU-KISS: gagal membersihkan bukti $proofPath");
            }
        }
        throw $error;
    }
}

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
    json_response(['message' => 'Batch PO berhasil ditutup.']);
}

// Memproses verifikasi pembayaran, perubahan status pesanan, atau penyelesaian
// refund oleh admin setelah dana benar-benar dikembalikan secara manual.
function update_order(string $action, array $user): never
{
    csrf_check();
    $data = request_data();
    $id = positive_int($data['id'] ?? null, 'ID pesanan');
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            'SELECT id_pesanan AS id, id_pelanggan AS customer_id,
              status_pembayaran AS payment_status,
              status_pesanan AS status, status_refund AS refund_status
       FROM pesanan WHERE id_pesanan = ? FOR UPDATE',
        );
        $stmt->execute([$id]);
        $order = $stmt->fetch();
        if (!$order) {
            throw new ApiException('Pesanan tidak ditemukan.', 404);
        }

        if ($action === 'payment') {
            if ($order['status'] === 'Dibatalkan' && $order['payment_status'] === 'Belum Dibayar') {
                throw new ApiException('Pesanan sudah dibatalkan dan tidak perlu diverifikasi lagi.', 409);
            }
            if ($order['payment_status'] !== 'Belum Dibayar') {
                throw new ApiException('Status pembayaran sudah diproses.', 409);
            }
            $decision = $data['decision'] ?? '';
            if (!in_array($decision, ['approve', 'reject'], true)) {
                throw new ApiException('Keputusan pembayaran tidak valid.', 422);
            }
            if ($decision === 'approve') {
                $pdo->prepare(
                    'UPDATE pesanan SET status_pembayaran = \'Lunas\', alasan_penolakan = NULL, id_admin = ? WHERE id_pesanan = ?',
                )->execute([$user['id'], $id]);
                notify_customer(
                    $pdo,
                    (int) $order['customer_id'],
                    $id,
                    'payment_approved',
                    'Pembayaran diverifikasi',
                    'Pembayaran pesanan #' . $id . ' telah diverifikasi.',
                );
            } else {
                $reason = valid_text($data['reason'] ?? '', 'Alasan penolakan', 300);
                $pdo->prepare(
                    'UPDATE pesanan SET status_pembayaran = \'Ditolak\', status_pesanan = \'Dibatalkan\',
                              alasan_penolakan = ?, id_admin = ? WHERE id_pesanan = ?',
                )->execute([$reason, $user['id'], $id]);
                notify_customer(
                    $pdo,
                    (int) $order['customer_id'],
                    $id,
                    'payment_rejected',
                    'Pembayaran ditolak',
                    'Pembayaran pesanan #' . $id . ' ditolak: ' . $reason,
                );
            }
        } elseif ($action === 'refund') {
            if (
                $order['status'] !== 'Dibatalkan' ||
                $order['payment_status'] !== 'Lunas' ||
                $order['refund_status'] !== 'Menunggu'
            ) {
                throw new ApiException(
                    'Refund hanya dapat diselesaikan untuk pesanan lunas yang dibatalkan dan menunggu refund.',
                    409,
                );
            }
            $pdo->prepare(
                "UPDATE pesanan SET status_refund = 'Selesai', refund_diproses_pada = CURRENT_TIMESTAMP, id_admin = ?
         WHERE id_pesanan = ?",
            )->execute([$user['id'], $id]);
            notify_customer(
                $pdo,
                (int) $order['customer_id'],
                $id,
                'refund_completed',
                'Refund telah diproses',
                'Refund pesanan #' . $id . ' telah dikonfirmasi selesai oleh admin.',
            );
        } else {
            if ($order['payment_status'] !== 'Lunas') {
                throw new ApiException('Status pesanan hanya bisa diubah setelah pembayaran diverifikasi.', 409);
            }
            $next = ['Diproses' => 'Siap Diambil', 'Siap Diambil' => 'Selesai'];
            if (!isset($next[$order['status']]) || $data['status'] !== $next[$order['status']]) {
                throw new ApiException('Perubahan status pesanan tidak valid.', 422);
            }
            $pdo->prepare('UPDATE pesanan SET status_pesanan = ?, id_admin = ? WHERE id_pesanan = ?')->execute([
                $data['status'],
                $user['id'],
                $id,
            ]);
            notify_customer(
                $pdo,
                (int) $order['customer_id'],
                $id,
                'order_status',
                'Status pesanan diperbarui',
                'Status pesanan #' . $id . ' sekarang: ' . $data['status'] . '.',
            );
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
    json_response(['message' => 'Pesanan berhasil diperbarui.']);
}

// Menyimpan perubahan nama dan nomor telepon pada profil pelanggan.
function update_profile(array $user): never
{
    csrf_check();
    $data = $_POST ?: request_data();
    $name = valid_text($data['name'] ?? '', 'Nama', 100);
    if ($user['role'] === 'admin') {
        db()
            ->prepare('UPDATE admin SET nama = ? WHERE id_admin = ?')
            ->execute([$name, $user['id']]);
        $_SESSION['user'] = user_record((int) $user['id'], 'admin');
        json_response(['user' => $_SESSION['user'], 'message' => 'Profil berhasil disimpan.']);
    }
    $phone = valid_text($data['phone'] ?? '', 'Nomor handphone', 20, false);
    $photoPath = uploaded_image('photo', 'public/uploads/profiles');
    $existing = user_record((int) $user['id'], 'customer');
    $nextPhoto = $photoPath ?? $existing['photo_path'];
    try {
        db()
            ->prepare('UPDATE pelanggan SET nama = ?, no_telp = ?, foto = ? WHERE id_pelanggan = ?')
            ->execute([$name, $phone, $nextPhoto, $user['id']]);
    } catch (Throwable $error) {
        if ($photoPath) {
            remove_public_upload($photoPath);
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
    $table = $user['role'] === 'admin' ? 'admin' : 'pelanggan';
    $idColumn = $user['role'] === 'admin' ? 'id_admin' : 'id_pelanggan';
    $stmt = db()->prepare("SELECT password FROM $table WHERE $idColumn = ?");
    $stmt->execute([$user['id']]);
    $hash = $stmt->fetchColumn();
    if (!$hash || !password_verify($current, $hash)) {
        json_response(['error' => 'Password saat ini tidak sesuai.'], 422);
    }
    db()
        ->prepare("UPDATE $table SET password = ? WHERE $idColumn = ?")
        ->execute([password_hash($next, PASSWORD_DEFAULT), $user['id']]);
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
        ->prepare('UPDATE pelanggan SET foto = NULL WHERE id_pelanggan = ?')
        ->execute([$user['id']]);
    remove_public_upload($existing['photo_path']);
    $_SESSION['user'] = user_record((int) $user['id'], 'customer');
    json_response(['user' => $_SESSION['user'], 'message' => 'Foto profil berhasil dihapus.']);
}

// Mengirim bukti pembayaran hanya kepada pemilik pesanan atau admin.
function payment_proof(array $user): never
{
    $id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
    if (!$id) {
        json_response(['error' => 'ID pesanan tidak valid.'], 422);
    }
    $stmt = db()->prepare('SELECT id_pelanggan, bukti_pembayaran FROM pesanan WHERE id_pesanan = ?');
    $stmt->execute([$id]);
    $order = $stmt->fetch();
    if (!$order || ($user['role'] !== 'admin' && (int) $order['id_pelanggan'] !== (int) $user['id'])) {
        json_response(['error' => 'Bukti pembayaran tidak ditemukan.'], 404);
    }
    $path = dirname(__DIR__) . '/' . $order['bukti_pembayaran'];
    if (!is_file($path)) {
        json_response(['error' => 'File bukti pembayaran tidak tersedia.'], 404);
    }
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($path);
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
        error_log("KU-KISS: tipe bukti pembayaran tidak valid untuk pesanan $id");
        json_response(['error' => 'File bukti pembayaran tidak valid.'], 500);
    }
    header('Content-Type: ' . $mime);
    header('Content-Disposition: inline; filename="bukti-pembayaran-' . (int) $id . '"');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    readfile($path);
    exit();
}

require __DIR__ . '/routes.php';
