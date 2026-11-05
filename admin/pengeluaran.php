<?php
require_once __DIR__ . '/../koneksi/database.php';
require_once __DIR__ . '/auth.php';
check_admin_login();

$pdo = db();
$pesan = '';
$batch_po = $pdo->query('SELECT id_batch, nama_batch FROM batch_po ORDER BY id_batch DESC')->fetchAll();

// Tambah Pengeluaran
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['tambah_pengeluaran'])) {
    $id_batch = filter_var($_POST['id_batch'] ?? null, FILTER_VALIDATE_INT);
    $keterangan_input = $_POST['keterangan'] ?? '';
    $keterangan = is_string($keterangan_input) ? trim($keterangan_input) : '';
    $total_pengeluaran = $_POST['total_pengeluaran'] ?? '';
    $tanggal_pengeluaran = $_POST['tanggal_pengeluaran'] ?? '';
    $tanggal_valid = is_string($tanggal_pengeluaran)
        ? DateTimeImmutable::createFromFormat('!Y-m-d', $tanggal_pengeluaran)
        : false;
    $batch_ids = array_column($batch_po, 'id_batch');

    if (
        $id_batch === false
        || !in_array($id_batch, array_map('intval', $batch_ids), true)
        || $keterangan === ''
        || strlen($keterangan) > 150
        || !is_string($total_pengeluaran)
        || !preg_match('/^\d+(?:\.\d{1,2})?$/', $total_pengeluaran)
        || (float) $total_pengeluaran < 0
        || (float) $total_pengeluaran > 9999999999.99
        || !$tanggal_valid
        || $tanggal_valid->format('Y-m-d') !== $tanggal_pengeluaran
    ) {
        $pesan = 'Periksa kembali batch, keterangan, tanggal, dan total pengeluaran.';
    } else {
        $stmt = $pdo->prepare(
            'INSERT INTO pengeluaran (id_batch, keterangan, total_pengeluaran, tanggal_pengeluaran)
             VALUES (?, ?, ?, ?)'
        );
        $stmt->execute([$id_batch, $keterangan, $total_pengeluaran, $tanggal_pengeluaran]);
        header('Location: pengeluaran.php');
        exit();
    }
}

// Ambil Data Pengeluaran beserta Nama Batch
$pengeluaran_list = $pdo->query("SELECT p.*, b.nama_batch FROM pengeluaran p LEFT JOIN batch_po b ON p.id_batch = b.id_batch ORDER BY p.id_pengeluaran DESC")->fetchAll();
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Kelola Pengeluaran - MANIS Ku-Kiss</title>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-gray-50">
    <div class="flex min-h-screen">
        <div class="w-64 bg-amber-900 text-white p-6">
            <h1 class="text-xl font-bold mb-8">Ku-Kiss Admin</h1>
            <nav class="space-y-4">
                <a href="produk.php" class="block py-2 px-4 hover:bg-amber-800 rounded">Kelola Produk</a>
                <a href="batch.php" class="block py-2 px-4 hover:bg-amber-800 rounded">Kelola Batch PO</a>
                <a href="pesanan.php" class="block py-2 px-4 hover:bg-amber-800 rounded">Kelola Pesanan</a>
                <a href="pengeluaran.php" class="block py-2 px-4 bg-amber-800 rounded font-semibold">Kelola Pengeluaran</a>
                <a href="logout.php" class="block py-2 px-4 text-red-300 hover:bg-amber-800 rounded">Logout</a>
            </nav>
        </div>

        <div class="flex-1 p-8">
            <h2 class="text-2xl font-bold mb-6 text-gray-800">Catatan Pengeluaran Operasional</h2>

            <?php if ($pesan !== ''): ?>
                <p class="mb-4 rounded border border-red-300 bg-red-50 p-3 text-red-800"><?= htmlspecialchars($pesan, ENT_QUOTES, 'UTF-8') ?></p>
            <?php endif; ?>

            <div class="bg-white p-6 rounded-lg shadow-sm border mb-8">
                <h3 class="text-lg font-bold mb-4 text-gray-700">Tambah Biaya Pengeluaran</h3>
                <form action="" method="POST" class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label class="block text-sm font-semibold mb-1">Batch Pre-Order</label>
                        <select name="id_batch" required class="w-full p-2 border rounded">
                            <option value="">Pilih batch</option>
                            <?php foreach ($batch_po as $b): ?>
                                <option value="<?= (int) $b['id_batch'] ?>" <?= (string) ($_POST['id_batch'] ?? '') === (string) $b['id_batch'] ? 'selected' : '' ?>>
                                    <?= htmlspecialchars($b['nama_batch'], ENT_QUOTES, 'UTF-8') ?>
                                </option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <div>
                        <label class="block text-sm font-semibold mb-1">Tanggal Pengeluaran</label>
                        <input type="date" name="tanggal_pengeluaran" required class="w-full p-2 border rounded">
                    </div>
                    <div>
                        <label class="block text-sm font-semibold mb-1">Total Biaya (Rp)</label>
                        <input type="number" min="0" max="9999999999.99" step="0.01" name="total_pengeluaran" value="<?= htmlspecialchars($_POST['total_pengeluaran'] ?? '', ENT_QUOTES, 'UTF-8') ?>" required class="w-full p-2 border rounded">
                    </div>
                    <div>
                        <label class="block text-sm font-semibold mb-1">Keterangan / Bahan Baku</label>
                        <input type="text" name="keterangan" maxlength="150" value="<?= htmlspecialchars($_POST['keterangan'] ?? '', ENT_QUOTES, 'UTF-8') ?>" placeholder="Contoh: Pembelian Mentega & Tepung 5kg" required class="w-full p-2 border rounded">
                    </div>
                    <div class="md:col-span-2">
                        <button type="submit" name="tambah_pengeluaran" class="bg-amber-600 text-white px-6 py-2 rounded font-bold hover:bg-amber-700">Simpan Pengeluaran</button>
                    </div>
                </form>
            </div>

            <div class="bg-white rounded-lg shadow-sm border overflow-hidden">
                <table class="w-full text-left border-collapse">
                    <thead class="bg-amber-100 text-amber-900">
                        <tr>
                            <th class="p-4 border-b">Batch PO</th>
                            <th class="p-4 border-b">Tanggal</th>
                            <th class="p-4 border-b">Keterangan</th>
                            <th class="p-4 border-b">Total Pengeluaran</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ($pengeluaran_list as $p): ?>
                        <tr class="border-b hover:bg-gray-50">
                            <td class="p-4 font-semibold"><?= htmlspecialchars($p['nama_batch'] ?? '-', ENT_QUOTES, 'UTF-8') ?></td>
                            <td class="p-4"><?= date('d M Y', strtotime($p['tanggal_pengeluaran'])) ?></td>
                            <td class="p-4"><?= htmlspecialchars($p['keterangan'] ?? '', ENT_QUOTES, 'UTF-8') ?></td>
                            <td class="p-4 font-bold text-red-600">Rp <?= number_format($p['total_pengeluaran'], 0, ',', '.') ?></td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </div> 
    </div>
</body>
</html>