-- File: solusi/latihan-3/solusi.sql

SET search_path TO toko;

-- a. Dua buku terlaris per kategori (jumlah eksemplar, pesanan PAID)
CREATE OR REPLACE VIEW ex3_top_books AS
WITH sold AS (
    SELECT b.category_id, b.title, sum(oi.quantity) AS qty
    FROM books b
    JOIN order_items oi ON oi.book_id = b.id
    JOIN orders o       ON o.id = oi.order_id
    WHERE o.status = 'PAID'
    GROUP BY b.category_id, b.id, b.title
),
ranked AS (
    SELECT category_id, title, qty,
           row_number() OVER (PARTITION BY category_id ORDER BY qty DESC, title) AS pos
    FROM sold
)
SELECT c.name AS category, r.pos, r.title, r.qty
FROM ranked r
JOIN categories c ON c.id = r.category_id
WHERE r.pos <= 2;

-- b. Pendapatan bulanan menurut kalender Asia/Jakarta
CREATE OR REPLACE VIEW ex3_monthly_revenue AS
WITH monthly AS (
    SELECT to_char(o.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS bulan,
           sum(oi.quantity * oi.unit_price) AS pendapatan
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.status = 'PAID'
    GROUP BY 1
)
SELECT bulan,
       pendapatan,
       sum(pendapatan) OVER (ORDER BY bulan)            AS kumulatif,
       pendapatan - lag(pendapatan) OVER (ORDER BY bulan) AS selisih
FROM monthly;

SELECT * FROM ex3_top_books ORDER BY category, pos;
SELECT * FROM ex3_monthly_revenue ORDER BY bulan;
