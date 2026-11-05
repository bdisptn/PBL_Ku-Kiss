<?php
require_once __DIR__ . '/../koneksi/database.php';
require_once __DIR__ . '/auth.php';
check_admin_login();

$pdo = db();
$batch_statuses = ['dibuka', 'ditutup', 'diproduksi', 'selesai'];
$pesan = '';

// 1. Tambah Batch PO Baru
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['tambah_batch'])) {
    $nama_batch_input = $_POST['nama_batch'] ?? '';
    $nama_batch = is_string($nama_batch_input) ? trim($nama_batch_input) : '';
    $tanggal_buka = $_POST['tanggal_buka'] ?? '';
    $tanggal_tutup = $_POST['tanggal_tutup'] ?? '';
    $tanggal_buka_valid = is_string($tanggal_buka)
        ? DateTimeImmutable::createFromFormat('!Y-m-d', $tanggal_buka)
        : false;
    $tanggal_tutup_valid = is_string($tanggal_tutup)
        ? DateTimeImmutable::createFromFormat('!Y-m-d', $tanggal_tutup)
        : false;

    if (
        $nama_batch === ''
        || strlen($nama_batch) > 100
        || !$tanggal_buka_valid
        || $tanggal_buka_valid->format('Y-m-d') !== $tanggal_buka
        || !$tanggal_tutup_valid
        || $tanggal_tutup_valid->format('Y-m-d') !== $tanggal_tutup
        || $tanggal_tutup < $tanggal_buka
    ) {
        $pesan = 'Nama batch dan rentang tanggal harus valid.';
    } else {
        $stmt = $pdo->prepare(
            "INSERT INTO batch_po (nama_batch, tanggal_buka, tanggal_tutup, status_batch, id_admin)
             VALUES (?, ?, ?, 'dibuka', ?)"
        );
        $stmt->execute([$nama_batch, $tanggal_buka, $tanggal_tutup, $_SESSION['admin_id']]);
        header('Location: batch.php');
        exit();
    }
}

// 2. Ubah status batch sesuai nilai yang diizinkan skema.
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['ubah_status'])) {
    $id_batch = filter_var($_POST['id_batch'] ?? null, FILTER_VALIDATE_INT);
    $status_baru = $_POST['status_batch'] ?? '';

    if ($id_batch === false || $id_batch < 1 || !in_array($status_baru, $batch_statuses, true)) {
        $pesan = 'Status batch tidak valid.';
    } else {
        $stmt = $pdo->prepare('UPDATE batch_po SET status_batch = ? WHERE id_batch = ?');
        $stmt->execute([$status_baru, $id_batch]);
        header('Location: batch.php');
        exit();
    }
}

// 3. Ambil Semua Data Batch
$stmt = $pdo->query("SELECT b.*, a.nama AS nama_admin FROM batch_po b LEFT JOIN admin a ON b.id_admin = a.id_admin ORDER BY b.id_batch DESC");
$batch_list = $stmt->fetchAll();
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Kelola Batch PO - MANIS Ku-Kiss</title>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-gray-50">
    <div class="flex min-h-screen">
        <div class="w-64 bg-amber-900 text-white p-6">
            <h1 class="text-xl font-bold mb-8">Ku-Kiss Admin</h1>
            <nav class="space-y-4">
                <a href="produk.php" class="block py-2 px-4 hover:bg-amber-800 rounded">Kelola Produk</a>
                <a href="batch.php" class="block py-2 px-4 bg-amber-800 rounded font-semibold">Kelola Batch PO</a>
                <a href="pesanan.php" class="block py-2 px-4 hover:bg-amber-800 rounded">Kelola Pesanan</a>
                <a href="pengeluaran.php" class="block py-2 px-4 hover:bg-amber-800 rounded">Kelola Pengeluaran</a>
                <a href="logout.php" class="block py-2 px-4 text-red-300 hover:bg-amber-800 rounded">Logout</a>
            </nav>
        </div>

        <div class="flex-1 p-8">
            <h2 class="text-2xl font-bold mb-6 text-gray-800">Manajemen Periode Pre-Order (Batch PO)</h2>

            <?php if ($pesan !== ''): ?>
                <p class="mb-4 rounded border border-red-300 bg-red-50 p-3 text-red-800"><?= htmlspecialchars($pesan, ENT_QUOTES, 'UTF-8') ?></p>
            <?php endif; ?>

            <div class="bg-white p-6 rounded-lg shadow-sm border mb-8">
                <h3 class="text-lg font-bold mb-4 text-gray-700">Buat Batch PO Baru</h3>
                <form action="" method="POST" class="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label class="block text-sm font-semibold mb-1">Nama Batch</label>
                        <input type="text" name="nama_batch" placeholder="Contoh: PO Mei Minggu 1" required class="w-full p-2 border rounded">
                    </div>
                    <div>
                        <label class="block text-sm font-semibold mb-1">Tanggal Buka</label>
                        <input type="date" name="tanggal_buka" required class="w-full p-2 border rounded">
                    </div>
                    <div>
                        <label class="block text-sm font-semibold mb-1">Tanggal Tutup</label>
                        <input type="date" name="tanggal_tutup" required class="w-full p-2 border rounded">
                    </div>
                    <div class="md:col-span-3">
                        <button type="submit" name="tambah_batch" class="bg-amber-600 text-white px-6 py-2 rounded font-bold hover:bg-amber-700">Simpan Batch</button>
                    </div>
                </form>
            </div>

            <div class="bg-white rounded-lg shadow-sm border overflow-hidden">
                <table class="w-full text-left border-collapse">
                    <thead class="bg-amber-100 text-amber-900">
                        <tr>
                            <th class="p-4 border-b">Nama Batch</th>
                            <th class="p-4 border-b">Tanggal Buka</th>
                            <th class="p-4 border-b">Tanggal Tutup</th>
                            <th class="p-4 border-b">Status</th>
                            <th class="p-4 border-b">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ($batch_list as $b): ?>
                        <tr class="border-b hover:bg-gray-50">
                            <td class="p-4 font-semibold"><?= htmlspecialchars($b['nama_batch']) ?></td>
                            <td class="p-4"><?= date('d M Y', strtotime($b['tanggal_buka'])) ?></td>
                            <td class="p-4"><?= date('d M Y', strtotime($b['tanggal_tutup'])) ?></td>
                            <td class="p-4">
                                <span class="px-2 py-1 rounded text-xs font-bold <?= $b['status_batch'] === 'dibuka' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800' ?>">
                                    <?= htmlspecialchars($b['status_batch'], ENT_QUOTES, 'UTF-8') ?>
                                </span>
                            </td>
                            <td class="p-4 space-x-2">
                                <form method="POST" class="flex items-center gap-2">
                                    <input type="hidden" name="id_batch" value="<?= (int) $b['id_batch'] ?>">
                                    <select name="status_batch" class="rounded border p-1 text-sm" aria-label="Status batch">
                                        <?php foreach ($batch_statuses as $status): ?>
                                            <option value="<?= $status ?>" <?= $b['status_batch'] === $status ? 'selected' : '' ?>>
                                                <?= htmlspecialchars(ucfirst($status), ENT_QUOTES, 'UTF-8') ?>
                                            </option>
                                        <?php endforeach; ?>
                                    </select>
                                    <button type="submit" name="ubah_status" class="text-amber-700 hover:underline text-sm font-semibold">Simpan</button>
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