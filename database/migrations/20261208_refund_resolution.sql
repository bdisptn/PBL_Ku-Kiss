BEGIN;

ALTER TABLE pesanan
    DROP CONSTRAINT IF EXISTS pesanan_status_refund_check,
    DROP CONSTRAINT IF EXISTS chk_status_refund;

ALTER TABLE pesanan
    ADD CONSTRAINT chk_status_refund CHECK (
        status_refund IN ('Tidak Ada', 'Menunggu', 'Selesai', 'Tidak Perlu Refund')
    );

UPDATE pesanan
SET status_refund = 'Menunggu'
WHERE status_pesanan = 'Dibatalkan'
  AND status_pembayaran = 'Lunas'
  AND status_refund = 'Tidak Ada';

COMMIT;
