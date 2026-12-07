BEGIN;

ALTER TABLE bahan_baku
    ADD COLUMN IF NOT EXISTS jumlah_stok NUMERIC(14, 4) NOT NULL DEFAULT 0;

ALTER TABLE bahan_baku 
    DROP CONSTRAINT IF EXISTS chk_bahan_baku_jumlah_stok,
    ADD CONSTRAINT chk_bahan_baku_jumlah_stok CHECK (
        jumlah_stok >= 0
        AND (COALESCE(satuan, '') <> 'pcs' OR jumlah_stok = TRUNC(jumlah_stok))
    );

CREATE TABLE IF NOT EXISTS batch_bahan_baku (
    id_batch INTEGER NOT NULL REFERENCES batch_po (id_batch) ON UPDATE CASCADE ON DELETE CASCADE,
    id_bahan INTEGER NOT NULL REFERENCES bahan_baku (id_bahan) ON UPDATE CASCADE ON DELETE RESTRICT,
    nama_bahan VARCHAR(100) NOT NULL,
    satuan_bahan VARCHAR(10) NOT NULL CHECK (satuan_bahan IN ('gram', 'pcs', 'ml')),
    jumlah_kebutuhan NUMERIC(14, 4) NOT NULL CHECK (jumlah_kebutuhan > 0),
    jumlah_stok_dipakai NUMERIC(14, 4) NOT NULL CHECK (jumlah_stok_dipakai >= 0),
    jumlah_belanja NUMERIC(14, 4) NOT NULL CHECK (jumlah_belanja >= 0),
    estimasi_biaya NUMERIC(12, 2) NOT NULL CHECK (estimasi_biaya >= 0),
    PRIMARY KEY (id_batch, id_bahan),
    CHECK (jumlah_stok_dipakai + jumlah_belanja = jumlah_kebutuhan)
);

COMMIT;
