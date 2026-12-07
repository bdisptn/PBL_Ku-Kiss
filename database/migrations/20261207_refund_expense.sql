BEGIN;

ALTER TABLE pengeluaran
    ADD COLUMN IF NOT EXISTS id_pesanan INTEGER;

ALTER TABLE pengeluaran
    DROP CONSTRAINT IF EXISTS fk_pengeluaran_pesanan,
    ADD CONSTRAINT fk_pengeluaran_pesanan
        FOREIGN KEY (id_pesanan)
        REFERENCES pesanan (id_pesanan)
        ON UPDATE CASCADE
        ON DELETE RESTRICT;

ALTER TABLE pengeluaran
    DROP CONSTRAINT IF EXISTS chk_pengeluaran_jenis,
    ADD CONSTRAINT chk_pengeluaran_jenis CHECK (
        jenis_pengeluaran IN ('Operasional', 'Tenaga Kerja', 'Bahan Baku', 'Dana Darurat', 'Refund')
    );

CREATE UNIQUE INDEX IF NOT EXISTS uq_pengeluaran_refund_pesanan
    ON pengeluaran (id_pesanan)
    WHERE jenis_pengeluaran = 'Refund' AND id_pesanan IS NOT NULL;

INSERT INTO pengeluaran
    (id_pesanan, jenis_pengeluaran, keterangan, total_pengeluaran, tanggal_pengeluaran)
SELECT id_pesanan, 'Refund', 'Refund pesanan #' || id_pesanan, total_harga,
       COALESCE(refund_diproses_pada::DATE, tanggal_pesan::DATE)
FROM pesanan
WHERE status_pembayaran = 'Lunas'
  AND status_refund = 'Selesai'
  AND total_harga > 0
ON CONFLICT DO NOTHING;

COMMIT;
