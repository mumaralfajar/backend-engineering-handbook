-- File: solusi/latihan-5/salah.sql (skrip pgbench)
-- Pola "baca, putuskan di aplikasi, tulis". Sengaja salah.
SELECT stock FROM toko.books WHERE id = 3 \gset
\if :stock > 0
\sleep 10 ms
BEGIN;
INSERT INTO toko.orders (customer_id, status) VALUES (1, 'PAID') RETURNING id AS order_id \gset
INSERT INTO toko.order_items VALUES (:order_id, 3, 1, 150000);
UPDATE toko.books SET stock = :stock - 1 WHERE id = 3;
COMMIT;
\endif
