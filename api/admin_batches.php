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
