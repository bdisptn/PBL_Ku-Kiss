BEGIN;

INSERT INTO bahan_baku (nama_bahan, tersedia, satuan)
VALUES
    ('Minyak Goreng', TRUE, 'ml'),
    ('Dark Compound Chocolate (DCC)', TRUE, 'gram')
ON CONFLICT (nama_bahan) DO NOTHING;

DO $recipe_seed$
DECLARE
    missing_ingredients TEXT;
    missing_products TEXT;
BEGIN
    SELECT string_agg(required.name, ', ')
    INTO missing_ingredients
    FROM (
        VALUES
            ('Baking Powder', 'gram'),
            ('Bubuk Matcha', 'gram'),
            ('Chips Semi', 'gram'),
            ('Coklat Bubuk', 'gram'),
            ('Coklat Putih', 'gram'),
            ('Good Time', 'gram'),
            ('Dark Compound Chocolate (DCC)', 'gram'),
            ('Gula Aren', 'gram'),
            ('Gula Pasir', 'gram'),
            ('Kacang Almond', 'gram'),
            ('Minyak Goreng', 'ml'),
            ('Oreo Crumbs', 'gram'),
            ('Pasta Coklat', 'ml'),
            ('Pasta Matcha', 'ml'),
            ('Pasta Red Velvet', 'ml'),
            ('Pewarna Biru', 'ml'),
            ('Red Velvet Crumbs', 'gram'),
            ('Regal Crumbs', 'gram'),
            ('Selai Kacang', 'gram'),
            ('Telur Ayam', 'pcs'),
            ('Tepung Terigu', 'gram'),
            ('Unsalted Butter', 'gram'),
            ('Vanila Ekstrak', 'ml')
    ) AS required(name, unit)
    LEFT JOIN bahan_baku ingredient ON ingredient.nama_bahan = required.name
    WHERE ingredient.id_bahan IS NULL
       OR (
            required.name = 'Vanila Ekstrak'
            AND ingredient.satuan IS DISTINCT FROM 'pcs'
            AND ingredient.satuan IS DISTINCT FROM 'ml'
       )
       OR (
            required.name <> 'Vanila Ekstrak'
            AND ingredient.satuan IS DISTINCT FROM required.unit
       );

    IF missing_ingredients IS NOT NULL THEN
        RAISE EXCEPTION 'Bahan baku tidak ditemukan atau satuannya tidak sesuai: %', missing_ingredients;
    END IF;

    SELECT string_agg(required.code, ', ')
    INTO missing_products
    FROM (
        VALUES
            ('COO-MAT-001'),
            ('COO-ORI-001'),
            ('COO-RED-001'),
            ('COO-DBC-001'),
            ('COO-MON-001'),
            ('BRO-FGD-001')
    ) AS required(code)
    LEFT JOIN produk product ON product.kode_produk = required.code
    WHERE product.id_produk IS NULL;

    IF missing_products IS NOT NULL THEN
        RAISE EXCEPTION 'Produk cookies tidak ditemukan: %', missing_products;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM bahan_baku ingredient
        WHERE ingredient.nama_bahan = 'Vanila Ekstrak'
          AND ingredient.satuan = 'pcs'
          AND (
              EXISTS (SELECT 1 FROM pengeluaran expense WHERE expense.id_bahan = ingredient.id_bahan)
              OR EXISTS (SELECT 1 FROM detail_resep detail WHERE detail.id_bahan = ingredient.id_bahan)
          )
    ) THEN
        RAISE EXCEPTION 'Satuan Vanila Ekstrak tidak dapat dikonversi karena sudah memiliki riwayat.';
    END IF;
END;
$recipe_seed$;

UPDATE bahan_baku
SET satuan = 'ml'
WHERE nama_bahan = 'Vanila Ekstrak'
  AND satuan = 'pcs';

INSERT INTO resep_produk (id_produk, hasil_cookie, is_dummy)
SELECT id_produk, CASE WHEN kode_produk = 'BRO-FGD-001' THEN 9 ELSE 10 END, FALSE
FROM produk
WHERE kode_produk IN ('COO-MAT-001', 'COO-ORI-001', 'COO-RED-001', 'COO-DBC-001', 'COO-MON-001', 'BRO-FGD-001')
ON CONFLICT (id_produk) DO UPDATE
SET hasil_cookie = EXCLUDED.hasil_cookie,
    is_dummy = FALSE;

DELETE FROM detail_resep
WHERE id_resep IN (
    SELECT recipe.id_resep
    FROM resep_produk recipe
    JOIN produk ON produk.id_produk = recipe.id_produk
    WHERE produk.kode_produk IN ('COO-MAT-001', 'COO-ORI-001', 'COO-RED-001', 'COO-DBC-001', 'COO-MON-001', 'BRO-FGD-001')
);

WITH recipe_ingredients (product_code, ingredient_name, quantity) AS (
    VALUES
        ('COO-ORI-001', 'Unsalted Butter', 150),
        ('COO-ORI-001', 'Gula Pasir', 110),
        ('COO-ORI-001', 'Gula Aren', 50),
        ('COO-ORI-001', 'Telur Ayam', 2),
        ('COO-ORI-001', 'Vanila Ekstrak', 5),
        ('COO-ORI-001', 'Tepung Terigu', 200),
        ('COO-ORI-001', 'Baking Powder', 4),
        ('COO-ORI-001', 'Regal Crumbs', 50),
        ('COO-ORI-001', 'Chips Semi', 150),

        ('COO-RED-001', 'Unsalted Butter', 150),
        ('COO-RED-001', 'Gula Pasir', 110),
        ('COO-RED-001', 'Gula Aren', 50),
        ('COO-RED-001', 'Telur Ayam', 2),
        ('COO-RED-001', 'Vanila Ekstrak', 5),
        ('COO-RED-001', 'Tepung Terigu', 200),
        ('COO-RED-001', 'Baking Powder', 4),
        ('COO-RED-001', 'Regal Crumbs', 50),
        ('COO-RED-001', 'Pasta Red Velvet', 5),
        ('COO-RED-001', 'Red Velvet Crumbs', 30),
        ('COO-RED-001', 'Coklat Putih', 20),

        ('COO-MAT-001', 'Unsalted Butter', 150),
        ('COO-MAT-001', 'Gula Pasir', 110),
        ('COO-MAT-001', 'Gula Aren', 50),
        ('COO-MAT-001', 'Telur Ayam', 2),
        ('COO-MAT-001', 'Vanila Ekstrak', 5),
        ('COO-MAT-001', 'Tepung Terigu', 200),
        ('COO-MAT-001', 'Baking Powder', 4),
        ('COO-MAT-001', 'Regal Crumbs', 50),
        ('COO-MAT-001', 'Pasta Matcha', 5),
        ('COO-MAT-001', 'Bubuk Matcha', 5),
        ('COO-MAT-001', 'Kacang Almond', 25),
        ('COO-MAT-001', 'Coklat Putih', 25),

        ('COO-DBC-001', 'Unsalted Butter', 150),
        ('COO-DBC-001', 'Gula Pasir', 110),
        ('COO-DBC-001', 'Gula Aren', 50),
        ('COO-DBC-001', 'Telur Ayam', 2),
        ('COO-DBC-001', 'Vanila Ekstrak', 5),
        ('COO-DBC-001', 'Tepung Terigu', 200),
        ('COO-DBC-001', 'Baking Powder', 4),
        ('COO-DBC-001', 'Regal Crumbs', 50),
        ('COO-DBC-001', 'Chips Semi', 150),
        ('COO-DBC-001', 'Pasta Coklat', 10),
        ('COO-DBC-001', 'Coklat Bubuk', 15),

        ('COO-MON-001', 'Unsalted Butter', 150),
        ('COO-MON-001', 'Gula Pasir', 110),
        ('COO-MON-001', 'Gula Aren', 50),
        ('COO-MON-001', 'Telur Ayam', 2),
        ('COO-MON-001', 'Vanila Ekstrak', 5),
        ('COO-MON-001', 'Tepung Terigu', 200),
        ('COO-MON-001', 'Baking Powder', 4),
        ('COO-MON-001', 'Regal Crumbs', 50),
        ('COO-MON-001', 'Chips Semi', 150),
        ('COO-MON-001', 'Pewarna Biru', 15),
        ('COO-MON-001', 'Good Time', 25),
        ('COO-MON-001', 'Oreo Crumbs', 25),
        ('COO-MON-001', 'Selai Kacang', 25),

        ('BRO-FGD-001', 'Minyak Goreng', 100),
        ('BRO-FGD-001', 'Dark Compound Chocolate (DCC)', 150),
        ('BRO-FGD-001', 'Gula Pasir', 110),
        ('BRO-FGD-001', 'Telur Ayam', 2),
        ('BRO-FGD-001', 'Tepung Terigu', 75),
        ('BRO-FGD-001', 'Coklat Bubuk', 25),
        ('BRO-FGD-001', 'Vanila Ekstrak', 5),
        ('BRO-FGD-001', 'Pasta Coklat', 5)
),
base_costs (ingredient_name, batch_cost) AS (
    VALUES
        ('Unsalted Butter', 13500),
        ('Gula Pasir', 1925),
        ('Gula Aren', 2000),
        ('Telur Ayam', 3500),
        ('Vanila Ekstrak', 1250),
        ('Tepung Terigu', 2600),
        ('Baking Powder', 670),
        ('Regal Crumbs', 4780),
        ('Chips Semi', 16200),
        ('Pasta Red Velvet', 2250),
        ('Red Velvet Crumbs', 3600),
        ('Pasta Matcha', 2250),
        ('Bubuk Matcha', 2500),
        ('Kacang Almond', 5500),
        ('Pasta Coklat', 3800),
        ('Coklat Bubuk', 2700),
        ('Pewarna Biru', 3000),
        ('Good Time', 2950),
        ('Oreo Crumbs', 1985),
        ('Selai Kacang', 2400),
        ('Minyak Goreng', 1800),
        ('Dark Compound Chocolate (DCC)', 13500)
),
variant_costs (product_code, ingredient_name, batch_cost) AS (
    VALUES
        ('COO-RED-001', 'Coklat Putih', 3000),
        ('COO-MAT-001', 'Coklat Putih', 3750),
        ('BRO-FGD-001', 'Tepung Terigu', 975),
        ('BRO-FGD-001', 'Coklat Bubuk', 4500),
        ('BRO-FGD-001', 'Pasta Coklat', 1900)
),
ingredient_costs (product_code, ingredient_name, batch_cost) AS (
    SELECT recipe_ingredients.product_code, recipe_ingredients.ingredient_name, base_costs.batch_cost
    FROM recipe_ingredients
    JOIN base_costs USING (ingredient_name)
    WHERE NOT EXISTS (
        SELECT 1
        FROM variant_costs
        WHERE variant_costs.product_code = recipe_ingredients.product_code
          AND variant_costs.ingredient_name = recipe_ingredients.ingredient_name
    )

    UNION ALL

    SELECT recipe_ingredients.product_code, recipe_ingredients.ingredient_name, variant_costs.batch_cost
    FROM recipe_ingredients
    JOIN variant_costs USING (product_code, ingredient_name)
)
INSERT INTO detail_resep (id_resep, id_bahan, jumlah_bahan, harga_bahan)
SELECT recipe.id_resep, ingredient.id_bahan, recipe_ingredients.quantity, ingredient_costs.batch_cost
FROM recipe_ingredients
JOIN produk ON produk.kode_produk = recipe_ingredients.product_code
JOIN resep_produk recipe ON recipe.id_produk = produk.id_produk
JOIN bahan_baku ingredient ON ingredient.nama_bahan = recipe_ingredients.ingredient_name
JOIN ingredient_costs
    ON ingredient_costs.product_code = recipe_ingredients.product_code
   AND ingredient_costs.ingredient_name = recipe_ingredients.ingredient_name;

COMMIT;
