-- File: kode/isolation/2-lost-update.sql
-- Jangan di-\i. Salin tiap blok ke terminal sesuai labelnya, berurutan dari atas.
-- Dua kasir menjual masing-masing 1 buku. Stok awal 10, seharusnya menjadi 8.

-- [A] langkah 1: aplikasi membaca stok
SET search_path TO toko;
BEGIN;
SELECT stock FROM demo_stock WHERE book_id = 1;

-- [B] langkah 2: aplikasi lain membaca stok yang sama
SET search_path TO toko;
BEGIN;
SELECT stock FROM demo_stock WHERE book_id = 1;

-- [A] langkah 3: aplikasi menghitung 10 - 1 = 9, lalu menulis angka itu
UPDATE demo_stock SET stock = 9 WHERE book_id = 1;
COMMIT;

-- [B] langkah 4: aplikasi B juga menghitung 10 - 1 = 9
UPDATE demo_stock SET stock = 9 WHERE book_id = 1;
COMMIT;
SELECT stock FROM demo_stock WHERE book_id = 1;

-- Ulangi dengan SELECT ... FOR UPDATE.

-- [A] langkah 5
UPDATE demo_stock SET stock = 10 WHERE book_id = 1;
BEGIN;
SELECT stock FROM demo_stock WHERE book_id = 1 FOR UPDATE;

-- [B] langkah 6: perintah SELECT ini MENUNGGU sampai A selesai
BEGIN;
SELECT stock FROM demo_stock WHERE book_id = 1 FOR UPDATE;

-- [A] langkah 7: setelah COMMIT, terminal B lanjut dan menampilkan 9
UPDATE demo_stock SET stock = 9 WHERE book_id = 1;
COMMIT;

-- [B] langkah 8: B menghitung dari nilai terbaru, 9 - 1 = 8
UPDATE demo_stock SET stock = 8 WHERE book_id = 1;
COMMIT;
SELECT stock FROM demo_stock WHERE book_id = 1;

-- Ulangi dengan REPEATABLE READ.

-- [A] langkah 9
UPDATE demo_stock SET stock = 10 WHERE book_id = 1;
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT stock FROM demo_stock WHERE book_id = 1;

-- [B] langkah 10
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT stock FROM demo_stock WHERE book_id = 1;

-- [A] langkah 11
UPDATE demo_stock SET stock = 9 WHERE book_id = 1;
COMMIT;

-- [B] langkah 12: ditolak dengan serialization failure
UPDATE demo_stock SET stock = 9 WHERE book_id = 1;
ROLLBACK;
