BEGIN;

ALTER TABLE pengeluaran
    ADD COLUMN IF NOT EXISTS kategori_pengeluaran VARCHAR(30),
    ADD COLUMN IF NOT EXISTS dibatalkan BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS alasan_pembatalan TEXT;

ALTER TABLE pengeluaran
    DROP CONSTRAINT IF EXISTS chk_pengeluaran_kategori,
    DROP CONSTRAINT IF EXISTS chk_pengeluaran_pembatalan,
    ADD CONSTRAINT chk_pengeluaran_kategori CHECK (
        kategori_pengeluaran IS NULL OR kategori_pengeluaran IN ('Gas', 'Air', 'Listrik', 'Kemasan', 'Ongkir', 'Lainnya')
    ),
    ADD CONSTRAINT chk_pengeluaran_pembatalan CHECK (
        (dibatalkan IS FALSE AND alasan_pembatalan IS NULL) 
        OR (dibatalkan IS TRUE AND NULLIF(BTRIM(alasan_pembatalan), '') IS NOT NULL)
    );

CREATE INDEX IF NOT EXISTS idx_pengeluaran_tanggal ON pengeluaran (tanggal_pengeluaran);

COMMIT;
