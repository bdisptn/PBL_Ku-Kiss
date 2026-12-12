BEGIN;

-- 20261210_schema_data_backfill.sql membuat ulang chk_pengeluaran_jenis tanpa 'Refund',
-- sehingga mencatat refund selesai gagal. Pulihkan batasan yang mengizinkan Refund.
ALTER TABLE pengeluaran
    DROP CONSTRAINT IF EXISTS chk_pengeluaran_jenis,
    ADD CONSTRAINT chk_pengeluaran_jenis CHECK (
        jenis_pengeluaran IN ('Operasional', 'Tenaga Kerja', 'Bahan Baku', 'Dana Darurat', 'Refund')
    );

COMMIT;
