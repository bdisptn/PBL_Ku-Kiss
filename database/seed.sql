-- Kategori awal agar produk contoh dapat langsung ditampilkan.
INSERT INTO
    kategori (kode_kategori, nama_kategori)
VALUES
    ('COO', 'Cookies'),
    ('BRO', 'Browniez') ON CONFLICT (kode_kategori) DO NOTHING;

-- Tarif awal untuk wilayah layanan; jalankan ulang seed untuk menyegarkan tarif.
INSERT INTO
    wilayah_ongkir (nama_wilayah, ongkir)
VALUES
    ('Tunggulwulung', 0),
    ('Dinoyo', 3000),
    ('Jatimulyo', 3000),
    ('Ketawanggede', 3000),
    ('Merjosari', 5000),
    ('Mojolangu', 5000),
    ('Tlogomas', 5000),
    ('Lowokwaru', 5000),
    ('Oro-Oro Dowo', 5000),
    ('Klojen', 5000) ON CONFLICT (nama_wilayah) DO
UPDATE
SET
    ongkir = EXCLUDED.ongkir,
    aktif = TRUE;

-- Produk contoh awal. Kode produk mencegah duplikasi saat seed dijalankan ulang.
INSERT INTO
    produk (
        kode_produk,
        nama_produk,
        deskripsi,
        harga,
        id_kategori,
        gambar
    )
VALUES
    (
        'COO-MAT-001',
        'Cookies Varian Matcha Cookies',
        'Perpaduan rasa manis dan sedikit hint pahit khas matcha premium, berpadu sempurna dengan topping almond dan white chocolate di setiap gigitannya.',
        15000,
        (
            SELECT
                id_kategori
            FROM
                kategori
            WHERE
                kode_kategori = 'COO'
        ),
        'matcha.png'
    ),
    (
        'COO-ORI-001',
        'Cookies Varian Original',
        'Classic soft-baked cookies dengan taburan choco chips melimpah, menghasilkan tekstur renyah di luar namun lumer dan lembut di dalam.',
        15000,
        (
            SELECT
                id_kategori
            FROM
                kategori
            WHERE
                kode_kategori = 'COO'
        ),
        'biscoff.png'
    ),
    (
        'COO-RED-001',
        'Cookies Varian Red Velvet',
        'Kue bercita rasa khas red velvet yang manis dan gurih, diperkaya dengan potongan white chocolate untuk sensasi rasa yang mewah.',
        15000,
        (
            SELECT
                id_kategori
            FROM
                kategori
            WHERE
                kode_kategori = 'COO'
        ),
        'redvelvet.png'
    ),
    (
        'COO-DBC-001',
        'Cookies Varian Double Choco',
        'Adonan cokelat pekat yang lembut berpadu dengan lelehan choco chips melimpah, menghadirkan sensasi rasa cokelat ganda yang intens di setiap gigitan.',
        15000,
        (
            SELECT
                id_kategori
            FROM
                kategori
            WHERE
                kode_kategori = 'COO'
        ),
        'pistachio.png'
    ),
    (
        'COO-MON-001',
        'Cookies Varian Cookie Monster',
        'Soft-baked cookies dengan perpaduan gurihnya selai kacang dan oat, dilengkapi taburan choco chips serta permen cokelat warna-warni yang renyah dan meriah.',
        15000,
        (
            SELECT
                id_kategori
            FROM
                kategori
            WHERE
                kode_kategori = 'COO'
        ),
        'cookie-monster.png'
    ) ON CONFLICT (kode_produk) DO NOTHING;

-- Bahan dan komposisi contoh untuk mencoba tabel resep; semua angka ini data dummy.
INSERT INTO bahan_baku (nama_bahan, tersedia, satuan)
VALUES
    ('DUMMY - Tepung terigu', FALSE, 'gram'),
    ('DUMMY - Mentega', FALSE, 'gram'),
    ('DUMMY - Gula pasir', FALSE, 'gram'),
    ('DUMMY - Telur', FALSE, 'pcs'),
    ('DUMMY - Choco chips', FALSE, 'gram'),
    ('DUMMY - Bubuk matcha', FALSE, 'gram'),
    ('DUMMY - White chocolate', FALSE, 'gram'),
    ('DUMMY - Pewarna red velvet', FALSE, 'ml'),
    ('DUMMY - Bubuk kakao', FALSE, 'gram'),
    ('DUMMY - Selai kacang', FALSE, 'gram'),
    ('DUMMY - Oat', FALSE, 'gram'),
    ('DUMMY - Permen cokelat', FALSE, 'pcs')
ON CONFLICT (nama_bahan) DO NOTHING;

INSERT INTO resep_produk (id_produk, hasil_cookie, is_dummy)
SELECT id_produk, 12, TRUE
FROM produk
WHERE kode_produk IN ('COO-MAT-001', 'COO-ORI-001', 'COO-RED-001', 'COO-DBC-001', 'COO-MON-001')
ON CONFLICT (id_produk) DO NOTHING;

WITH dummy_detail (product_code, ingredient_name, quantity, cost) AS (
    VALUES
        ('COO-MAT-001', 'DUMMY - Tepung terigu', 360, 7200),
        ('COO-MAT-001', 'DUMMY - Mentega', 180, 14400),
        ('COO-MAT-001', 'DUMMY - Gula pasir', 120, 2400),
        ('COO-MAT-001', 'DUMMY - Telur', 6, 12000),
        ('COO-MAT-001', 'DUMMY - Bubuk matcha', 24, 6000),
        ('COO-MAT-001', 'DUMMY - White chocolate', 96, 9600),
        ('COO-ORI-001', 'DUMMY - Tepung terigu', 360, 7200),
        ('COO-ORI-001', 'DUMMY - Mentega', 180, 14400),
        ('COO-ORI-001', 'DUMMY - Gula pasir', 120, 2400),
        ('COO-ORI-001', 'DUMMY - Telur', 6, 12000),
        ('COO-ORI-001', 'DUMMY - Choco chips', 120, 12000),
        ('COO-ORI-001', 'DUMMY - White chocolate', 60, 6000),
        ('COO-RED-001', 'DUMMY - Tepung terigu', 360, 7200),
        ('COO-RED-001', 'DUMMY - Mentega', 180, 14400),
        ('COO-RED-001', 'DUMMY - Gula pasir', 120, 2400),
        ('COO-RED-001', 'DUMMY - Telur', 6, 12000),
        ('COO-RED-001', 'DUMMY - White chocolate', 96, 9600),
        ('COO-RED-001', 'DUMMY - Pewarna red velvet', 12, 2400),
        ('COO-DBC-001', 'DUMMY - Tepung terigu', 300, 6000),
        ('COO-DBC-001', 'DUMMY - Mentega', 180, 14400),
        ('COO-DBC-001', 'DUMMY - Gula pasir', 120, 2400),
        ('COO-DBC-001', 'DUMMY - Telur', 6, 12000),
        ('COO-DBC-001', 'DUMMY - Bubuk kakao', 60, 6000),
        ('COO-DBC-001', 'DUMMY - Choco chips', 120, 12000),
        ('COO-MON-001', 'DUMMY - Tepung terigu', 300, 6000),
        ('COO-MON-001', 'DUMMY - Mentega', 180, 14400),
        ('COO-MON-001', 'DUMMY - Gula pasir', 120, 2400),
        ('COO-MON-001', 'DUMMY - Telur', 6, 12000),
        ('COO-MON-001', 'DUMMY - Selai kacang', 120, 9600),
        ('COO-MON-001', 'DUMMY - Oat', 60, 2400),
        ('COO-MON-001', 'DUMMY - Choco chips', 60, 6000),
        ('COO-MON-001', 'DUMMY - Permen cokelat', 24, 6000)
)
INSERT INTO detail_resep (id_resep, id_bahan, jumlah_bahan, harga_bahan)
SELECT recipe.id_resep, ingredient.id_bahan, dummy_detail.quantity, dummy_detail.cost
FROM dummy_detail
JOIN produk ON produk.kode_produk = dummy_detail.product_code
JOIN resep_produk recipe ON recipe.id_produk = produk.id_produk AND recipe.is_dummy = TRUE
JOIN bahan_baku ingredient ON ingredient.nama_bahan = dummy_detail.ingredient_name
ON CONFLICT (id_resep, id_bahan) DO NOTHING;
