<?php
// Memvalidasi dan menerima lampiran feedback pelanggan.
function feedback_attachment(bool $required = false): ?string
{
    if (!isset($_FILES['attachment']) || $_FILES['attachment']['error'] === UPLOAD_ERR_NO_FILE) {
        if ($required) {
            throw new ApiException('Lampirkan foto atau video sebagai bukti kerusakan.', 422);
        }
        return null;
    }
    $file = $_FILES['attachment'];
    if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
        throw new ApiException('Lampiran gagal diunggah. Silakan coba lagi.', 422);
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
        throw new ApiException('Pilih foto JPG/PNG/WebP (maks. 1 MB) atau video MP4/WebM/MOV (maks. 2 MB).', 422);
    }
    if (str_starts_with($mime, 'image/')) {
        $image = @getimagesize($file['tmp_name']);
        if (!$image || $image['mime'] !== $mime) {
            throw new ApiException('File foto tidak valid.', 422);
        }
    }
    $folder = 'storage/feedback';
    $directory = dirname(__DIR__) . '/' . $folder;
    if (!is_dir($directory) && !mkdir($directory, 0750, true) && !is_dir($directory)) {
        error_log("KU-KISS: gagal membuat direktori upload $directory");
        throw new ApiException('Penyimpanan lampiran tidak tersedia.', 500);
    }
    $name = bin2hex(random_bytes(20)) . '.' . $types[$mime][0];
    if (!move_uploaded_file($file['tmp_name'], $directory . '/' . $name)) {
        error_log("KU-KISS: gagal menyimpan lampiran di $directory");
        throw new ApiException('Lampiran gagal disimpan.', 500);
    }
    return $folder . '/' . $name;
}

// Menyimpan feedback pelanggan, lampiran privat, dan notifikasi admin.
function create_feedback(array $user): never
{
    csrf_check();
    $data = $_POST ?: request_data();
    $message = valid_text($data['message'] ?? '', 'Pesan feedback', 2000);
    $damageValue = $data['damage_report'] ?? '0';
    if (!in_array($damageValue, ['0', '1'], true)) {
        json_response(['error' => 'Status laporan kerusakan tidak valid.'], 422);
    }
    $damageReport = $damageValue === '1';
    $orderId = null;
    if (isset($data['order_id']) && $data['order_id'] !== '' && $data['order_id'] !== null) {
        $orderId = positive_int($data['order_id'], 'ID pesanan');
        if ($orderId < 1) {
            json_response(['error' => 'ID pesanan tidak valid.'], 422);
        }
    }
    $pdo = db();
    $pdo->beginTransaction();
    $attachment = null;
    try {
        if ($orderId !== null) {
            $stmt = $pdo->prepare(
                'SELECT metode_pengambilan AS fulfillment,
                        bukti_sebelum_path, bukti_sesudah_path
           FROM pesanan WHERE id_pesanan = ? AND id_pelanggan = ? FOR UPDATE',
            );
            $stmt->execute([$orderId, $user['id']]);
            $order = $stmt->fetch();
            if (!$order) {
                throw new ApiException('Pesanan tidak ditemukan untuk akun ini.', 404);
            }
            $feedbackEvidence = $order['fulfillment'] === 'pickup'
                ? $order['bukti_sebelum_path']
                : $order['bukti_sesudah_path'];
            if (!$feedbackEvidence) {
                throw new ApiException(
                    $order['fulfillment'] === 'pickup'
                        ? 'Feedback pesanan dapat dikirim setelah bukti sebelum diterima diunggah admin.'
                        : 'Feedback pesanan dapat dikirim setelah bukti akhir pengantaran diunggah admin.',
                    409,
                );
            }
            $stmt = $pdo->prepare(
                'SELECT CASE WHEN EXISTS (
                   SELECT 1 FROM feedback WHERE id_pesanan = ?
               ) THEN 1 ELSE 0 END',
            );
            $stmt->execute([$orderId]);
            if ($stmt->fetchColumn()) {
                throw new ApiException('Anda sudah mengirim feedback untuk pesanan ini.', 409);
            }
        }
        $attachment = feedback_attachment($damageReport);
        $stmt = $pdo->prepare(
            'INSERT INTO feedback (id_pelanggan, id_pesanan, pesan, lampiran_path, laporan_kerusakan)
       VALUES (?, ?, ?, ?, ?) RETURNING id_feedback',
        );
        $stmt->bindValue(1, (int) $user['id'], PDO::PARAM_INT);
        $stmt->bindValue(2, $orderId, $orderId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
        $stmt->bindValue(3, $message, PDO::PARAM_STR);
        $stmt->bindValue(4, $attachment, $attachment === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
        $stmt->bindValue(5, $damageReport, PDO::PARAM_BOOL);
        $stmt->execute();
        $feedbackId = (int) $stmt->fetchColumn();
        notify_admins(
            $pdo,
            $orderId,
            $feedbackId,
            'feedback',
            $damageReport ? 'Laporan kerusakan pesanan' : 'Feedback pelanggan baru',
            ($damageReport ? 'Laporan kerusakan dari ' : 'Feedback baru dari ') . ($user['name'] ?? 'pelanggan') . '.',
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
        if (in_array($order['status'], ['Pesanan telah diambil', 'Selesai', 'Dibatalkan'], true)) {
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

// Menyimpan bukti foto sebelum pesanan dikirim/diterima dan setelah pengantaran.
function save_order_evidence(): never
{
    csrf_check();
    $id = positive_int($_POST['order_id'] ?? null, 'ID pesanan');
    $stage = $_POST['stage'] ?? '';
    if ($id < 1 || !in_array($stage, ['before', 'after'], true)) {
        throw new ApiException('Pesanan atau tahap bukti tidak valid.', 422);
    }
    $column = $stage === 'before' ? 'bukti_sebelum_path' : 'bukti_sesudah_path';
    $pdo = null;
    $path = null;
    try {
        $pdo = db();
        $pdo->beginTransaction();
        $stmt = $pdo->prepare(
            'SELECT id_pelanggan AS customer_id, status_pesanan AS status,
                    metode_pengambilan AS fulfillment,
                    status_pembayaran AS payment_status, ' . $column . ' AS old_path,
                    CASE WHEN EXISTS (
                        SELECT 1 FROM feedback WHERE id_pesanan = pesanan.id_pesanan
                    ) THEN 1 ELSE 0 END AS has_feedback
             FROM pesanan WHERE id_pesanan = ? FOR UPDATE',
        );
        $stmt->execute([$id]);
        $order = $stmt->fetch();
        if (!$order) {
            throw new ApiException('Pesanan tidak ditemukan.', 404);
        }
        if ($order['status'] === 'Dibatalkan' || $order['payment_status'] === 'Ditolak') {
            throw new ApiException('Bukti proses tidak dapat diunggah untuk pesanan yang dibatalkan atau ditolak.', 409);
        }
        if ($stage === 'after' && $order['fulfillment'] === 'pickup') {
            throw new ApiException('Bukti setelah dikirim tidak berlaku untuk pesanan pick-up.', 422);
        }
        $path = uploaded_image('image', 'storage/evidence', true, 1024 * 1024, 'Foto bukti wajib diunggah.');
        $pdo->prepare('UPDATE pesanan SET ' . $column . ' = ? WHERE id_pesanan = ?')->execute([$path, $id]);
        $feedbackEvidenceUploaded =
            $stage === 'after' || ($stage === 'before' && $order['fulfillment'] === 'pickup');
        if ($feedbackEvidenceUploaded) {
            $pdo->prepare(
                "DELETE FROM notifikasi_aplikasi
                 WHERE id_pelanggan = ? AND id_pesanan = ? AND jenis_notifikasi = 'order_evidence_uploaded'",
            )->execute([(int) $order['customer_id'], $id]);
            $evidenceLabel = $order['fulfillment'] === 'pickup'
                ? 'bukti sebelum pesanan diambil'
                : 'bukti akhir pesanan';
            $message = (bool) $order['has_feedback']
                ? "Admin telah mengunggah $evidenceLabel #$id. Buka detail pesanan untuk melihat foto."
                : "Admin telah mengunggah $evidenceLabel #$id. Buka detail pesanan untuk melihat foto dan memberikan feedback.";
            notify_customer(
                $pdo,
                (int) $order['customer_id'],
                $id,
                'order_evidence_uploaded',
                'Bukti pesanan telah diunggah',
                $message,
            );
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo instanceof PDO && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if (is_string($path)) {
            remove_private_upload($path);
        }
        throw $error;
    }
    $oldPath = $order['old_path'];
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
    $stmt = db()->prepare(
        'SELECT id_pelanggan, metode_pengambilan AS fulfillment, ' . $column . ' AS image_path
         FROM pesanan WHERE id_pesanan = ?',
    );
    $stmt->execute([$id]);
    $order = $stmt->fetch();
    if (!$order || ($user['role'] !== 'admin' && (int) $order['id_pelanggan'] !== (int) $user['id'])) {
        json_response(['error' => 'Bukti pesanan tidak ditemukan.'], 404);
    }
    if ($stage === 'after' && $order['fulfillment'] === 'pickup') {
        json_response(['error' => 'Bukti setelah dikirim tidak berlaku untuk pesanan pick-up.'], 404);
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

// Mengisi hash bukti lama secara bertahap agar pesanan terdahulu ikut diperiksa.
function backfill_payment_proof_hashes(PDO $pdo): void
{
    $orders = $pdo->query(
        'SELECT id_pesanan, bukti_pembayaran
         FROM pesanan
         WHERE bukti_pembayaran IS NOT NULL AND bukti_pembayaran_hash IS NULL
         ORDER BY id_pesanan',
    )->fetchAll();
    $update = $pdo->prepare(
        'UPDATE pesanan SET bukti_pembayaran_hash = ?
         WHERE id_pesanan = ? AND bukti_pembayaran_hash IS NULL',
    );

    foreach ($orders as $order) {
        $path = (string) $order['bukti_pembayaran'];
        if (!preg_match('#^storage/payments/[a-f0-9]{40}\.(jpg|png|webp)$#', $path)) {
            error_log('KU-KISS: path bukti pembayaran lama tidak valid untuk pesanan ' . (int) $order['id_pesanan']);
            continue;
        }
        $fullPath = dirname(__DIR__) . '/' . $path;
        if (!is_file($fullPath)) {
            error_log('KU-KISS: file bukti pembayaran tidak ditemukan untuk pesanan ' . (int) $order['id_pesanan']);
            continue;
        }
        $hash = hash_file('sha256', $fullPath);
        if ($hash === false) {
            throw new ApiException('Bukti pembayaran tersimpan gagal diverifikasi.', 500);
        }
        $update->execute([$hash, (int) $order['id_pesanan']]);
    }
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
    if ($proofPath === null) {
        throw new ApiException('Bukti pembayaran wajib diunggah.', 422);
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $proofHash = hash_file('sha256', dirname(__DIR__) . '/' . $proofPath);
        if ($proofHash === false) {
            throw new ApiException('Bukti pembayaran gagal diverifikasi.', 500);
        }
        $proofLock = $pdo->prepare('SELECT pg_advisory_xact_lock(7765123, hashtext(?))');
        $proofLock->execute([$proofHash]);
        backfill_payment_proof_hashes($pdo);
        $duplicateCheck = $pdo->prepare(
            'SELECT 1 FROM pesanan WHERE bukti_pembayaran_hash = ? LIMIT 1',
        );
        $duplicateCheck->execute([$proofHash]);
        if ($duplicateCheck->fetchColumn()) {
            throw new ApiException('Foto bukti pembayaran ini sudah pernah digunakan. Unggah bukti yang berbeda.', 409);
        }

        $items = [];
        $subtotal = 0;
        foreach ($validatedItems as $item) {
            $productId = $item['id'];
            $quantity = $item['quantity'];
            $stmt = $pdo->prepare(
                'SELECT id_produk AS id, nama_produk AS name, harga AS price
         FROM produk WHERE id_produk = ? AND aktif = TRUE FOR UPDATE',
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
          alamat_pengiriman, ongkir, bukti_pembayaran, bukti_pembayaran_hash)
       VALUES (?, ?, NULL, ?, ?, ?, \'Diproses\', \'Belum Dibayar\', \'QRIS\', ?, ?, ?, ?, ?)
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
            $proofHash,
        ]);
        $orderId = (int) $stmt->fetchColumn();
        $insertItem = $pdo->prepare(
            'INSERT INTO detail_pesanan
       (id_pesanan, id_produk, nama_produk, harga_satuan, jumlah, subtotal)
       VALUES (?, ?, ?, ?, ?, ?)',
        );
        foreach ($items as $item) {
            $product = $item['product'];
            $quantity = $item['quantity'];
            $unitPrice = (int) $product['price'];
            $insertItem->execute([
                $orderId,
                $product['id'],
                $product['name'],
                $unitPrice,
                $quantity,
                $unitPrice * $quantity,
            ]);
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

// Memproses verifikasi pembayaran, perubahan status pesanan, atau penyelesaian
// pembatalan oleh admin dengan refund maupun tanpa refund.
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
              status_pesanan AS status, status_refund AS refund_status,
              total_harga AS total,
              metode_pengambilan AS fulfillment,
              bukti_sebelum_path AS evidence_before_path,
              bukti_sesudah_path AS evidence_after_path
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
            $resolution = $data['resolution'] ?? 'refunded';
            if (!is_string($resolution) || !in_array($resolution, ['refunded', 'no_refund'], true)) {
                throw new ApiException('Pilih penyelesaian refund yang valid.', 422);
            }
            $canResolveCancellation =
                $order['status'] === 'Dibatalkan' &&
                in_array($order['refund_status'], ['Tidak Ada', 'Menunggu'], true);
            if (!$canResolveCancellation) {
                throw new ApiException('Penyelesaian hanya dapat dipilih untuk pesanan batal yang belum diselesaikan.', 409);
            }
            $refundStatus = $resolution === 'refunded' ? 'Selesai' : 'Tidak Perlu Refund';
            if ($resolution === 'refunded') {
                $pdo->prepare(
                    "UPDATE pesanan
                     SET status_pembayaran = 'Lunas', status_refund = ?,
                         refund_diproses_pada = CURRENT_TIMESTAMP, alasan_penolakan = NULL,
                         id_admin = ?
                     WHERE id_pesanan = ?",
                )->execute([$refundStatus, $user['id'], $id]);
            } else {
                $pdo->prepare(
                    'UPDATE pesanan
                     SET status_refund = ?, refund_diproses_pada = CURRENT_TIMESTAMP, id_admin = ?
                     WHERE id_pesanan = ?',
                )->execute([$refundStatus, $user['id'], $id]);
            }
            if ($resolution === 'refunded' && (float) $order['total'] > 0) {
                $pdo->prepare(
                    "INSERT INTO pengeluaran
                        (id_pesanan, jenis_pengeluaran, keterangan, total_pengeluaran, tanggal_pengeluaran)
                     VALUES (?, 'Refund', ?, ?, CURRENT_DATE)
                     ON CONFLICT DO NOTHING",
                )->execute([$id, 'Refund pesanan #' . $id, $order['total']]);
            }
            notify_customer(
                $pdo,
                (int) $order['customer_id'],
                $id,
                $resolution === 'refunded' ? 'refund_completed' : 'cancellation_completed_no_refund',
                $resolution === 'refunded' ? 'Refund telah diproses' : 'Pembatalan selesai tanpa refund',
                $resolution === 'refunded'
                    ? 'Refund pesanan #' . $id . ' telah dikonfirmasi selesai oleh admin.'
                    : 'Pembatalan pesanan #' . $id . ' selesai tanpa pengembalian dana.',
            );
        } else {
            if ($order['payment_status'] !== 'Lunas') {
                throw new ApiException('Status pesanan hanya bisa diubah setelah pembayaran diverifikasi.', 409);
            }
            $currentStatus = $order['status'];
            if ($order['fulfillment'] === 'delivery' && $currentStatus === 'Siap Diambil') {
                $currentStatus = 'Siap Diantar';
            }
            $next = $order['fulfillment'] === 'delivery'
                ? [
                    'Diproses' => 'Disiapkan',
                    'Disiapkan' => 'Siap Diantar',
                    'Siap Diantar' => 'Sedang Diantar',
                    'Sedang Diantar' => 'Telah Diterima',
                    'Telah Diterima' => 'Selesai',
                    'Siap Diambil' => 'Sedang Diantar',
                ]
                : [
                    'Diproses' => 'Disiapkan',
                    'Disiapkan' => 'Siap Diambil',
                    'Siap Diambil' => 'Pesanan telah diambil',
                    'Pesanan telah diambil' => 'Selesai',
                ];
            if (!isset($next[$currentStatus]) || $data['status'] !== $next[$currentStatus]) {
                throw new ApiException('Perubahan status pesanan tidak valid.', 422);
            }
            $requiresFinalEvidence = $order['fulfillment'] === 'delivery'
                ? in_array($data['status'], ['Telah Diterima', 'Selesai'], true)
                : $data['status'] === 'Pesanan telah diambil';
            if ($requiresFinalEvidence && empty($order['evidence_before_path'])) {
                $message = $order['fulfillment'] === 'pickup'
                    ? 'Unggah bukti sebelum diterima pelanggan sebelum melanjutkan status pesanan.'
                    : 'Unggah bukti sebelum dikirim sebelum melanjutkan status pesanan.';
                throw new ApiException($message, 409);
            }
            if ($requiresFinalEvidence && $order['fulfillment'] === 'delivery' && empty($order['evidence_after_path'])) {
                throw new ApiException('Unggah bukti setelah dikirim sebelum melanjutkan status pesanan.', 409);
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

