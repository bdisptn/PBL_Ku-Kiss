BEGIN;

DELETE FROM detail_resep
WHERE id_resep IN (
    SELECT id_resep
    FROM resep_produk
    WHERE is_dummy = TRUE
);

DELETE FROM resep_produk
WHERE is_dummy = TRUE;

DELETE FROM detail_resep
WHERE id_bahan IN (
    SELECT id_bahan
    FROM bahan_baku
    WHERE nama_bahan LIKE 'DUMMY - %'
);

DELETE FROM bahan_baku
WHERE nama_bahan LIKE 'DUMMY - %';

COMMIT;
