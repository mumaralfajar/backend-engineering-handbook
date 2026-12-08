-- File: kode/08-kesalahan-umum.sql
-- Pasangan query salah dan benar. Tidak mengubah data seed.

SET search_path TO toko;

-- 1a. SALAH: kondisi di WHERE membuang pelanggan tanpa pesanan
SELECT c.name, count(o.id) AS pesanan_paid
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID'
GROUP BY c.id, c.name
ORDER BY c.id;

-- 1b. BENAR: kondisi untuk tabel kanan ditaruh di ON
SELECT c.name, count(o.id) AS pesanan_paid
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'
GROUP BY c.id, c.name
ORDER BY c.id;

-- 2a. SALAH: JOIN menggandakan baris, stok terhitung berkali-kali
SELECT sum(b.stock) AS total_stok
FROM books b
LEFT JOIN order_items oi ON oi.book_id = b.id;

-- 2b. BENAR: jumlahkan di tabel asalnya
SELECT sum(stock) AS total_stok FROM books;

-- 3a. SALAH: NOT IN dengan daftar yang mengandung NULL
SELECT count(*) AS hasil
FROM (VALUES ('Bandung'), ('Medan')) AS kota(nama)
WHERE nama NOT IN (SELECT city FROM customers);

-- 3b. BENAR: NOT EXISTS
SELECT count(*) AS hasil
FROM (VALUES ('Bandung'), ('Medan')) AS kota(nama)
WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.city = kota.nama);

-- 4. Floating-point untuk uang
SELECT 0.1::double precision + 0.2::double precision AS pakai_double,
       0.1::numeric + 0.2::numeric                   AS pakai_numeric;

-- 5. UPDATE tanpa WHERE mengenai semua baris
BEGIN;
UPDATE books SET price = 99000;   -- SALAH: lupa WHERE
ROLLBACK;                         -- untung masih di dalam transaksi
