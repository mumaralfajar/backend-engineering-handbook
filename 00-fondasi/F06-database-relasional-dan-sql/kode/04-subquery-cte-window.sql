-- File: kode/04-subquery-cte-window.sql

SET search_path TO toko;

-- Q1. Subquery skalar: buku yang lebih mahal dari rata-rata
SELECT title, price
FROM books
WHERE price > (SELECT avg(price) FROM books)
ORDER BY price DESC;

-- Q2. NOT EXISTS: pelanggan yang belum pernah memesan
SELECT c.name
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);

-- Q3. CTE: hitung total tiap pesanan dulu, baru diringkas per pelanggan
WITH order_totals AS (
    SELECT o.id, o.customer_id, sum(oi.quantity * oi.unit_price) AS total
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.status = 'PAID'
    GROUP BY o.id, o.customer_id
)
SELECT c.name,
       count(*)             AS jumlah_pesanan,
       round(avg(t.total))  AS rata_rata_pesanan,
       max(t.total)         AS pesanan_terbesar
FROM order_totals t
JOIN customers c ON c.id = t.customer_id
GROUP BY c.id, c.name
ORDER BY c.name;

-- Q4. Window function: peringkat harga di dalam kategori, tanpa melebur baris
SELECT c.name AS category,
       b.title,
       b.price,
       rank()       OVER (PARTITION BY b.category_id ORDER BY b.price DESC) AS peringkat,
       max(b.price) OVER (PARTITION BY b.category_id)                       AS termahal
FROM books b
JOIN categories c ON c.id = b.category_id
ORDER BY c.id, peringkat;

-- Q5. Window function: total berjalan per pelanggan
SELECT o.customer_id,
       o.id AS order_id,
       sum(oi.quantity * oi.unit_price) AS total,
       sum(sum(oi.quantity * oi.unit_price)) OVER (
           PARTITION BY o.customer_id
           ORDER BY o.created_at
       ) AS total_berjalan
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
WHERE o.status = 'PAID'
GROUP BY o.customer_id, o.id, o.created_at
ORDER BY o.customer_id, o.created_at;

-- Q6. Waktu disimpan UTC, dikonversi hanya saat ditampilkan
SELECT id,
       created_at AT TIME ZONE 'UTC'          AS waktu_utc,
       created_at AT TIME ZONE 'Asia/Jakarta' AS waktu_jakarta
FROM orders
WHERE id = 8;
