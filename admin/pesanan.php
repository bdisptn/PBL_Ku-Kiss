<?php
require_once __DIR__ . '/../koneksi/database.php';
require_once __DIR__ . '/auth.php';
check_admin_login();

$pdo = db();
$payment_statuses = ['Belum Lunas', 'Lunas'];
$order_statuses = ['Sedang Dikerjakan', 'Siap Diambil', 'Selesai'];

// Update Status Pembayaran atau Pesanan
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['update_status'])) {
    $id_pesanan = filter_var($_POST['id_pesanan'] ?? null, FILTER_VALIDATE_INT);
    $status_pembayaran = $_POST['status_pembayaran'] ?? '';
    $status_pesanan = $_POST['status_pesanan'] ?? '';
    $id_admin = $_SESSION['admin_id'];

    if (
        $id_pesanan === false
        || $id_pesanan < 1
        || !in_array($status_pembayaran, $payment_statuses, true)
        || !in_array($status_pesanan, $order_statuses, true)
    ) {
        http_response_code(400);
        exit('Data status pesanan tidak valid.');
    }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            'UPDATE pesanan
             SET status_pembayaran = ?, status_pesanan = ?, id_admin = ?
             WHERE id_pesanan = ?'
        );
        $stmt->execute([$status_pembayaran, $status_pesanan, $id_admin, $id_pesanan]);

        if ($stmt->rowCount() === 0) {
            $pdo->rollBack();
            http_response_code(404);
            exit('Pesanan tidak ditemukan.');
        }

        $isi_pesan = "Status pesanan ID #$id_pesanan diperbarui: Pembayaran ($status_pembayaran), Pesanan ($status_pesanan)";
        $stmt_notif = $pdo->prepare(
            "INSERT INTO notifikasi (id_pesanan, jenis_notifikasi, isi_pesan, status_kirim)
             VALUES (?, 'update_status', ?, 'menunggu')"
        );
        $stmt_notif->execute([$id_pesanan, $isi_pesan]);
        $pdo->commit();
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    header('Location: pesanan.php');
    exit();
}

// Ambil Daftar Pesanan Beserta Data Pelanggan
$query = "SELECT p.*, pl.nama AS nama_pelanggan, pl.no_telp, b.nama_batch 
          FROM pesanan p 
          LEFT JOIN pelanggan pl ON p.id_pelanggan = pl.id_pelanggan 
          LEFT JOIN batch_po b ON p.id_batch = b.id_batch 
          ORDER BY p.id_pesanan DESC";
$pesanan_list = $pdo->query($query)->fetchAll();
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Kelola Pesanan - MANIS Ku-Kiss</title>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-gray-50">
    <div class="flex min-h-screen">
        <div class="w-64 bg-amber-900 text-white p-6">
            <h1 class="text-xl font-bold mb-8">Ku-Kiss Admin</h1>
            <nav class="space-y-4">
                <a href="produk.php" class="block py-2 px-4 hover:bg-amber-800 rounded">Kelola Produk</a>
                <a href="batch.php" class="block py-2 px-4 hover:bg-amber-800 rounded">Kelola Batch PO</a>
                <a href="pesanan.php" class="block py-2 px-4 bg-amber-800 rounded font-semibold">Kelola Pesanan</a>
                <a href="pengeluaran.php" class="block py-2 px-4 hover:bg-amber-800 rounded">Kelola Pengeluaran</a>
                <a href="logout.php" class="block py-2 px-4 text-red-300 hover:bg-amber-800 rounded">Logout</a>
            </nav>
        </div>

        <div class="flex-1 p-8">
            <h2 class="text-2xl font-bold mb-6 text-gray-800">Manajemen Transactions & Pesanan Masuk</h2>

            <div class="bg-white rounded-lg shadow-sm border overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead class="bg-amber-100 text-amber-900">
                        <tr>
                            <th class="p-4 border-b">Kode Pesanan</th>
                            <th class="p-4 border-b">Pelanggan</th>
                            <th class="p-4 border-b">Metode / Tgl Ambil</th>
                            <th class="p-4 border-b">Total</th>
                            <th class="p-4 border-b">Status Pembayaran</th>
                            <th class="p-4 border-b">Status Pesanan</th>
                            <th class="p-4 border-b">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ($pesanan_list as $row): ?>
                        <tr class="border-b hover:bg-gray-50 text-sm">
                            <td class="p-4 font-bold text-amber-900"><?= htmlspecialchars($row['kode_pesanan']) ?></td>
                            <td class="p-4">
                                <div class="font-semibold"><?= htmlspecialchars($row['nama_pelanggan'] ?? '-', ENT_QUOTES, 'UTF-8') ?></div>
                                <div class="text-gray-500 text-xs"><?= htmlspecialchars($row['no_telp'] ?? '', ENT_QUOTES, 'UTF-8') ?></div>
                            </td>
                            <td class="p-4">
                                <div><?= htmlspecialchars($row['metode_pengambilan'], ENT_QUOTES, 'UTF-8') ?></div>
                                <div class="text-gray-500 text-xs">
                                    <?= $row['tanggal_ambil'] ? date('d M Y', strtotime($row['tanggal_ambil'])) : '-' ?>
                                </div>
                            </td>
                            <td class="p-4 font-semibold">Rp <?= number_format($row['total_harga'], 0, ',', '.') ?></td>
                            <?php $form_id = 'update-status-' . (int) $row['id_pesanan']; ?>
                                <td class="p-4">
                                    <select form="<?= $form_id ?>" name="status_pembayaran" class="p-1 border rounded text-xs font-semibold">
                                        <?php foreach ($payment_statuses as $status): ?>
                                            <option value="<?= $status ?>" <?= $row['status_pembayaran'] === $status ? 'selected' : '' ?>>
                                                <?= htmlspecialchars($status, ENT_QUOTES, 'UTF-8') ?>
                                            </option>
                                        <?php endforeach; ?>
                                    </select>
                                </td>
                                <td class="p-4">
                                    <select form="<?= $form_id ?>" name="status_pesanan" class="p-1 border rounded text-xs font-semibold">
                                        <?php foreach ($order_statuses as $status): ?>
                                            <option value="<?= $status ?>" <?= $row['status_pesanan'] === $status ? 'selected' : '' ?>>
                                                <?= htmlspecialchars($status, ENT_QUOTES, 'UTF-8') ?>
                                            </option>
                                        <?php endforeach; ?>
                                    </select>
                                </td>
                                <td class="p-4">
                                    <form id="<?= $form_id ?>" action="" method="POST">
                                        <input type="hidden" name="id_pesanan" value="<?= (int) $row['id_pesanan'] ?>">
                                        <button type="submit" name="update_status" class="bg-amber-600 text-white px-3 py-1 rounded text-xs font-bold hover:bg-amber-700">Update</button>
                                    </form>
                                </td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</body>
</html>