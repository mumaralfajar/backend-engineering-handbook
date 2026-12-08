-- File: kode/03-join-agregasi.sql
-- DML, JOIN, dan agregasi. Perubahan data di file ini dibatalkan dengan ROLLBACK.

SET search_path TO toko;

-- Q1. Filter, urutkan, batasi
SELECT title, price, stock
FROM books
WHERE price < 80000 AND stock > 0
ORDER BY price DESC, title
LIMIT 3;

-- Q2. NULL tidak bisa dibandingkan dengan "="
SELECT count(*) AS pakai_sama_dengan FROM customers WHERE city = NULL;
SELECT name FROM customers WHERE city IS NULL;

-- Q3. INNER JOIN: isi pesanan nomor 1
SELECT o.id AS order_id, c.name AS customer, b.title, oi.quantity, oi.unit_price
FROM orders o
JOIN customers c    ON c.id = o.customer_id
JOIN order_items oi ON oi.order_id = o.id
JOIN books b        ON b.id = oi.book_id
WHERE o.id = 1
ORDER BY b.title;

-- Q4. LEFT JOIN: kategori tanpa buku tetap muncul
SELECT c.name AS category, count(b.id) AS jumlah_buku, count(*) AS jumlah_baris
FROM categories c
LEFT JOIN books b ON b.category_id = c.id
GROUP BY c.id, c.name
ORDER BY c.id;

-- Q5. GROUP BY + HAVING: pendapatan per pelanggan dari pesanan PAID
SELECT c.name,
       count(DISTINCT o.id)             AS jumlah_pesanan,
       sum(oi.quantity * oi.unit_price) AS total_belanja
FROM customers c
JOIN orders o       ON o.customer_id = c.id
JOIN order_items oi ON oi.order_id = o.id
WHERE o.status = 'PAID'
GROUP BY c.id, c.name
HAVING sum(oi.quantity * oi.unit_price) >= 200000
ORDER BY total_belanja DESC, c.name;

-- DML: INSERT, UPDATE, DELETE di dalam transaksi yang dibatalkan
BEGIN;

INSERT INTO customers (name, email, city)
VALUES ('Joko Susilo', 'joko@example.com', 'Jayapura')
RETURNING id, name;

UPDATE books
SET price = round(price * 1.10, 2)
WHERE category_id = 3
RETURNING title, price;

DELETE FROM orders
WHERE status = 'CANCELLED'
RETURNING id, status;

ROLLBACK;
