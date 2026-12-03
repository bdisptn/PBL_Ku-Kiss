<?php
// Mengambil notifikasi yang ditujukan ke akun aktif.
function notification_list(array $user): array
{
    $recipientColumn = $user['role'] === 'admin' ? 'id_admin' : 'id_pelanggan';
    $evidenceNotificationFilter =
        $user['role'] === 'customer'
            ? " AND (n.jenis_notifikasi <> 'order_evidence_uploaded' OR NOT EXISTS (
                SELECT 1 FROM notifikasi_aplikasi newer
                WHERE newer.id_pelanggan = n.id_pelanggan
                  AND newer.id_pesanan = n.id_pesanan
                  AND newer.jenis_notifikasi = n.jenis_notifikasi
                  AND newer.id_notifikasi > n.id_notifikasi
            ))"
            : '';
    $stmt = db()->prepare(
        'SELECT n.id_notifikasi AS id, n.jenis_notifikasi AS type, n.judul AS title,
            n.isi_pesan AS message, n.id_pesanan AS order_id, n.id_feedback AS feedback_id,
            n.dibuat_pada AS created_at, n.dibaca_pada AS read_at
     FROM notifikasi_aplikasi n WHERE n.' .
            $recipientColumn .
            ' = ?
     ' .
            $evidenceNotificationFilter .
            ' ORDER BY n.dibuat_pada DESC, n.id_notifikasi DESC LIMIT 100',
    );
    $stmt->execute([$user['id']]);
    $items = $stmt->fetchAll();
    foreach ($items as &$item) {
        $item['id'] = (int) $item['id'];
        if ($item['order_id'] !== null) {
            $item['order_id'] = (int) $item['order_id'];
        }
        if ($item['feedback_id'] !== null) {
            $item['feedback_id'] = (int) $item['feedback_id'];
        }
    }
    unset($item);
    return $items;
}

// Membuat notifikasi untuk seluruh admin terkait pesanan atau feedback.
function notify_admins(PDO $pdo, ?int $orderId, ?int $feedbackId, string $type, string $title, string $message): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO notifikasi_aplikasi
       (id_admin, id_pesanan, id_feedback, jenis_notifikasi, judul, isi_pesan)
     SELECT id_pengguna, ?, ?, ?, ?, ? FROM pengguna WHERE role = \'admin\'',
    );
    $stmt->execute([$orderId, $feedbackId, $type, $title, $message]);
}

// Mengirim notifikasi aplikasi ke satu pelanggan.
function notify_customer(PDO $pdo, int $customerId, ?int $orderId, string $type, string $title, string $message): void
{
    $pdo->prepare(
        'INSERT INTO notifikasi_aplikasi
       (id_pelanggan, id_pesanan, jenis_notifikasi, judul, isi_pesan)
     VALUES (?, ?, ?, ?, ?)',
    )->execute([$customerId, $orderId, $type, $title, $message]);
}

// Mengirim pemberitahuan yang sama ke seluruh pelanggan.
function notify_customers(PDO $pdo, string $type, string $title, string $message): void
{
    $pdo->prepare(
        'INSERT INTO notifikasi_aplikasi
       (id_pelanggan, jenis_notifikasi, judul, isi_pesan)
     SELECT id_pengguna, ?, ?, ? FROM pengguna WHERE role = \'customer\'',
    )->execute([$type, $title, $message]);
}

// Menandai satu notifikasi atau seluruh notifikasi akun sebagai telah dibaca.
function mark_notification_read(array $user, bool $all = false): never
{
    csrf_check();
    $column = $user['role'] === 'admin' ? 'id_admin' : 'id_pelanggan';
    if ($all) {
        db()
            ->prepare(
                'UPDATE notifikasi_aplikasi SET dibaca_pada = CURRENT_TIMESTAMP
       WHERE ' .
                    $column .
                    ' = ? AND dibaca_pada IS NULL',
            )
            ->execute([$user['id']]);
        json_response(['message' => 'Semua notifikasi ditandai sudah dibaca.']);
    }
    $data = request_data();
    $id = positive_int($data['id'] ?? null, 'ID notifikasi');
    if ($id < 1) {
        throw new ApiException('ID notifikasi tidak valid.', 422);
    }
    $stmt = db()->prepare(
        'UPDATE notifikasi_aplikasi SET dibaca_pada = COALESCE(dibaca_pada, CURRENT_TIMESTAMP)
     WHERE id_notifikasi = ? AND ' .
            $column .
            ' = ?',
    );
    $stmt->execute([$id, $user['id']]);
    if ($stmt->rowCount() < 1) {
        throw new ApiException('Notifikasi tidak ditemukan.', 404);
    }
    json_response(['message' => 'Notifikasi ditandai sudah dibaca.']);
}

// Menandai notifikasi pada bagian admin yang sedang dibuka sebagai telah dibaca.
function mark_admin_section_notifications_read(array $admin): never
{
    csrf_check();
    $section = request_data()['section'] ?? '';
    $typesBySection = [
        'orders' => ['order_created', 'order_cancelled'],
        'feedback' => ['feedback'],
    ];
    if ($section === 'notifications') {
        $stmt = db()->prepare(
            'UPDATE notifikasi_aplikasi SET dibaca_pada = CURRENT_TIMESTAMP
       WHERE id_admin = ? AND dibaca_pada IS NULL',
        );
        $stmt->execute([$admin['id']]);
    } elseif (isset($typesBySection[$section])) {
        $types = $typesBySection[$section];
        $placeholders = implode(', ', array_fill(0, count($types), '?'));
        $stmt = db()->prepare(
            'UPDATE notifikasi_aplikasi SET dibaca_pada = CURRENT_TIMESTAMP
       WHERE id_admin = ? AND dibaca_pada IS NULL
         AND jenis_notifikasi IN (' .
                $placeholders .
                ')',
        );
        $stmt->execute([$admin['id'], ...$types]);
    } else {
        throw new ApiException('Bagian notifikasi tidak valid.', 422);
    }
    json_response(['message' => 'Notifikasi pada halaman ini ditandai sudah dibaca.', 'updated' => $stmt->rowCount()]);
}
