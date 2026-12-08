-- File: solusi/latihan-5/aman.sql (skrip pgbench, juga bisa dijalankan psql)
-- Satu statement: kurangi stok HANYA bila cukup, lalu buat pesanan dari hasilnya.
WITH reserved AS (
    UPDATE toko.books
    SET stock = stock - 1
    WHERE id = 3 AND stock >= 1
    RETURNING id, price
),
new_order AS (
    INSERT INTO toko.orders (customer_id, status)
    SELECT 1, 'PAID' FROM reserved
    RETURNING id
)
INSERT INTO toko.order_items (order_id, book_id, quantity, unit_price)
SELECT new_order.id, reserved.id, 1, reserved.price
FROM new_order CROSS JOIN reserved;
