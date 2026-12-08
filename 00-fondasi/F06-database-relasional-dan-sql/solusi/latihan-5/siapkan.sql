-- File: solusi/latihan-5/siapkan.sql
-- Stok "Arsitektur Backend" (id 3) dibuat 8. Pesanan hasil uji sebelumnya dihapus.

SET search_path TO toko;

DELETE FROM orders WHERE id > 8;  -- order_items ikut terhapus (ON DELETE CASCADE)
UPDATE books SET stock = 8 WHERE id = 3;
