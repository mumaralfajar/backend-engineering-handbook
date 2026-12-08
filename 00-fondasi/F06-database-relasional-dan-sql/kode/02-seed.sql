-- File: kode/02-seed.sql
-- Data fiktif. Jalankan setelah 01-skema.sql (id dimulai dari 1).

SET search_path TO toko;

INSERT INTO categories (name) VALUES
    ('Pemrograman'),   -- 1
    ('Bisnis'),        -- 2
    ('Fiksi'),         -- 3
    ('Anak');          -- 4, sengaja belum punya buku

INSERT INTO books (category_id, title, price, stock) VALUES
    (1, 'Dasar Pemrograman',      95000.00, 12),  -- 1
    (1, 'SQL untuk Pemula',       85000.00,  8),  -- 2
    (1, 'Arsitektur Backend',    150000.00,  5),  -- 3
    (2, 'Akuntansi Warung',       70000.00, 20),  -- 4
    (2, 'Mengelola Stok',         60000.00,  0),  -- 5
    (3, 'Hujan di Kota Lama',     55000.00, 15),  -- 6
    (3, 'Surat dari Pelabuhan',   65000.00,  7),  -- 7
    (3, 'Peta yang Hilang',       50000.00,  9);  -- 8, belum pernah terjual

INSERT INTO customers (name, email, city) VALUES
    ('Budi Santoso',  'budi@example.com',  'Bandung'),   -- 1
    ('Siti Rahayu',   'siti@example.com',  'Surabaya'),  -- 2
    ('Andi Wijaya',   'andi@example.com',  'Makassar'),  -- 3
    ('Dewi Lestari',  'dewi@example.com',  NULL),        -- 4
    ('Rina Kurnia',   'rina@example.com',  'Bandung');   -- 5, belum pernah memesan

-- Waktu ditulis dengan offset +00 (UTC).
INSERT INTO orders (customer_id, status, created_at) VALUES
    (1, 'PAID',      '2026-09-03 02:15:00+00'),  -- 1
    (2, 'PAID',      '2026-09-17 07:40:00+00'),  -- 2
    (1, 'PAID',      '2026-10-02 03:05:00+00'),  -- 3
    (3, 'CANCELLED', '2026-10-09 11:20:00+00'),  -- 4
    (4, 'PAID',      '2026-10-21 09:00:00+00'),  -- 5
    (2, 'PAID',      '2026-11-04 01:30:00+00'),  -- 6
    (3, 'PAID',      '2026-11-15 05:45:00+00'),  -- 7
    (1, 'PENDING',   '2026-11-30 18:30:00+00');  -- 8, di Jakarta sudah 1 Desember

INSERT INTO order_items (order_id, book_id, quantity, unit_price) VALUES
    (1, 1, 1,  90000.00),  -- harga lama, sebelum naik ke 95000
    (1, 2, 1,  85000.00),
    (2, 6, 2,  55000.00),
    (2, 4, 1,  70000.00),
    (3, 3, 1, 150000.00),
    (4, 5, 3,  60000.00),
    (5, 7, 1,  65000.00),
    (5, 6, 1,  55000.00),
    (6, 2, 2,  85000.00),
    (6, 4, 1,  70000.00),
    (7, 1, 1,  95000.00),
    (7, 3, 1, 150000.00),
    (8, 2, 1,  85000.00);
