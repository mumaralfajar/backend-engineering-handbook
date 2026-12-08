-- File: kode/07-transaksi.sql
-- Atomicity dan constraint. File ini membersihkan sendiri perubahannya.

SET search_path TO toko;

-- 1. Transaksi yang gagal di tengah jalan
\set ON_ERROR_STOP off
BEGIN;
INSERT INTO orders (customer_id, status) VALUES (5, 'PAID');
UPDATE books SET stock = stock - 100 WHERE id = 1;  -- melanggar CHECK (stock >= 0)
SELECT count(*) FROM orders;                        -- ditolak: transaksi sudah gagal
ROLLBACK;
\set ON_ERROR_STOP on

SELECT count(*) AS pesanan_rina FROM orders WHERE customer_id = 5;

-- 2. SAVEPOINT: batalkan sebagian, pertahankan sisanya
BEGIN;
UPDATE books SET stock = stock - 1 WHERE id = 1;
SAVEPOINT sebelum_bonus;
UPDATE books SET stock = stock - 1 WHERE id = 8;
ROLLBACK TO SAVEPOINT sebelum_bonus;
SELECT id, stock FROM books WHERE id IN (1, 8) ORDER BY id;
ROLLBACK;  -- kembalikan data seed

SELECT id, stock FROM books WHERE id IN (1, 8) ORDER BY id;
