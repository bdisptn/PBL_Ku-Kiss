ALTER TABLE pesanan DROP CONSTRAINT IF EXISTS pesanan_status_pesanan_check;
ALTER TABLE pesanan DROP CONSTRAINT IF EXISTS chk_status_pesanan;

ALTER TABLE pesanan ADD CONSTRAINT chk_status_pesanan CHECK (
    status_pesanan IN (
        'Diproses',
        'Disiapkan',
        'Siap Diantar',
        'Sedang Diantar',
        'Telah Diterima',
        'Siap Diambil',
        'Pesanan telah diambil',
        'Selesai',
        'Dibatalkan'
    )
);
