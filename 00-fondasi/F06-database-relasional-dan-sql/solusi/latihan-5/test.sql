-- File: solusi/latihan-5/test.sql
-- Jalankan setelah siapkan.sql dan pgbench.

SET search_path TO toko;

SELECT b.stock AS sisa_stok,
       coalesce(sum(oi.quantity), 0) AS terjual
FROM books b
LEFT JOIN order_items oi ON oi.book_id = b.id AND oi.order_id > 8
WHERE b.id = 3
GROUP BY b.id, b.stock;

DO $$
DECLARE
    sisa    integer;
    terjual bigint;
BEGIN
    SELECT stock INTO sisa FROM books WHERE id = 3;
    SELECT coalesce(sum(quantity), 0) INTO terjual
    FROM order_items WHERE book_id = 3 AND order_id > 8;

    ASSERT terjual = 8, format('terjual %s, seharusnya 8', terjual);
    ASSERT sisa = 0, format('sisa stok %s, seharusnya 0', sisa);
    RAISE NOTICE 'Latihan 5 LULUS';
END
$$;
