-- File: kode/isolation/1-non-repeatable-read.sql
-- Jangan di-\i. Salin tiap blok ke terminal sesuai labelnya, berurutan dari atas.

-- [A] langkah 1
SET search_path TO toko;
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT stock FROM demo_stock WHERE book_id = 1;

-- [B] langkah 2 (autocommit: langsung ter-commit)
SET search_path TO toko;
UPDATE demo_stock SET stock = 7 WHERE book_id = 1;

-- [A] langkah 3: query yang sama, hasilnya berbeda
SELECT stock FROM demo_stock WHERE book_id = 1;
COMMIT;

-- [A] langkah 4: ulangi dengan REPEATABLE READ
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT stock FROM demo_stock WHERE book_id = 1;

-- [B] langkah 5
UPDATE demo_stock SET stock = 3 WHERE book_id = 1;
INSERT INTO demo_stock VALUES (3, 4);

-- [A] langkah 6: snapshot tetap, baris baru (phantom) juga tidak terlihat
SELECT stock FROM demo_stock WHERE book_id = 1;
SELECT count(*) FROM demo_stock;
COMMIT;

-- [A] langkah 7: transaksi baru melihat keadaan terbaru
SELECT stock FROM demo_stock WHERE book_id = 1;
SELECT count(*) FROM demo_stock;
