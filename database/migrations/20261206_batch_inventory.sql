BEGIN;

ALTER TABLE batch_po
    ADD COLUMN IF NOT EXISTS stok_bahan_diproses_pada TIMESTAMP;

ALTER TABLE bahan_baku
    ADD COLUMN IF NOT EXISTS jumlah_stok NUMERIC(14, 4) NOT NULL DEFAULT 0;

ALTER TABLE bahan_baku
    DROP CONSTRAINT IF EXISTS chk_bahan_baku_jumlah_stok,
    ADD CONSTRAINT chk_bahan_baku_jumlah_stok CHECK (
        jumlah_stok >= 0 AND (satuan IS DISTINCT FROM 'pcs' OR jumlah_stok = TRUNC(jumlah_stok))
    );

CREATE TABLE IF NOT EXISTS rekap_bahan_batch (
    id_batch INTEGER NOT NULL REFERENCES batch_po (id_batch) ON UPDATE CASCADE ON DELETE CASCADE,
    id_bahan INTEGER NOT NULL REFERENCES bahan_baku (id_bahan) ON UPDATE CASCADE ON DELETE RESTRICT,
    kebutuhan_awal NUMERIC(14, 4) NOT NULL CHECK (kebutuhan_awal > 0),
    stok_digunakan NUMERIC(14, 4) NOT NULL CHECK (stok_digunakan >= 0),
    jumlah_dibeli NUMERIC(14, 4) NOT NULL CHECK (jumlah_dibeli >= 0),
    biaya_per_satuan NUMERIC(14, 4) NOT NULL CHECK (biaya_per_satuan >= 0),
    biaya_pembelian NUMERIC(12, 2) NOT NULL CHECK (biaya_pembelian >= 0),
    satuan_bahan VARCHAR(10) NOT NULL CHECK (satuan_bahan IN ('gram', 'pcs', 'ml')),
    PRIMARY KEY (id_batch, id_bahan)
);

CREATE INDEX IF NOT EXISTS idx_rekap_bahan_batch_bahan ON rekap_bahan_batch (id_bahan);

COMMIT;
