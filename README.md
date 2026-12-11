# KU-KISS

Aplikasi pemesanan cookies dengan frontend JavaScript, backend PHP, dan database PostgreSQL.

## Struktur frontend
- `index.html`: kerangka halaman dan urutan pemuatan skrip.
- `css/style.css`: gaya komponen serta layout responsif pelanggan/admin.
- `js/state.js`: state aplikasi, helper, komunikasi API, dan pemetaan data backend.
- `js/customer.js`: navbar, footer, dan halaman pelanggan.
- `js/admin.js`: halaman dashboard, batch PO, penjualan, dan laporan admin.
- `js/actions.js`: aksi form, keranjang, pesanan, profil, dan pengelolaan admin.
- `js/app.js`: entry point, router hash, pemuatan data halaman, dan render.
- `img/`: logo dan aset gambar produk.

Skrip frontend saat ini menggunakan skrip browser klasik, bukan ES modules. Pertahankan urutan pemuatan di `index.html`: `state.js` → `customer.js` → `admin.js` → `actions.js` → `app.js`, karena beberapa handler HTML menggunakan fungsi global.

## Fitur
- Pelanggan dapat mendaftar/login, melihat katalog, berbelanja, mengunggah bukti pembayaran, melihat riwayat dan progres pesanan, serta mengubah nama, username, nomor handphone, dan foto profil.
- Bagian Best Seller homepage menampilkan Matcha, Red Velvet, dan Cookie Monster sebelum batch PO pertama dimulai. Setelah batch pertama dimulai, homepage menampilkan hingga tiga produk aktif dari semua kategori dengan unit terjual terbanyak pada batch PO tertutup terakhir yang memiliki penjualan lunas. Tabel produk terlaris di dashboard admin menampilkan semua produk yang dipesan pada batch tertutup terakhir yang memiliki penjualan lunas, tanpa membatasi kategori atau status aktif produk. Pesanan yang dibatalkan atau refund selesai tidak dihitung. Jika batch tertutup terbaru belum memiliki penjualan yang memenuhi kriteria, ranking dari batch tertutup sebelumnya tetap digunakan.
- Bukti pembayaran yang isi filenya sama dengan bukti pada pesanan terdahulu ditolak otomatis, termasuk pada pesanan yang sudah ditolak atau dibatalkan.
- Pelanggan membuat PIN pemulihan 6 digit saat registrasi dan dapat memulihkan password dengan username + PIN tanpa email atau akun Google. Setelah lima verifikasi PIN gagal, pemulihan dikunci sementara selama 15 menit.
- Pelanggan dapat mengirim satu kritik/saran untuk setiap pesanan yang selesai dan memiliki bukti pengiriman; pesanan yang sudah diberi feedback tidak dapat dipilih atau dikirim ulang.
- Jika feedback melaporkan kerusakan barang yang diantar, pelanggan wajib melampirkan foto atau video bukti. Laporan kerusakan ditandai di dashboard admin.
- Admin dapat mengelola produk dengan status Ready/Tidak ready tanpa menghapus data, batch PO, dan pesanan; melihat ringkasan pemasukan, pembayaran yang menunggu verifikasi, serta pengeluaran bulan ini; melihat laporan pemasukan/pengeluaran bulanan dengan rincian pengeluaran per batch pada halaman detail; dan melihat pemasukan lunas pada daftar Batch PO.
- Saat batch ditutup manual atau tanggal tutupnya lewat, pesanan dengan status pembayaran `Belum Dibayar` otomatis dibatalkan dan pelanggan menerima notifikasi. Penutupan berdasarkan tanggal berjalan pada permintaan API pertama setelah tanggal tutup.
- Batch PO memiliki dua aksi terpisah: **Tutup Batch** menghentikan checkout pelanggan, sedangkan **Selesai** menandai seluruh proses batch berakhir setelah semua pesanan selesai atau dibatalkan. Belanja bahan baku dapat dicatat selama batch terkait belum `selesai`, termasuk setelah batch ditutup. Fitur tambah pengeluaran dinonaktifkan setelah batch PO terbaru berstatus `selesai`; pencatatan untuk batch yang sudah selesai dan pengeditan pengeluaran pada batch selesai tetap ditolak.
- Saat batch PO ditutup, backend menghitung kebutuhan dari pesanan lunas yang tidak dibatalkan/refund selesai, mengunci stok bahan, memakai stok tersedia terlebih dahulu, memperbarui stok, dan menyimpan snapshot pemakaian serta sisa belanja per bahan dalam transaksi yang sama. Laporan belanja menampilkan hanya sisa yang perlu dibeli; resep dummy atau belum lengkap mencegah penutupan agar stok tidak salah dipotong.
- Halaman admin Resep menampilkan dua tabel berdampingan per produk: komposisi satu batch dan komposisi per satu cookie. Masing-masing berisi nama bahan baku, jumlah beserta satuan (gram/ml/pcs), dan harga bahan. Resep dapat ditambah, diedit, atau dihapus; resep dummy tidak dapat dipakai untuk pencatatan belanja produksi.
- Dashboard admin menyediakan notifikasi pesanan masuk, pembatalan, dan kritik/saran; daftar pesanan, alasan penolakan pembayaran, bukti foto sebelum/sesudah pengiriman, halaman feedback beserta lampiran, pengelolaan bahan baku, dan laporan. Jumlah stok tersimpan di database, dapat disesuaikan admin, bertambah melalui catatan pembelian bahan, dan berkurang otomatis mengikuti pemakaian produksi batch.
- Satuan bahan baku disimpan di database. Catatan pengeluaran memiliki jenis Operasional, Tenaga Kerja, Bahan Baku, atau Dana Darurat. Pengeluaran Bahan Baku manual memerlukan bahan, jumlah, dan satuan; halaman detail laporan menguraikan nominal rekap pembelian per bahan dari snapshot batch. Pengeluaran bahan manual mengikuti satuan bahan baku dan tidak dapat dipindahkan ke bahan lain atau mengubah satuan yang sudah memiliki riwayat. Tambah pengeluaran tersedia hanya jika batch PO terbaru belum `selesai`, dan batch tujuan pencatatan juga belum `selesai`.
- Rekap kebutuhan bahan menampilkan sisa belanja dan dapat dicetak. Pengeluaran baru, termasuk konfirmasi belanja rekap, dapat dicatat selama batch belum `selesai`; rekap belanja baru tersedia setelah batch ditutup.
- Data akun admin dan pelanggan tersimpan di tabel `pengguna` dengan role, bersama katalog, pesanan, feedback, lampiran privat, bahan baku, pengeluaran, serta status baca notifikasi melalui API PHP. Detail pesanan menyimpan snapshot nama dan harga produk saat checkout agar riwayat tidak berubah ketika katalog diperbarui. Notifikasi in-app dibatasi pada aplikasi (tanpa Web Push/WhatsApp); keranjang dan draf feedback tetap disimpan di browser.
- Pemasukan Batch PO dihitung dari relasi batch pada pesanan, bukan perkiraan tanggal. Penambahan stok bahan dilakukan lewat catatan pengeluaran bahan baku; jumlah stok dikurangi otomatis ketika batch ditutup.
- Ongkir pengantaran ditentukan berdasarkan wilayah yang dipilih, dengan tarif tersimpan di tabel `wilayah_ongkir`; backend memakai tarif database saat menghitung total pesanan.
- Pesanan lunas tetap dihitung sebagai uang masuk kecuali refund benar-benar selesai. Pada pesanan batal yang menunggu refund, admin dapat memilih **Selesai** setelah dana dikembalikan (membuat catatan pengeluaran otomatis) atau **Selesai tanpa refund** (tidak membuat pengeluaran); untuk pesanan belum dibayar, opsi refund dinonaktifkan. Catatan refund otomatis tidak dapat diedit atau dihapus manual. Database lama perlu menjalankan `database/migrations/20261207_refund_expense.sql` lalu `database/migrations/20261208_refund_resolution.sql`.

- `admin-data` mengirim feedback, notifikasi, resep, bahan baku, pengeluaran, dan relasi batch pesanan untuk tampilan admin. `feedback-create` menerima foto/video pada feedback umum maupun per pesanan; lampiran wajib untuk laporan kerusakan, dan feedback per pesanan dibatasi satu kiriman. Lampiran hanya dapat diambil admin melalui endpoint terautentikasi.
- Tabel `resep_produk` menyimpan hasil cookies per batch dan penanda dummy, sedangkan `detail_resep` menyimpan jumlah serta harga bahan untuk batch tersebut. Nilai per cookie dihitung dengan membagi jumlah dan harga batch dengan hasil cookie. `recipe-save` mengganti data dummy menjadi resep asli dan menolak satuan yang tidak sesuai dengan satuan bahan baku.
- `ingredient-save` dan `ingredient-delete` mengelola bahan baku di database. `expense-save` menerima `batch_id` dan jenis pengeluaran; jenis Bahan Baku juga memerlukan `ingredient_id`, jumlah, serta satuan. Pencatatan pengeluaran baru diblokir setelah batch PO terbaru selesai dan hanya dapat ditautkan ke batch yang belum selesai; konfirmasi `batch-ingredients-purchase` hanya dapat dilakukan untuk batch yang belum selesai. Pengeditan catatan manual juga diizinkan hingga batch terkait selesai. Jumlah bahan menambah stok secara persisten dan penghapusan/perubahan catatan menyesuaikan stok dengan validasi agar tidak negatif. `batch-close` memotong stok dan menyimpan snapshot di `rekap_bahan_batch` secara transaksional; `batch-finish` hanya menyelesaikan batch tertutup jika semua pesanan sudah selesai atau dibatalkan.
- Notifikasi pelanggan/admin disimpan di `notifikasi_aplikasi`; endpoint `notifications`, `notification-read`, `notification-read-all`, dan `notification-read-section` mengambil serta memperbarui status bacanya. Membuka halaman Pesanan/Feedback admin otomatis menandai notifikasi terkait sudah dibaca tanpa mengubah status pesanan; membuka halaman Notifikasi menandai semua notifikasi sebagai dibaca. Semua pelanggan menerima notifikasi ketika batch PO dibuka atau ditutup; notifikasi batch dapat dibuka untuk menuju menu, dan membuka halaman Notifikasi pelanggan juga menandainya sudah dibaca.
- `orders` dan `admin-data.orders` mengirim `scheduled_date`, yang memakai tanggal pengambilan pesanan jika tersedia atau tanggal tutup batch PO. Endpoint `order-cancel` memvalidasi batas H-3 di server.
- Bukti sebelum/sesudah pesanan disimpan lewat `order-evidence-save` dan hanya dapat dilihat admin atau pelanggan pemilik pesanan melalui `order-evidence`.
- Alasan penolakan pembayaran disimpan pada pesanan dan dikirim sebagai `payment_reason` pada respons API.
- Alasan pembatalan pelanggan wajib dipilih atau ditulis, disimpan pada pesanan, dan ditampilkan kepada admin serta pelanggan.
- Jika pesanan lunas dibatalkan, refund otomatis masuk status menunggu. Pelanggan dapat melihat status dan jumlah refund pada detail/riwayat pesanan; admin menandai refund selesai hanya setelah pengembalian dana manual benar-benar dilakukan. Refund selesai tidak lagi dihitung sebagai pemasukan.
- Untuk database lama, buat backup terlebih dahulu. Jika database masih memakai tabel akun `admin` dan `pelanggan`, jalankan `database/migrations/000_legacy_account_conversion.sql` sebelum `database/schema.sql`; migrasi ini memindahkan akun serta relasinya ke `pengguna`. Setelah schema, jalankan `database/migrations/20261210_schema_data_backfill.sql` untuk mengisi snapshot nama/harga detail pesanan lama dan menormalkan jenis pengeluaran, lalu jalankan `database/migrations/20261210_remove_dummy_seed_data.sql` sebelum `database/seed.sql`. Nama snapshot lama diambil dari katalog dan harga dari subtotal/jumlah. Pelanggan perlu login kembali setelah migrasi akun. Database baru cukup menjalankan schema, backfill, cleanup, lalu seed sesuai urutan tersebut.
- Jika database sudah berjalan sebelum perubahan alur status delivery/pick-up, jalankan `database/migrations/20261204_order_status_steps.sql` pada database aplikasi yang sama. Untuk stok bahan baku otomatis saat batch ditutup, jalankan `database/migrations/20261206_batch_inventory.sql` setelahnya. Untuk pencatatan pengeluaran refund dan opsi penyelesaian tanpa refund, jalankan `database/migrations/20261207_refund_expense.sql` lalu `database/migrations/20261208_refund_resolution.sql`. Migrasi stok memberi saldo awal 0 karena stok sebelumnya belum disimpan di database; isi saldo fisik melalui Edit Bahan Baku. Pada Docker Compose, skrip init tidak berjalan ulang untuk volume PostgreSQL yang sudah ada; jalankan file migrasi, bukan menghapus volume.
- `database/schema.sql` berisi definisi struktur (DDL); `database/seed.sql` mengisi kategori, katalog, dan tarif awal (DML); migrasi dapat berisi DDL dan DML untuk perubahan bertahap serta penyesuaian data lama. Jangan mengedit atau mengulang migration yang sudah diterapkan tanpa memastikan dampaknya. Untuk resep awal, setelah bahan baku tersedia jalankan `database/migrations/20261205_cookie_recipes.sql`; migration ini membuat resep lima varian cookies (masing-masing 10 buah) dan Fudgy Brownies (9 potong), beserta biaya bahan per batch. Migration menambahkan Minyak Goreng dan Dark Compound Chocolate jika belum ada serta mengonversi satuan Vanila Ekstrak ke ml. Data bahan yang sudah ada harus memenuhi persyaratan satuan sebelum migration dijalankan. Perubahan nominal ongkir selanjutnya dapat dilakukan pada tabel `wilayah_ongkir`.

## Persyaratan
- PHP 8.1 atau lebih baru dengan ekstensi PDO PostgreSQL (`pdo_pgsql`), `fileinfo`, dan `mbstring`.
- PostgreSQL 13 atau lebih baru.
- Koneksi internet untuk Bootstrap, Bootstrap Icons, Google Fonts, dan Chart.js CDN.

## Skema database
Backend menggunakan skema PostgreSQL KU-KISS: `pengguna` (role `admin` atau `customer`), `pin_pemulihan`, `percobaan_pin_pemulihan`, `kategori`, `produk`, `batch_po`, `wilayah_ongkir`, `pesanan`, `detail_pesanan`, `feedback`, `bahan_baku`, `resep_produk`, `detail_resep`, `rekap_bahan_batch`, `pengeluaran`, `notifikasi_aplikasi`, `login_percobaan`, dan `notifikasi`. `bahan_baku.jumlah_stok` menyimpan stok dalam `bahan_baku.satuan`; `rekap_bahan_batch` menyimpan kebutuhan awal, stok terpakai, dan jumlah pembelian tersisa untuk tiap batch. `batch_po.stok_bahan_diproses_pada` menandai snapshot pemakaian stok, sementara `bahan_baku_dibelanjakan_pada` mencegah belanja ganda. `database/schema.sql` berisi DDL untuk struktur terkini. Penyesuaian dan backfill data lama dilakukan melalui migration. PIN pemulihan disimpan sebagai hash; percobaan login dan pemulihan mencatat identifier, alamat IP, waktu, dan hasil.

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

Di pgAdmin, klik kanan database `Ku_Kiss` → **Query Tool**. Jika ini database lama yang masih memiliki tabel `admin` dan `pelanggan`, jalankan `database/migrations/000_legacy_account_conversion.sql` terlebih dahulu. Kemudian jalankan berurutan `database/schema.sql`, `database/migrations/20261210_schema_data_backfill.sql`, `database/migrations/20261210_remove_dummy_seed_data.sql`, dan `database/seed.sql`. Setelah data bahan baku tersedia dan satuannya sesuai, jalankan `database/migrations/20261205_cookie_recipes.sql`. Jangan jalankan file pada database `postgres`.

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

## Deployment dengan Docker Compose

Compose menjalankan Apache/PHP dan PostgreSQL bersama-sama. Saat volume database pertama kali dibuat, PostgreSQL menjalankan migrasi akun lama (no-op pada database kosong), `database/schema.sql`, backfill data lama, cleanup data dummy lama, lalu `database/seed.sql` sesuai urutan init. Compose membuat akun aplikasi terpisah dari superuser PostgreSQL; image aplikasi mengambil kredensial akun aplikasi dari environment. File `.env` tidak dimasukkan ke image atau Git.

1. Buat file environment dan ganti kedua password placeholder dengan password acak yang kuat dan berbeda:
   ```sh
   cp .env.example .env
   chmod 600 .env
   ```
2. Dari root repository, build dan jalankan layanan:
   ```sh
   docker compose up -d --build
   docker compose ps
   docker compose logs --tail=100 app db
   ```
3. Buat akun admin:
   ```sh
   docker compose exec app php scripts/create-admin.php
   ```
4. Aplikasi tersedia di `http://127.0.0.1:8080` pada server. Port hanya terikat ke loopback agar dapat diteruskan melalui reverse proxy HTTPS.

Database dan unggahan disimpan pada named volumes. `docker compose down` menghentikan layanan tanpa menghapus data; **jangan** gunakan `docker compose down -v` kecuali memang ingin menghapus database dan unggahan. Skrip init SQL hanya berjalan otomatis saat volume PostgreSQL baru dibuat; perubahan skema berikutnya perlu backup dan migrasi yang direncanakan.

## Konfigurasi produksi
- Gunakan akun database khusus aplikasi dengan hak akses minimum, bukan akun root.
- Sajikan aplikasi melalui HTTPS dan lindungi `config/` serta `storage/` di web server.
- Jadwalkan backup database, `storage/`, dan `public/uploads/`.
- Siapkan SMTP dan kebijakan verifikasi email/reset password sebelum membuka pendaftaran ke publik.
