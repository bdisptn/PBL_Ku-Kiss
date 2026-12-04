# KU-KISS

Aplikasi pemesanan cookies dengan frontend JavaScript, backend PHP, dan database PostgreSQL.

## Struktur frontend
- `index.html`: kerangka halaman dan urutan pemuatan skrip.
- `css/style.css`: gaya komponen serta layout responsif pelanggan/admin.
- `js/state.js`: state aplikasi, helper, komunikasi API, dan pemetaan data backend.
- `js/customer.js`: navbar, footer, dan halaman pelanggan.
- `js/admin.js`: halaman dashboard, penjualan, rekap produk per batch PO, dan laporan admin.
- `js/actions.js`: aksi form, keranjang, pesanan, profil, dan pengelolaan admin.
- `js/app.js`: entry point, router hash, pemuatan data halaman, dan render.
- `img/`: logo dan aset gambar produk.

Skrip frontend saat ini menggunakan skrip browser klasik, bukan ES modules. Pertahankan urutan pemuatan di `index.html`: `state.js` → `customer.js` → `admin.js` → `actions.js` → `app.js`, karena beberapa handler HTML menggunakan fungsi global.

## Fitur
- Pelanggan dapat mendaftar/login, melihat katalog, berbelanja, mengunggah bukti pembayaran, serta melihat riwayat dan progres pesanan.
- Pelanggan membuat PIN pemulihan 6 digit saat registrasi dan dapat memulihkan password dengan username + PIN tanpa email atau akun Google. Setelah lima verifikasi PIN gagal, pemulihan dikunci sementara selama 15 menit.
- Pelanggan dapat mengirim satu kritik/saran untuk setiap pesanan yang selesai dan memiliki bukti pengiriman; pesanan yang sudah diberi feedback tidak dapat dipilih atau dikirim ulang.
- Jika feedback melaporkan kerusakan barang yang diantar, pelanggan wajib melampirkan foto atau video bukti. Laporan kerusakan ditandai di dashboard admin.
- Admin dapat mengelola produk dengan status Ready/Tidak ready tanpa menghapus data, batch PO, dan pesanan; melihat ringkasan pemasukan, pembayaran yang menunggu verifikasi, serta pengeluaran bulan ini; melihat laporan pemasukan/pengeluaran bulanan; dan melihat pemasukan lunas pada daftar Batch PO.
- Dashboard admin menyediakan notifikasi pesanan masuk, pembatalan, dan kritik/saran; daftar pesanan, alasan penolakan pembayaran, bukti foto sebelum/sesudah pengiriman, halaman feedback beserta lampiran, pengelolaan bahan baku, dan laporan. Bahan baku serta catatan pengeluaran tersimpan di database; pengeluaran menyimpan relasi bahan baku dan snapshot namanya.
- Satuan bahan baku disimpan di database. Catatan pengeluaran menyimpan jumlah dan satuan bahan, mengikuti satuan bahan baku, dan tidak dapat dipindahkan ke bahan lain atau mengubah satuan yang sudah memiliki riwayat. Pengeluaran baru dikaitkan ke batch PO yang sedang berlangsung; jika tidak ada batch aktif, pengeluaran tetap dicatat tanpa batch dan masuk ke laporan bulanan.
- Data akun admin dan pelanggan tersimpan di tabel `pengguna` dengan role, bersama katalog, pesanan, feedback, lampiran privat, bahan baku, pengeluaran, serta status baca notifikasi melalui API PHP. Detail pesanan menyimpan snapshot nama dan harga produk saat checkout agar riwayat tidak berubah ketika katalog diperbarui. Notifikasi in-app dibatasi pada aplikasi (tanpa Web Push/WhatsApp); keranjang dan draf feedback tetap disimpan di browser.
- Pemasukan Batch PO dihitung dari relasi batch pada pesanan, bukan perkiraan tanggal. Status bahan baku menandai ketersediaan dan tidak mengubah jumlah stok otomatis saat pengeluaran dibuat.
- Ongkir pengantaran ditentukan berdasarkan wilayah yang dipilih, dengan tarif tersimpan di tabel `wilayah_ongkir`; backend memakai tarif database saat menghitung total pesanan.

- `admin-data` mengirim feedback, notifikasi, bahan baku, pengeluaran, dan relasi batch pesanan untuk tampilan admin. `feedback-create` menerima foto/video pada feedback umum maupun per pesanan; lampiran wajib untuk laporan kerusakan, dan feedback per pesanan dibatasi satu kiriman. Lampiran hanya dapat diambil admin melalui endpoint terautentikasi.
- `ingredient-save` dan `ingredient-delete` mengelola bahan baku di database. `expense-save` memerlukan `ingredient_id`; nama bahan pada catatan pengeluaran disimpan sebagai snapshot, dan relasi bahan dapat dilepas saat bahan dihapus.
- Notifikasi pelanggan/admin disimpan di `notifikasi_aplikasi`; endpoint `notifications`, `notification-read`, `notification-read-all`, dan `notification-read-section` mengambil serta memperbarui status bacanya. Membuka halaman Pesanan/Feedback admin otomatis menandai notifikasi terkait sudah dibaca tanpa mengubah status pesanan; membuka halaman Notifikasi menandai semua notifikasi sebagai dibaca. Semua pelanggan menerima notifikasi ketika batch PO dibuka atau ditutup; notifikasi batch dapat dibuka untuk menuju menu, dan membuka halaman Notifikasi pelanggan juga menandainya sudah dibaca.
- `orders` dan `admin-data.orders` mengirim `scheduled_date`, yang memakai tanggal pengambilan pesanan jika tersedia atau tanggal tutup batch PO. Endpoint `order-cancel` memvalidasi batas H-3 di server.
- Bukti sebelum/sesudah pesanan disimpan lewat `order-evidence-save` dan hanya dapat dilihat admin atau pelanggan pemilik pesanan melalui `order-evidence`.
- Alasan penolakan pembayaran disimpan pada pesanan dan dikirim sebagai `payment_reason` pada respons API.
- Alasan pembatalan pelanggan wajib dipilih atau ditulis, disimpan pada pesanan, dan ditampilkan kepada admin serta pelanggan.
- Jika pesanan lunas dibatalkan, refund otomatis masuk status menunggu. Pelanggan dapat melihat status dan jumlah refund pada detail/riwayat pesanan; admin menandai refund selesai hanya setelah pengembalian dana manual benar-benar dilakukan. Refund selesai tidak lagi dihitung sebagai pemasukan.
- Untuk database lama, buat backup terlebih dahulu lalu jalankan `database/schema.sql`. Skema akan mendeteksi tabel akun lama, memindahkan akun admin/pelanggan ke tabel `pengguna`, memetakan ulang relasi tanpa menghapus pesanan, dan menambahkan snapshot nama/harga pada detail pesanan. Pelanggan perlu login kembali setelah migrasi. Untuk detail lama, nama diisi dari katalog saat skema dijalankan dan harga diambil dari subtotal/jumlah karena snapshot nama sebelumnya belum tersedia. Database baru juga cukup dibuat dari `database/schema.sql`.
- Untuk menambahkan tabel tarif ongkir dan mengisi tarif awal, jalankan `database/schema.sql` lalu `database/seed.sql`. Perubahan nominal selanjutnya dapat dilakukan pada tabel `wilayah_ongkir`.

## Persyaratan
- PHP 8.1 atau lebih baru dengan ekstensi PDO PostgreSQL (`pdo_pgsql`), `fileinfo`, dan `mbstring`.
- PostgreSQL 13 atau lebih baru.
- Koneksi internet untuk Bootstrap, Bootstrap Icons, Google Fonts, dan Chart.js CDN.

## Skema database
Backend menggunakan skema PostgreSQL KU-KISS: `pengguna` (role `admin` atau `customer`), `pin_pemulihan`, `percobaan_pin_pemulihan`, `kategori`, `produk`, `batch_po`, `wilayah_ongkir`, `pesanan`, `detail_pesanan`, `feedback`, `bahan_baku`, `pengeluaran`, `notifikasi_aplikasi`, `login_percobaan`, dan `notifikasi`. `bahan_baku.satuan` menjadi satuan baku, sementara `pengeluaran.jumlah_bahan` dan `pengeluaran.satuan_bahan` menyimpan kuantitas serta snapshot satuan saat transaksi. `database/schema.sql` membuat tabel yang belum ada, memperbarui batasan status pembayaran/pesanan, serta menghapus kolom stok produk yang sudah tidak digunakan. PIN pemulihan disimpan sebagai hash; percobaan login dan pemulihan mencatat identifier, alamat IP, waktu, dan hasil.

### Setup lokal melalui pgAdmin (Windows)
Jalankan pgAdmin dan hubungkan ke server PostgreSQL lokal. Buka **Query Tool** pada database `postgres`, jalankan perintah pertama, lalu jalankan perintah kedua secara terpisah. Ganti password contoh dengan password kuat dan simpan karena akan dipakai di konfigurasi aplikasi:
   ```sql
   CREATE ROLE kukiss_app LOGIN PASSWORD 'GANTI_DENGAN_PASSWORD_KUAT';
   ```
   ```sql
   CREATE DATABASE "Ku_Kiss" OWNER kukiss_app ENCODING 'UTF8' TEMPLATE template0;
   ```

Salin template konfigurasi, lalu buka `config/config.php` dan isi `password` dengan password role `kukiss_app` yang baru dibuat:
   ```powershell
   Copy-Item config/config.example.php config/config.php
   ```

Di pgAdmin, klik kanan database `Ku_Kiss` → **Query Tool**, lalu buka dan jalankan `database/schema.sql`. Setelah selesai, buka dan jalankan `database/seed.sql` pada Query Tool yang sama. Jangan jalankan file skema pada database `postgres`.

`config/config.php` bersifat lokal dan tidak dilacak Git; jangan commit kredensial database. Untuk membuat akun admin, jalankan `php scripts/create-admin.php` dari folder proyek, lalu ikuti prompt. Password admin minimal 12 karakter.

Checkout hanya tersedia jika ada batch dengan status `dibuka` yang tanggal bukanya dan tanggal tutupnya mencakup hari ini. Admin dapat membuka menu **Batch PO** di halaman admin, pilih **Buat & Buka Batch PO**, lalu isi nama batch dan tanggalnya. Batch yang jadwalnya bertabrakan dengan batch lain yang masih dibuka akan ditolak. Tombol **Tutup Batch** menghentikan pesanan baru untuk batch tersebut; pesanan yang sudah masuk tetap tersimpan. Jika perlu, batch juga dapat dibuat langsung melalui pgAdmin dengan menyesuaikan username admin:
   ```sql
   INSERT INTO batch_po (id_admin, nama_batch, tanggal_buka, tanggal_tutup, status_batch)
   SELECT id_pengguna, 'PO Website ' || to_char(CURRENT_DATE, 'YYYY-MM-DD'),
          CURRENT_DATE, CURRENT_DATE + 30, 'dibuka'
   FROM pengguna
   WHERE role = 'admin' AND username = 'admin';
   ```
Login admin menggunakan username; pelanggan menggunakan email.

## Menjalankan aplikasi lokal
1. Jalankan `php -S 127.0.0.1:8000 router.php` dari folder proyek.
2. Buka `http://127.0.0.1:8000`. Jangan membuka `index.html` langsung atau memakai server statis saja.

## Deployment dengan Docker

Dockerfile membangun image Apache dan PHP 8.3 untuk aplikasi web/API. PostgreSQL dijalankan terpisah; image tidak menyimpan kredensial database maupun berkas unggahan lokal.

1. Siapkan `config/config.php` dari template, lalu isi kredensial database:
   ```sh
   cp config/config.example.php config/config.php
   ```
   Jika PostgreSQL berjalan di container atau host lain, ubah `database.host` ke hostname/IP yang bisa dijangkau dari container aplikasi. Jangan gunakan `127.0.0.1` untuk database di container terpisah.
2. Pastikan database sudah dibuat dan skema serta data awal sudah diterapkan sesuai bagian setup database di atas.
3. Siapkan direktori unggahan, lalu beri akses tulis kepada user Apache di container (UID 33):
   ```sh
   mkdir -p storage/evidence storage/feedback storage/payments public/uploads
   sudo chown -R 33:33 storage public/uploads
   ```
4. Build dan jalankan aplikasi dari root repository:
   ```sh
   docker build -t ku-kiss:latest .
   docker run -d \
     --name ku-kiss \
     --restart unless-stopped \
     -p 127.0.0.1:8080:80 \
     --mount type=bind,src="$(pwd)/config/config.php",dst=/var/www/html/config/config.php,readonly \
     --mount type=bind,src="$(pwd)/storage",dst=/var/www/html/storage \
     --mount type=bind,src="$(pwd)/public/uploads",dst=/var/www/html/public/uploads \
     ku-kiss:latest
   ```
   Akses lokal server melalui `http://127.0.0.1:8080`. Port dipasang ke loopback agar bisa diteruskan melalui reverse proxy HTTPS; jangan membuka login/pendaftaran publik sebelum domain dan HTTPS siap.

## Konfigurasi produksi
- Gunakan akun database khusus aplikasi dengan hak akses minimum, bukan akun root.
- Sajikan aplikasi melalui HTTPS dan lindungi `config/` serta `storage/` di web server.
- Jadwalkan backup database, `storage/`, dan `public/uploads/`.
- Siapkan SMTP dan kebijakan verifikasi email/reset password sebelum membuka pendaftaran ke publik.
