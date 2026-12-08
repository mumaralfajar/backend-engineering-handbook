-- File: solusi/latihan-1/solusi.sql

SET search_path TO toko;

-- a. Total belanja SEMUA pelanggan (pesanan PAID), termasuk yang nol
CREATE OR REPLACE VIEW ex1_customer_spending AS
SELECT c.name, coalesce(sum(oi.quantity * oi.unit_price), 0) AS total
FROM customers c
LEFT JOIN orders o       ON o.customer_id = c.id AND o.status = 'PAID'
LEFT JOIN order_items oi ON oi.order_id = o.id
GROUP BY c.id, c.name;

-- b. Buku yang belum pernah terjual di pesanan PAID
CREATE OR REPLACE VIEW ex1_unsold_books AS
SELECT b.title
FROM books b
WHERE NOT EXISTS (
    SELECT 1
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE oi.book_id = b.id AND o.status = 'PAID'
);

-- c. Kategori dengan pendapatan minimal 200.000
CREATE OR REPLACE VIEW ex1_category_revenue AS
SELECT c.name, sum(oi.quantity * oi.unit_price) AS revenue
FROM categories c
JOIN books b        ON b.category_id = c.id
JOIN order_items oi ON oi.book_id = b.id
JOIN orders o       ON o.id = oi.order_id
WHERE o.status = 'PAID'
GROUP BY c.id, c.name
HAVING sum(oi.quantity * oi.unit_price) >= 200000;

SELECT * FROM ex1_customer_spending ORDER BY total DESC, name;
SELECT * FROM ex1_unsold_books ORDER BY title;
SELECT * FROM ex1_category_revenue ORDER BY revenue DESC;
