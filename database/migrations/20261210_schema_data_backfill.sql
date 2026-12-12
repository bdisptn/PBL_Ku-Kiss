BEGIN;

-- Backfill snapshots added to order details by the current schema.
UPDATE detail_pesanan AS detail
SET nama_produk = COALESCE(detail.nama_produk, product.nama_produk),
    harga_satuan = COALESCE(detail.harga_satuan, ROUND(detail.subtotal / detail.jumlah, 2))
FROM produk AS product
WHERE product.id_produk = detail.id_produk
  AND (detail.nama_produk IS NULL OR detail.harga_satuan IS NULL);

ALTER TABLE detail_pesanan
    ALTER COLUMN nama_produk SET NOT NULL,
    ALTER COLUMN harga_satuan SET NOT NULL;

-- Backfill the expense category before enforcing its current constraints.
UPDATE pengeluaran
SET jenis_pengeluaran = CASE WHEN id_bahan IS NULL THEN 'Operasional' ELSE 'Bahan Baku' END
WHERE jenis_pengeluaran IS NULL;

ALTER TABLE pengeluaran
    ALTER COLUMN jenis_pengeluaran SET DEFAULT 'Bahan Baku',
    ALTER COLUMN jenis_pengeluaran SET NOT NULL,
    ALTER COLUMN jumlah_bahan TYPE NUMERIC(14, 4);

ALTER TABLE pengeluaran
    DROP CONSTRAINT IF EXISTS chk_pengeluaran_jumlah_bahan,
    DROP CONSTRAINT IF EXISTS chk_pengeluaran_satuan_bahan,
    DROP CONSTRAINT IF EXISTS chk_pengeluaran_jenis,
    ADD CONSTRAINT chk_pengeluaran_satuan_bahan CHECK (
        satuan_bahan IS NULL OR satuan_bahan IN ('gram', 'pcs', 'ml')
    ),
    ADD CONSTRAINT chk_pengeluaran_jenis CHECK (
        jenis_pengeluaran IN ('Operasional', 'Tenaga Kerja', 'Bahan Baku', 'Dana Darurat', 'Refund')
    ),
    ADD CONSTRAINT chk_pengeluaran_jumlah_bahan CHECK (
        jumlah_bahan IS NULL OR (
            jumlah_bahan > 0
            AND satuan_bahan IS NOT NULL
            AND (satuan_bahan <> 'pcs' OR jumlah_bahan = TRUNC(jumlah_bahan))
        )
    );

-- Keep the refund state of legacy paid cancellations consistent.
UPDATE pesanan
SET status_refund = 'Menunggu'
WHERE status_pesanan = 'Dibatalkan'
  AND status_pembayaran = 'Lunas'
  AND status_refund = 'Tidak Ada';

COMMIT;
