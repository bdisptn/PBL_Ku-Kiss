<?php
// Menyediakan ringkasan dashboard admin dari transaksi dan data operasional.
function admin_summary(array $admin): array
{
    $orders = order_list(null);
    $expenses = db()
        ->query(
            'SELECT id_pengeluaran AS id, id_pesanan AS order_id,
            id_batch AS batch_id, id_bahan AS ingredient_id,
            jenis_pengeluaran AS type, is_belanja_rekap AS batch_purchase,
            tanggal_pengeluaran AS expense_date,
            COALESCE(keterangan, \'\') AS description, total_pengeluaran AS amount,
            jumlah_bahan AS quantity, satuan_bahan AS unit
     FROM pengeluaran ORDER BY tanggal_pengeluaran DESC, id_pengeluaran DESC',
        )
        ->fetchAll();
    $products = product_list(true);
    $feedback = db()->prepare(
        "SELECT f.id_feedback AS id, COALESCE(p.nama, p.username) AS customer_name,
            f.id_pesanan AS order_id, f.pesan AS message,
            f.laporan_kerusakan AS damage_report,
            f.lampiran_path AS attachment_path, f.tanggal_feedback AS created_at,
            n.id_notifikasi AS notification_id, n.dibaca_pada AS read_at
     FROM feedback f
     JOIN pengguna p ON p.id_pengguna = f.id_pelanggan AND p.role = 'customer'
     LEFT JOIN notifikasi_aplikasi n
       ON n.id_feedback = f.id_feedback AND n.id_admin = ?
     ORDER BY f.tanggal_feedback DESC, f.id_feedback DESC",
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
        $item['damage_report'] = (bool) $item['damage_report'];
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
        $expense['order_id'] = $expense['order_id'] === null ? null : (int) $expense['order_id'];
        $expense['ingredient_id'] = $expense['ingredient_id'] === null ? null : (int) $expense['ingredient_id'];
        $expense['amount'] = (float) $expense['amount'];
        $expense['quantity'] = $expense['quantity'] === null ? null : (float) $expense['quantity'];
        $expense['batch_purchase'] = filter_var($expense['batch_purchase'], FILTER_VALIDATE_BOOLEAN);
    }
    unset($expense);
    return [
        'orders' => $orders,
        'popular_products' => popular_product_list(),
        'expenses' => $expenses,
        'products' => $products,
        'categories' => category_list(),
        'ingredients' => ingredient_list(),
        'recipes' => recipe_list(),
        'batches' => batch_list(),
        'batch_product_recap' => batch_product_recap(),
        'batch_material_recap' => batch_material_recap(),
        'feedback' => $feedback,
        'notifications' => notification_list($admin),
    ];
}
